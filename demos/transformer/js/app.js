import { ModelStatus } from '../../shared/js/model-loader.js';
import { GPT2 } from './inspect-graph.js';
import { loadGpt2 } from './gpt2.js';
import { MAX_TOKENS, vectorLength, visibleToken } from './trace.js';
import { arrowKeys, h, limitOf, miniMatrix, percent, riseChart, shade, strip } from './draw.js';

const $ = (id) => document.getElementById(id);

const EXAMPLES = [
    'Monday, Tuesday, Wednesday,',
    'the robots will bring',
    'He put the key in the lock and opened the',
    'The keys to the cabinet',
    'When Mary and John went to the store, John gave a drink to',
    'She lives in the United',
    'Dartmouth College is in Hanover, New'
];

/** `shape` describes the data leaving each step for a text of T tokens. */
const STEPS = [
    { id: 'tokens', name: 'Tokens', shape: (T) => `${T} IDs` },
    { id: 'embeddings', name: 'Embeddings', shape: (T) => `${T} × 768` },
    { id: 'attention', name: 'One attention head', shape: (T) => `${T} × ${T} weights`, block: true, head: true },
    { id: 'heads', name: 'Twelve heads', shape: (T) => `12 × ${T} × 64`, block: true, head: true },
    { id: 'feedforward', name: 'Feed-forward', shape: (T) => `${T} × 768`, block: true },
    { id: 'blocks', name: 'All 12 blocks', shape: (T) => `${T} × 768` },
    { id: 'prediction', name: 'Prediction', shape: () => '50,257 probabilities' },
    { id: 'break', name: 'Switch parts off', shape: () => 'experiment' }
];

let model = null;
let trace = null;
let broken = null; // the same text with parts switched off
let busy = false;
let step = 'tokens';
/** Block 5, head 12 is a good first head: it plainly attends to the previous token. */
const selected = { token: 0, block: 4, head: 11, key: 0, state: GPT2.layers };
let searchResult = '';

/* ---- helpers ---- */

const word = (token) => visibleToken(trace.words[token]);
const tokenSpan = (text) => h('span', { className: 'token' }, visibleToken(text));
const say = (text) => { $('message').textContent = text; $('message').hidden = !text; };
const fixed = (n, digits = 2) => n.toFixed(digits).replace('-', '−');

function bars(rows, highest = Math.max(...rows.map((r) => r.share))) {
    return h('div', { className: 'bars' }, rows.flatMap((r) => {
        const fill = h('i');
        fill.style.width = `${(r.share / highest) * 100}%`;
        return [r.label, h('div', { className: 'bar' }, fill), h('span', { className: 'percent' }, percent(r.share))];
    }));
}

/* ---- one picture per step ---- */

