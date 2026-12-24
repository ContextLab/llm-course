/** Activity 1: see the probabilities, bend them with the settings, and draw from them. */
import { bar, brokenNote, h, percent, token, whole } from '../draw.js';
import { applySettings, effectiveChoices, pick, random } from '../sampling.js';
import { BASE } from '../models.js';

const ROWS = 12;

/** Real SmolLM2 scores that come with the page. */
async function loadSaved() {
    const file = (name) => fetch(new URL(`../../data/${name}`, import.meta.url)).then((r) => {
        if (!r.ok) throw new Error(`${name}: ${r.status}`);
        return r;
    });
    const [{ size, texts }, vocabulary, scores] = await Promise.all([
        file('saved.json').then((r) => r.json()), file('vocabulary.json').then((r) => r.json()), file('saved-scores.u16').then((r) => r.arrayBuffer())]);
    const steps = new Uint16Array(scores);
    return new Map(texts.map(({ text, ids, low, step }, i) =>
        [text, { text, seen: ids.slice(1), logits: Float32Array.from(steps.subarray(i * size, (i + 1) * size), (n) => low + n * step), word: (id) => vocabulary[id], isEnd: (id) => id === BASE.start, source: 'saved' }]));
}

/** The strip from 0 to 1 that a random number lands on. */
function strip(result, word, drawn) {
    const parts = [];
    let covered = 0;
    for (let i = 0; i < Math.min(result.kept, 40); i++) {
        const share = result.after[result.order[i]];
        if (share < 0.004) break;
        const part = h('span', { title: `${word(result.order[i])}: ${percent(share)}`, className: drawn?.id === result.order[i] ? 'hit' : '' }, share > 0.055 ? token(word(result.order[i])) : null);
        part.style.width = `${share * 100}%`;
        parts.push(part);
        covered += share;
    }
    if (covered < 0.9999) {
        const rest = h('span', { className: 'rest' }, 1 - covered > 0.12 ? 'many small ones' : null);
        rest.style.width = `${(1 - covered) * 100}%`;
        parts.push(rest);
    }
    const pointer = drawn ? h('i', { className: 'pointer' }) : null;
    if (pointer) pointer.style.left = `${drawn.point * 100}%`;
    return h('div', { className: 'strip', role: 'img', 'aria-label': 'Kept tokens laid end to end from 0 to 1' }, parts, pointer);
}