const VIEWS = {
    tokens: () => [h('div', { className: 'token-cards' }, trace.ids.map((id, i) =>
        h('div', { className: 'token-card' }, tokenSpan(trace.words[i]), h('span', {}, `ID ${id}`)))),
    trace.words.some((w) => w.includes('\uFFFD'))
        ? h('p', { className: 'key' }, '� marks part of a character: GPT-2 stores emoji and many non-English letters as several pieces.') : null],

    embeddings() {
        const parts = [
            ['Token embedding', trace.tokenEmbedding(selected.token)],
            ['+ Position embedding', trace.positionEmbedding(selected.token)],
            ['= Input to block 1', trace.embedding(selected.token)]
        ];
        const limit = limitOf(...parts.map((p) => p[1]));
        const columns = trace.changingColumns(6);
        return [
            h('p', {}, tokenSpan(trace.words[selected.token]), ` is token number ${selected.token + 1} of ${trace.length}. All 768 numbers, one thin column each:`),
            ...parts.map(([name, numbers]) => h('div', { className: 'sum-row' }, h('b', {}, name), strip(numbers, limit, { label: `${name}: 768 values` }))),
            h('div', { className: 'key' },
                h('span', {}, swatch('--positive'), 'above zero'), h('span', {}, swatch('--negative'), 'below zero'), h('span', {}, 'stronger color = further from zero')),
            h('h3', {}, 'Six of the 768 columns, as numbers'),
            h('div', { className: 'scroll' }, h('table', { className: 'numbers' },
                h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Column'), columns.map((c) => h('th', { scope: 'col' }, String(c + 1))))),
                h('tbody', {}, parts.map(([name, numbers]) => h('tr', {}, h('th', { scope: 'row' }, name.replace(' embedding', '').replace('Input to block 1', 'Sum')), columns.map((c) => h('td', {}, fixed(numbers[c], 3)))))))),
            h('p', { className: 'key' }, 'These are the columns whose position embedding changes most across your text.')
        ];
    },

    attention() {
        const { query, rows, result } = trace.workedAttention(selected.block, selected.head, selected.token);
        const picked = Math.min(selected.key, selected.token);
        const keyLimit = limitOf(query, ...rows.map((r) => r.key));
        const valueLimit = limitOf(...rows.map((r) => r.value));
        const row = rows[picked];
        const show = (n) => (n < 0 ? `(${fixed(n)})` : fixed(n));
        const terms = [0, 1, 2].map((d) => `${show(query[d])}×${show(row.key[d])}`).join(' + ');
        const weights = h('table', { className: 'worked' },
            h('colgroup', {}, ['c-token', '', 'c-score', 'c-weight', ''].map((c) => h('col', { className: c }))),
            h('thead', {}, h('tr', {}, ['Token', 'Key', 'Score (match with query)', 'Weight after softmax', 'Value'].map((t) => h('th', { scope: 'col' }, t)))),
            h('tbody', {}, rows.map((r) => {
                const bar = h('i');
                bar.style.width = `${r.weight * 100}%`;
                return h('tr', { className: [r.hidden && 'masked', r.token === picked && 'picked'].filter(Boolean).join(' '), onclick: () => { if (!r.hidden) { selected.key = r.token; render(); } } },
                    h('td', { className: 'token' }, word(r.token)),
                    h('td', {}, strip(r.key, keyLimit, { label: `Key of ${word(r.token)}` })),
                    h('td', { className: 'number' }, r.hidden ? 'masked' : fixed(r.score)),
                    h('td', {}, h('div', { className: 'weight' }, bar, h('span', {}, r.hidden ? '0%' : percent(r.weight)))),
                    h('td', {}, strip(r.value, valueLimit, { label: `Value of ${word(r.token)}` })));
            })),
            h('tfoot', {}, h('tr', {}, h('td', { colSpan: 3 }, 'Weighted average of the values:'), h('td', { colSpan: 2 }, strip(result, valueLimit, { label: 'Result of this head' })))));
        const query1 = h('div', { className: 'sum-row' }, h('b', {}, 'Query of ', tokenSpan(trace.words[selected.token])), strip(query, keyLimit, { label: 'Query: 64 values' }));
        return [
            query1, weights,
            h('h3', {}, 'One score, worked out'),
            h('p', {}, 'Multiply the query by a key, number by number, and add up all 64 products. Divide by 8 (the square root of 64) to keep scores in a sensible range. Click a row above to work out a different one.'),
            h('p', { className: 'arithmetic' }, `${word(selected.token)} asks ${word(picked)}:  ${terms} + … = ${fixed(row.product)}   →   ${fixed(row.product)} ÷ 8 = ${fixed(row.score)}   →   softmax gives ${percent(row.weight)}`)
        ];
    },

    heads() {
        const matrix = (head) => trace.ids.map((_, from) => trace.attention(selected.block, head, from));
        const rows = matrix(selected.head);
        const choose = (from, to) => { selected.token = from; selected.key = to; searchResult = ''; render({ focus: '.matrix .picked' }); };
        const key = Math.min(selected.key, selected.token);
        const table = h('table', { className: 'cells matrix' },
            h('thead', {}, h('tr', {}, h('td'), trace.words.map((_, i) => h('th', { scope: 'col' }, h('span', { className: 'tall' }, word(i)))))),
            h('tbody', {}, rows.map((weights, from) => h('tr', {}, h('th', { scope: 'row' }, word(from)), weights.map((w, to) =>
                h('td', {}, to > from ? null : shade(h('button', {
                    type: 'button', className: from === selected.token && to === key ? 'picked' : '', onclick: () => choose(from, to),
                    'aria-label': `${word(from)} draws ${percent(w)} from ${word(to)}`, title: `${word(from)} draws ${percent(w)} from ${word(to)}`
                }, w >= 0.095 ? String(Math.round(w * 100)) : ''), w)))))));

        const find = (measure, describe) => {
            const best = trace.strongestHead(measure);
            selected.block = best.layer;
            selected.head = best.head;
            searchResult = `Of all 144 heads, block ${best.layer + 1}, head ${best.head + 1} ${describe(percent(best.share))}.`;
            render();
        };
        const pattern = (name, words) => h('button', { type: 'button', className: 'btn btn-secondary', disabled: trace.length < 3,
            onclick: () => find((l, i) => trace.headPattern(l, i)[name], (p) => `gives the most weight to ${words}: ${p} on average, from the third token on`) }, `…to ${words}`);
        const from = selected.token;
        return [
            h('h3', {}, `The 12 heads of block ${selected.block + 1}`),
            h('div', { className: 'minis' }, Array.from({ length: GPT2.heads }, (_, head) =>
                h('button', { type: 'button', className: 'mini', 'aria-pressed': String(head === selected.head), onclick: () => { selected.head = head; searchResult = ''; render(); } },
                    miniMatrix(matrix(head)), `Head ${head + 1}`))),
            h('h3', {}, `Block ${selected.block + 1}, head ${selected.head + 1}, enlarged (percent)`),
            h('div', { className: 'heads-layout' },
                h('div', { className: 'scroll' }, arrowKeys(table)),
                h('div', { className: 'side' },
                    h('p', {}, tokenSpan(trace.words[from]), ` draws ${percent(rows[from][key])} of its information from `, tokenSpan(trace.words[key]), ' in this head.'),
                    h('p', {}, h('strong', {}, 'Find the head that gives the most weight…')),
                    h('button', { type: 'button', className: 'btn btn-secondary', onclick: () => find((l, i) => trace.attention(l, i, from)[key],
                        (p) => `gives the most weight from “${word(from)}” to “${word(key)}”: ${p}`) }, '…from ', tokenSpan(trace.words[from]), ' to ', tokenSpan(trace.words[key])),
                    pattern('previous', 'the previous token'), pattern('self', 'the token itself'), pattern('first', 'the first token'),
                    h('p', { role: 'status' }, searchResult)))
        ];
    },

    feedforward() {
        const { token, block } = selected;
        const neurons = trace.neurons(block, token);
        const active = neurons.filter((n) => n > 0).length;
        const parts = trace.residual(block, token);
        const lengths = [['Coming in', parts.incoming], ['Added by attention', parts.attention], ['Added by feed-forward', parts.feedForward], ['Going out (the sum)', parts.outgoing]]
            .map(([name, v]) => [name, vectorLength(v)]);
        const longest = Math.max(...lengths.map((l) => l[1]));
        const before = trace.guesses(block, token)[0], after = trace.guesses(block + 1, token)[0];
        return [
            h('h3', {}, 'The 3,072 values inside the network for ', tokenSpan(trace.words[token])),
            strip(neurons, limitOf(neurons.filter((n) => n > 0)), { columns: 96, className: 'neurons', label: `${active} of 3072 values are above zero` }),
            h('p', { className: 'key' }, `${active.toLocaleString('en-US')} of 3,072 are above zero (orange). The rest have been squeezed to nearly nothing, so each token switches on its own small set. Select another token to compare.`),
            h('h3', {}, `What block ${block + 1} adds to the vector`),
            h('div', { className: 'residual' }, lengths.flatMap(([name, length]) => {
                const fill = h('i');
                fill.style.width = `${(length / longest) * 100}%`;
                return [h('span', {}, name), h('div', { className: 'bar' }, fill), h('span', { className: 'percent' }, fixed(length, 1))];
            })),
            h('p', { className: 'key' }, 'Bars show the length of each vector. The lengths do not add up exactly, because the vectors point in different directions.'),
            h('p', {}, 'Best guess for the next token if the model stopped before this block: ', tokenSpan(model.word(before.id)), ` (${percent(before.probability)}). After it: `, tokenSpan(model.word(after.id)), ` (${percent(after.probability)}).`)
        ];
    },

    blocks() {
        const states = Array.from({ length: GPT2.layers + 1 }, (_, i) => i);
        const pick = (state, token) => { selected.state = state; selected.token = token; render({ focus: '.lens .picked' }); };
        const table = h('table', { className: 'cells lens' },
            h('thead', {}, h('tr', {}, h('td'), trace.words.map((_, i) => h('th', { scope: 'col' }, word(i))))),
            h('tbody', {}, states.map((state) => h('tr', {}, h('th', { scope: 'row' }, state ? `Block ${state}` : 'Embeddings'), trace.ids.map((_, token) => {
                const best = trace.guesses(state, token)[0];
                const text = visibleToken(model.word(best.id));
                return h('td', {}, shade(h('button', { type: 'button', className: state === selected.state && token === selected.token ? 'picked' : '', onclick: () => pick(state, token),
                    title: `${text} (${percent(best.probability)})`, 'aria-label': `${state ? `After block ${state}` : 'Embeddings only'}, after ${word(token)}: ${text}, ${percent(best.probability)}` }, text), best.probability));
            })))));
        const top = trace.guesses(GPT2.layers, selected.token).slice(0, 3);
        const series = top.map((g, rank) => ({ name: visibleToken(model.word(g.id)), values: trace.rise(selected.token, rank) }));
        const label = selected.state ? `After block ${selected.state}` : 'With embeddings only';
        return [
            h('p', {}, 'Columns are the tokens of your text. Each square guesses what comes after that token. Click any square.'),
            h('div', { className: 'scroll' }, arrowKeys(table)),
            h('div', { className: 'compare', style: 'margin-top:1.5rem' },
                h('div', {}, h('h3', {}, `${label}, guesses for what follows `, tokenSpan(trace.words[selected.token])), guessBars(trace, selected.state, selected.token, 5)),
                h('div', {}, h('h3', {}, 'How the three final guesses rise'), riseChart(series),
                    h('div', { className: 'key' }, series.map((s, n) => h('span', {}, swatch(`--line-${n + 1}`, true), h('span', { className: 'token' }, s.name))))))
        ];
    },

    prediction() {
        const last = trace.length - 1;
        const guesses = trace.guesses(GPT2.layers, selected.token);
        const shown = guesses.reduce((sum, g) => sum + g.probability, 0);
        const pieces = [
            h('p', { className: 'sentence' }, trace.words.slice(0, selected.token + 1).join(''), h('mark', {}, model.word(guesses[0].id).replace(/\n/g, '↵') + ' ?')),
            guessBars(trace, GPT2.layers, selected.token, 10),
            h('p', { className: 'key' }, `The other 50,247 tokens share the remaining ${percent(1 - shown)}.`)
        ];
        if (selected.token === last) {
            const full = trace.length >= MAX_TOKENS;
            pieces.push(h('div', { className: 'actions' },
                h('button', { type: 'button', className: 'btn btn-secondary', id: 'add-top', disabled: full, onclick: () => extend(guesses[0].id) }, 'Add ', tokenSpan(model.word(guesses[0].id)), ' and run again'),
                h('button', { type: 'button', className: 'btn btn-secondary', disabled: full, onclick: () => extend(guesses[1].id) }, 'Add the runner-up, ', tokenSpan(model.word(guesses[1].id))),
                h('button', { type: 'button', className: 'btn btn-secondary', disabled: trace.length < 2, onclick: () => { setText(trace.words.slice(0, -1).join('')); runIds(trace.ids.slice(0, -1)); } }, 'Remove the last token')));
            if (full) pieces.push(h('p', { className: 'key' }, `This page stops at ${MAX_TOKENS} tokens so that the pictures stay readable.`));
        } else {
            const actual = trace.ids[selected.token + 1];
            const found = guesses.findIndex((g) => g.id === actual);
            pieces.push(h('p', {}, 'Your text actually continues with ', tokenSpan(trace.words[selected.token + 1]), found < 0 ? ', which is not among the top 10 guesses.' : `, which is guess number ${found + 1}.`,
                ' During training, the model makes a guess at every position like this one and is corrected each time.'));
        }
        return pieces;
    },

    break() {
        const off = [...document.querySelectorAll('#switches input:checked')].map((box) => box.parentElement.textContent.trim().split(',')[0].toLowerCase());
        const last = trace.length - 1;
        const top = trace.guesses(GPT2.layers, last)[0];
        const side = (title, t) => h('div', {}, h('h3', {}, title), guessBars(t, GPT2.layers, last, 6, 1));
        return [
            h('p', { className: 'sentence' }, trace.words.join(''), h('mark', {}, ' ?')),
            h('div', { className: 'compare' },
                side('The whole model', trace),
                off.length && broken ? side(`Without ${off.join(' and ')}`, broken) : h('p', {}, 'Tick a box above to compare.')),
            off.length && broken ? h('p', {}, 'The whole model\'s first choice was ', tokenSpan(model.word(top.id)), '. ', compareTop(top, broken.guesses(GPT2.layers, last))) : null
        ];
    }
};

function compareTop(top, guesses) {
    const rank = guesses.findIndex((g) => g.id === top.id);
    if (rank === 0) return `It is still first, at ${percent(guesses[0].probability)} instead of ${percent(top.probability)}.`;
    if (rank > 0) return `It is now number ${rank + 1}, at ${percent(guesses[rank].probability)} instead of ${percent(top.probability)}.`;
    return 'It is no longer among the top 10.';
}

const guessBars = (t, state, token, count, highest) => bars(t.guesses(state, token).slice(0, count).map((g) => ({ label: tokenSpan(model.word(g.id)), share: g.probability })), highest);

function swatch(variable, solid) {
    const box = h('i', { className: 'swatch' });
    box.style.background = solid ? `var(${variable})` : `rgb(var(${variable}))`;
    return box;
}

/* ---- running the model ---- */

function setBusy(value) {
    busy = value;
    $('run').disabled = value;
    for (const box of document.querySelectorAll('#switches input')) box.disabled = value;
}

const setText = (text) => { $('prompt-text').value = text; };

/** Let the page repaint (for example, a pressed button) before the model occupies the browser. */
const breathe = () => new Promise((resolve) => setTimeout(resolve, 30));

function reportFailure(error) {
    console.error(error);
    say(`GPT-2 stopped with an error: ${error.message}. Reload the page and try a shorter text.`);
}