export function chooseView(page) {
    let saved = null, current = null, result = null;
    let draws = 0, tally = new Map(), last = null;

    const picture = h('div', { className: 'view' }, h('p', {}, 'Loading the saved example…'));
    const drawOne = h('button', { type: 'button', className: 'btn btn-primary', onclick: () => draw(1) }, 'Pick a token');
    const drawMany = h('button', { type: 'button', className: 'btn btn-secondary', onclick: () => draw(100) }, 'Pick 100 times');
    const compute = page.action(() => `Ask ${page.writer.name} about this text`, () => page.writer, ask);
    const element = h('div', {}, picture, h('div', { className: 'actions' }, drawOne, drawMany, compute));

    loadSaved().then((map) => { saved = map; refresh(); }, (error) => {
        console.warn(error);
        saved = new Map();
        refresh();
    });

    async function ask(model) {
        const text = page.text();
        const ids = page.encode(model, text);
        const [logits] = await model.next([ids]);
        current = { text, seen: ids.slice(1), logits, word: (id) => model.word(id), isEnd: (id) => model.isEnd(id), source: model.spec.name };
        refresh();
    }

    function draw(times) {
        for (let i = 0; i < times; i++) {
            const point = random(page.seed, draws++);
            last = { ...pick(result, point), point };
            tally.set(last.id, (tally.get(last.id) ?? 0) + 1);
        }
        render();
    }

    /** Find numbers for the text in the box, without starting a download. */
    function refresh() {
        const text = page.prompt;
        if (current?.text !== text || (current.source !== 'saved' && current.source !== page.writer.name)) current = null;
        if (!current && page.writer === BASE) current = saved?.get(text) ?? null;
        draws = 0;
        tally = new Map();
        last = null;
        result = current && applySettings(current.logits, page.settings, current.seen);
        if (saved) render();
    }

    function render() {
        drawOne.disabled = drawMany.disabled = !result;
        compute.hidden = Boolean(current && current.source !== 'saved');
        if (!current) {
            picture.replaceChildren(h('p', { className: 'waiting' }, `No probabilities for this text yet. Press “Ask ${page.writer.name}” below, or choose one of the example texts.`));
            return;
        }
        const { before, after, order, afterTopK, kept } = result;
        const { word, seen, isEnd } = current;
        const name = (id) => (isEnd(id) ? '⏹ end of text' : token(word(id)));
        const size = order.length;
        const favorites = applySettings(current.logits, { temperature: 1, topK: 0, topP: 1, penalty: 1 }).order.subarray(0, ROWS);
        const shown = new Set(favorites);
        for (const id of order.subarray(0, 4)) if (after[id] > 0) shown.add(id);
        if (last) shown.add(last.id);
        const rows = [...shown].sort((a, b) => before[b] - before[a]);
        const rest = { before: 1, after: 1, picks: draws };
        for (const id of rows) { rest.before -= before[id]; rest.after -= after[id]; rest.picks -= tally.get(id) ?? 0; }
        // One scale for every bar, the "others" included, so that widths can be compared.
        const highest = Math.max(rest.before, rest.after, ...rows.flatMap((id) => [before[id], after[id]]));

        const line = (name, was, is, picks, className) => h('tr', { className }, h('th', { scope: 'row' }, name),
            h('td', { className: 'pair' }, bar(Math.max(0, was / highest), 'was'), bar(Math.max(0, is / highest))),
            h('td', {}, percent(Math.max(0, was))), h('td', { className: 'after' }, is <= 1e-12 ? 'cut' : percent(is)), draws ? h('td', {}, whole(picks)) : null);
        const already = new Set(seen);
        const table = h('table', { className: 'odds' },
            h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Next token'), h('td'), h('th', { scope: 'col' }, 'Model'), h('th', { scope: 'col' }, 'After settings'), draws ? h('th', { scope: 'col' }, 'Picked') : null)),
            h('tbody', {}, rows.map((id) => line([name(id), page.settings.penalty > 1 && already.has(id) ? h('small', {}, ' in text') : null], before[id], after[id], tally.get(id) ?? 0,
                [after[id] === 0 && 'cut', last?.id === id && 'hit'].filter(Boolean).join(' '))),
                line(`${whole(size - rows.length)} others`, rest.before, Math.max(0, rest.after), rest.picks, 'others')));

        const cuts = [];
        if (page.settings.temperature === 0) cuts.push('Temperature 0 keeps only the top token.');
        else {
            if (afterTopK < size) cuts.push(`Top-k kept ${whole(afterTopK)} of ${whole(size)} tokens.`);
            if (page.settings.topP < 1) cuts.push(`Top-p kept ${whole(kept)} of ${whole(afterTopK)}.`);
        }
        const drawnText = last && h('p', { role: 'status' }, `Random number ${last.point.toFixed(3)} lands on `, name(last.id), `, which covers ${last.from.toFixed(3)} to ${last.to.toFixed(3)}.`,
            draws > 1 ? ` That was pick ${whole(draws)}.` : '');
        picture.replaceChildren(
            h('p', { className: 'sentence' }, current.text, ' ', last ? h('mark', {}, isEnd(last.id) ? name(last.id) : word(last.id).trim() || name(last.id)) : h('span', { className: 'gap' }, '?')),
            h('div', { className: 'key' }, h('span', {}, h('i', { className: 'swatch was' }), 'the model’s probabilities'), h('span', {}, h('i', { className: 'swatch' }), 'after your settings')),
            table, brokenNote(rows.map(word)) ?? '',
            h('p', {}, `As uncertain as choosing among `, h('strong', {}, `${effectiveChoices(before).toFixed(1)}`), ' equally likely tokens before, ', h('strong', {}, `${effectiveChoices(after).toFixed(1)}`), ' after. ', cuts.join(' ')),
            h('h3', {}, 'How a token is picked'),
            h('p', {}, 'Lay the kept tokens end to end. Each is as wide as its probability after your settings. Draw a random number from 0 to 1 and take the token it lands on.'),
            strip(result, word, last), drawnText || '',
            h('p', { className: 'source' }, current.source === 'saved'
                ? 'These numbers were computed with SmolLM2 and saved with the page. For your own text, use the button below.'
                : `Computed by ${current.source} on your computer just now.`));
    }

    return { element, refresh };
}