async function runIds(ids) {
    if (busy) return;
    setBusy(true);
    try {
        await breathe();
        const next = await model.run(ids);
        broken = await runBroken(ids);
        if (!trace) $('guide').open = false; // make room, so that the first result is in view
        trace = next;
        Object.assign(selected, { token: ids.length - 1, key: Math.max(0, ids.length - 2), state: GPT2.layers });
        searchResult = '';
        render();
    } catch (error) {
        reportFailure(error);
    } finally {
        setBusy(false);
    }
}

async function runBroken(ids) {
    const switches = Object.fromEntries([...document.querySelectorAll('#switches input:checked')].map((box) => [box.name, 0]));
    return Object.keys(switches).length ? model.run(ids, switches) : null;
}

function extend(id) {
    const ids = [...trace.ids, id];
    setText(ids.map((i, n) => trace.words[n] ?? model.word(i)).join('').replace(/\n/g, ' '));
    runIds(ids);
}

async function start() {
    if (busy) return;
    const text = $('prompt-text').value.replace(/\s+$/, '');
    if (!text) return say('Type a few words first, or pick an example.');
    say('');
    if (!model) {
        setBusy(true);
        try {
            model = await loadGpt2(status);
        } catch {
            return; // the status line says what happened and offers another try
        } finally {
            setBusy(false);
        }
        $('run').textContent = 'Run';
        return start(); // use the text as it is now, in case it was edited during the download
    }
    let ids = model.tokenize(text);
    if (ids.length > MAX_TOKENS) {
        say(`That is ${ids.length} tokens. Using the first ${MAX_TOKENS}, so that the pictures stay readable.`);
        ids = ids.slice(0, MAX_TOKENS);
    }
    return runIds(ids);
}

/* ---- page ---- */

function show(id, { updateAddress = true } = {}) {
    step = id;
    for (const { id: other } of STEPS) $(`step-${other}`).hidden = other !== id;
    if (updateAddress) history.replaceState(null, '', `#${id}`);
    render();
}

function render({ focus } = {}) {
    const index = STEPS.findIndex((s) => s.id === step);
    const { block, head } = STEPS[index];
    const T = trace ? trace.length : 'T';

    $('map').replaceChildren(h('div', { className: 'bracket', 'aria-hidden': 'true' }, 'one block, repeated 12 times'),
        ...STEPS.map((s, i) => h('button', { type: 'button', 'aria-current': s.id === step ? 'step' : undefined, onclick: () => { show(s.id); $('map').querySelector('[aria-current]').focus({ preventScroll: true }); } },
            h('b', {}, `${i + 1}. ${s.name}`), h('span', {}, s.shape(T)))));
    $('previous-step').disabled = index === 0;
    $('next-step').disabled = index === STEPS.length - 1;

    const chipFocused = document.activeElement?.classList.contains('chip');
    $('context').hidden = !trace || step === 'tokens' || step === 'break';
    $('layer-controls').hidden = !block;
    $('head-control').hidden = !head;
    const view = document.querySelector(`[data-view="${step}"]`);
    if (!trace) {
        view.replaceChildren(h('p', { className: 'waiting' }, 'Run a sentence at the top of the page to see this step.'));
        return;
    }
    $('token-chips').replaceChildren(...trace.words.map((_, i) => h('button', {
        type: 'button', className: 'chip', 'aria-pressed': String(i === selected.token), onclick: () => { selected.token = i; searchResult = ''; render(); }
    }, word(i))));
    if (chipFocused) $('token-chips').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    $('block-select').value = selected.block;
    $('head-select').value = selected.head;

    const scrolled = view.querySelector('.scroll')?.scrollLeft ?? 0;
    view.replaceChildren(...VIEWS[step]().filter(Boolean));
    const scroller = view.querySelector('.scroll');
    if (scroller) {
        scroller.scrollLeft = scrolled;
        const cell = scroller.querySelector('.picked')?.getBoundingClientRect(); // wide tables on phones: keep the chosen cell in view
        const frame = scroller.getBoundingClientRect();
        const labels = scroller.querySelector('tbody th').offsetWidth;
        if (cell && cell.right > frame.right) scroller.scrollLeft += cell.right - frame.right + 4;
        else if (cell && cell.left < frame.left + labels) scroller.scrollLeft -= frame.left + labels - cell.left + 4;
    }
    if (focus) view.querySelector(focus)?.focus({ preventScroll: true });
}

const status = new ModelStatus($('model-status'), { onRetry: start });

for (const [id, count] of [['block-select', GPT2.layers], ['head-select', GPT2.heads]]) {
    $(id).append(...Array.from({ length: count }, (_, i) => h('option', { value: i }, String(i + 1))));
    $(id).addEventListener('change', (event) => { selected[id.split('-')[0]] = Number(event.target.value); searchResult = ''; render(); });
}
$('examples').append(...EXAMPLES.map((text) => h('button', { type: 'button', className: 'pill', onclick: () => { if (busy && model) return; setText(text); say(''); if (model) start(); } }, text)));
$('prompt-form').addEventListener('submit', (event) => { event.preventDefault(); start(); });
$('switches').addEventListener('change', async () => {
    if (!trace || busy) return;
    setBusy(true);
    try {
        await breathe();
        broken = await runBroken(trace.ids);
        render();
    } catch (error) {
        reportFailure(error);
    } finally {
        setBusy(false);
    }
});
const move = (by) => {
    show(STEPS[STEPS.findIndex((s) => s.id === step) + by].id);
    $('map').scrollIntoView({ block: 'nearest' });
};
$('previous-step').addEventListener('click', () => move(-1));
$('next-step').addEventListener('click', () => move(1));

/* Which tokens may each kind of model see? Rows ask, columns answer. */
const mask = (sees) => h('div', { className: 'mask', role: 'img', 'aria-label': 'Grid of which tokens each token can see' },
    Array.from({ length: 25 }, (_, i) => h('i', { className: sees(Math.floor(i / 5), i % 5) ? 'on' : '' })));
$('family').append(
    h('div', {}, h('h3', {}, 'Decoder only: GPT-2'), mask((row, column) => column <= row), h('p', {}, 'Each token sees itself and earlier tokens. Good for writing, one token at a time. Most of today\'s chat models are of this kind.')),
    h('div', {}, h('h3', {}, 'Encoder only: BERT'), mask(() => true), h('p', {}, 'Every token sees the whole text, in both directions. Good for understanding text that is already complete. Try the ', h('a', { href: '../bert-mlm/' }, 'BERT demo'), '.')),
    h('div', {}, h('h3', {}, 'Encoder and decoder: T5, original transformer'), mask(() => true), mask((row, column) => column <= row),
        h('p', {}, 'An encoder reads the input, then a decoder writes the output. In an extra attention step, the decoder\'s queries look up the encoder\'s keys and values. First built for translation.')));

const root = document.documentElement;
function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    $('theme-icon').textContent = theme === 'dark' ? '\u{1F319}' : '\u2600\uFE0F';
}
let theme = 'dark';
try { theme = localStorage.getItem('theme') || 'dark'; } catch { /* storage is blocked: keep the default */ }
applyTheme(theme);
$('theme-toggle').addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem('theme', next); } catch { /* the choice lasts for this visit only */ }
    render(); // canvases hold fixed colors
});

const fromAddress = () => { const id = location.hash.slice(1); return STEPS.some((s) => s.id === id) ? id : 'tokens'; };
window.addEventListener('hashchange', () => show(fromAddress(), { updateAddress: false }));
show(fromAddress(), { updateAddress: false });
