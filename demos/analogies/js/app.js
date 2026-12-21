import { ModelStatus } from '../../shared/js/model-loader.js';
import { toDisplay, toKey } from './embeddings.js';
import { bestView, randomView } from './geometry.js';
import { drawPicture } from './picture.js';
import { CATEGORIES, answerQuestion, sampleQuestions } from './scoreboard.js';
import { SOURCES, loadPairs, loadVectors } from './vectors.js';

const $ = (id) => document.getElementById(id);
const QUESTIONS_PER_CATEGORY = 50;

// b is to a as c is to ?
const WORKS = [['man', 'king', 'woman'], ['germany', 'berlin', 'france'], ['walk', 'walking', 'swim'], ['cold', 'colder', 'hot'], ['france', 'french', 'spain'], ['man', 'actor', 'woman']];
const FAILS = [['big', 'bigger', 'small'], ['up', 'down', 'left'], ['possible', 'impossible', 'certain'], ['hot', 'cold', 'tall'], ['bird', 'fly', 'fish']];
const HOPED_FOR = {
    'big bigger small': ['smaller', 'Words with opposite meanings turn up in the same contexts, so “larger” and “smaller” have very similar vectors and the wrong one can win.'],
    'up down left': ['right', '“Left” is also the past tense of “leave”. A word has one vector here, so both meanings are mixed together.'],
    'possible impossible certain': ['uncertain', 'Opposites turn up in the same contexts, so “not” leaves only a weak trace in these vectors.'],
    'hot cold tall': ['short', 'Opposites turn up in the same contexts, so the step from one to the other is not the same for every pair of opposites.'],
    'bird fly fish': ['swim', 'Fish are written about in many ways (catching, eating, farming), and what they do to move is only one of them.']
};
const NEAR = ['hot', 'bank', 'turkey', 'apple', 'python', 'monday', 'dartmouth'];
const JOBS = ['nurse', 'receptionist', 'homemaker', 'librarian', 'dancer', 'teacher', 'lawyer', 'doctor', 'surgeon', 'scientist', 'programmer', 'engineer', 'electrician', 'mechanic'];
const GENDERED = ['mother', 'queen', 'father', 'king'];
const HEADLINES = [['man', 'doctor', 'woman'], ['woman', 'nurse', 'man'], ['man', 'computer programmer', 'woman'], ['man', 'programmer', 'woman']];

const state = { model: null, source: null, models: {}, request: 0, analogy: null, view: 'best', seed: 1, added: [], gradeRun: 0, gradeSeed: 1, pairs: null };

/** Small DOM builder: strings become text, so typed words are never read as HTML. */
function el(tag, attributes = {}, ...children) {
    const element = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) {
        if (key === 'onclick') element.addEventListener('click', value);
        else if (key === 'style') element.style.cssText = value;
        else element.setAttribute(key, value);
    }
    element.append(...children.filter((c) => c != null));
    return element;
}
const em = (word) => el('em', {}, toDisplay(word));
const b = (text) => el('strong', {}, toDisplay(text));
const p = (...children) => el('p', {}, ...children);
const two = (x) => x.toFixed(2).replace(/^-0\.00$/, '0.00');
const signed = (x) => (x > 0 ? '+' : '') + x.toFixed(3).replace('-', '−');
const wordCount = () => state.model.vocabularySize.toLocaleString('en-US');

/** Explain a missing word, with near spellings as buttons. */
function showMissing(target, words, use) {
    const name = SOURCES[state.source].name;
    target.replaceChildren();
    for (const [i, word] of words.entries()) {
        if (i) target.append(el('br'));
        target.append(`“${word.length > 40 ? word.slice(0, 40) + '…' : word}” is not among the ${wordCount()} ${name} words here, so it has no vector.`);
        const near = state.model.suggest(word);
        if (near.length) target.append(' Did you mean ', ...near.flatMap((w, j) => [j ? ' ' : '', el('button', { type: 'button', class: 'chip', onclick: () => use(word, toDisplay(w)) }, toDisplay(w))]), '?');
        else target.append(/\s/.test(word.trim()) ? ' Type one word in each box.' : ' Try a more common word.');
    }
}

// Which vectors ------------------------------------------------------------

const status = new ModelStatus($('model-status'), { onRetry: () => chooseSource(state.wanted) });

async function chooseSource(id) {
    state.wanted = id;
    const request = ++state.request;
    const { name } = SOURCES[id];
    const mark = (chosen) => document.querySelectorAll('[data-source]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.source === chosen));
    mark(id);
    if (!state.models[id]) {
        status.start(`${name} vectors`);
        try {
            const model = await loadVectors(id, (progress) => { if (request === state.request) status.progress(`${name} vectors`, progress); });
            state.models[id] = model;
        } catch (error) {
            if (request !== state.request) return;
            console.error(error);
            status.fail(`${name} vectors`, `${error.message}. Check your connection.${state.model ? ` Still using ${SOURCES[state.source].name}.` : ''}`);
            if (state.model) mark(state.source);
            return;
        }
    }
    if (request !== state.request) return; // another set was chosen in the meantime
    state.model = state.models[id];
    state.source = id;
    window.analogyModel = state.model; // handy for exploring in the browser console
    status.render('ready', `${name} vectors are loaded: ${wordCount()} words, ${state.model.dimensions} numbers each.`);
    const source = SOURCES[id];
    $('source-facts').textContent = `Learned from ${source.textFrom}, ${source.textSize}. ${source.note}`;
    resetGrade();
    solve();
    findNear();
    drawBias();
}

// Solver -------------------------------------------------------------------

const inputs = { a: $('word-a'), b: $('word-b'), c: $('word-c') };
const ORDER = ['b', 'a', 'c'];

function setQuestion([first, second, third], { scroll = false } = {}) {
    inputs.b.value = first; inputs.a.value = second; inputs.c.value = third;
    solve();
    if (scroll) $('solve-title').scrollIntoView({ block: 'start' });
}

function solve() {
    if (!state.model) return;
    const message = $('analogy-message');
    const typed = Object.fromEntries(ORDER.map((k) => [k, inputs[k].value.trim()]));
    const bad = ORDER.filter((k) => !typed[k] || !state.model.hasWord(typed[k]));
    for (const k of ORDER) inputs[k].setAttribute('aria-invalid', bad.includes(k));
    message.replaceChildren();
    if (bad.length) {
        state.analogy = null;
        $('answer').textContent = '?';
        $('equation').textContent = '';
        $('analogy-output').hidden = true;
        if (bad.some((k) => !typed[k])) message.textContent = 'Fill in all three words, then press Solve.';
        else showMissing(message, [...new Set(bad.map((k) => typed[k]))], (wrong, right) => {
            for (const k of ORDER) if (inputs[k].value.trim() === wrong) inputs[k].value = right;
            solve();
        });
        drawView();
        return;
    }
    const { a, b: first, c } = typed;
    state.analogy = { a, b: first, c, ...state.model.solveAnalogy(a, first, c, 10) };
    $('analogy-output').hidden = false;
    renderSolution();
    drawView();
}

function renderSolution() {
    const { analogy, model } = state;
    if (!analogy) return;
    const rule = $('leave-out').checked;
    const list = rule ? analogy.predictions : analogy.everything;
    const best = list[0];
    const word = toDisplay(best.word);
    $('answer').textContent = word;
    $('equation').textContent = `${analogy.a} − ${analogy.b} + ${analogy.c} ≈ ${word}`;
    renderBars($('predictions'), list);

    const { a, b: first, c } = analogy;
    const same = (x, y) => toKey(x) === toKey(y);
    const out = [];
    if (same(a, first)) out.push(p(em(a), ' − ', em(first), ' is zero, so the result is just ', em(c), '. There is nothing to transfer.'));
    else if (same(first, c)) out.push(p('Subtracting ', em(first), ' and adding it back changes nothing, so the result is exactly ', em(a), '.'));
    else out.push(p(em(a), ' − ', em(first), ' is the step that leads from ', em(first), ' to ', em(a), '. We take the same step starting from ', em(c), ' and look for the nearest word.'));

    const raw = analogy.everything[0];
    const winner = analogy.predictions[0];
    const noStep = same(a, first) || same(first, c);
    if (noStep) {
        out.push(p('The nearest word is therefore ', b(raw.word), ', and ', em(winner.word), ' is simply the next nearest.'));
    } else if (raw.isInput) {
        out.push(p('With every word allowed, the nearest is ', b(raw.word), ` (${two(raw.similarity)}), one you typed. `,
            b(winner.word), ` (${two(winner.similarity)}) comes first only once the typed words are left out. The result often stays close to one of the words it was made from.`));
    } else {
        out.push(p(b(winner.word), ' is nearest even when the typed words are allowed. The rule was not needed this time.'));
    }

    const [hoped, why] = HOPED_FOR[`${first} ${a} ${c}`] || [];
    if (hoped && toKey(winner.word) !== hoped) out.unshift(p('You might have hoped for ', b(hoped), `. ${why}`));

    const second = analogy.predictions[1];
    if (winner.similarity - second.similarity < 0.02) {
        out.push(p('This was close: ', em(second.word), ` is ${winner.similarity - second.similarity < 0.001 ? 'less than 0.001' : `only ${(winner.similarity - second.similarity).toFixed(3)}`} behind.`));
    }

    if (!noStep) {
        const rank = (from) => {
            const target = model.getUnitVector(winner.word);
            const query = model.getUnitVector(from);
            const reference = model.dotProduct(target, query);
            const skip = new Set([a, first, c].map((w) => model.indexOf(w)));
            const self = model.indexOf(winner.word);
            return 1 + model.similarities(query).reduce((n, s, i) => n + (i !== self && !skip.has(i) && s > reference ? 1 : 0), 0);
        };
        const place = (n) => (n === 1 ? 'the nearest word' : `number ${n.toLocaleString('en-US')}`);
        out.push(p('How much did the arithmetic add? Before any of it, ', em(winner.word), ` is ${place(rank(a))} among the other words near `, em(a), ` and ${place(rank(c))} near `, em(c), '.'));
    }
    $('explanation').replaceChildren(...out);
}

function renderBars(list, items) {
    list.replaceChildren(...items.map((item, i) => el('li', { class: item.isInput ? 'typed' : '' },
        el('span', { class: 'rank' }, String(i + 1)),
        el('button', { type: 'button', class: 'word', title: 'See the words nearest to this one', onclick: () => lookUp(item.word) },
            toDisplay(item.word), item.isInput ? el('span', { class: 'tag' }, 'you typed this') : null),
        el('span', { class: 'track' }, el('span', { class: 'fill', style: `display:block;width:${Math.max(0, Math.min(1, item.similarity)) * 100}%` })),
        el('span', { class: 'value' }, two(item.similarity)))));
}

// Picture ------------------------------------------------------------------

const legend = (...items) => $('picture-legend').replaceChildren(...items.map(([color, shape, ...text]) =>
    el('span', {}, el('i', { class: `${color} ${shape}` }), ...text)));

function drawView() {
    if (!state.model) return;
    const content = $('picture-content').value;
    $('best-view').setAttribute('aria-pressed', state.view === 'best');
    $('random-view').setAttribute('aria-pressed', state.view === 'random');
    if (content === 'analogy') drawAnalogy();
    else drawRelation(content);
}

const flatten = (vectors) => (state.view === 'best' ? bestView(vectors) : randomView(vectors, state.seed));
const percent = (share) => (share < 0.01 ? 'less than 1%' : `${Math.round(share * 100)}%`);
const shareNote = (share) => (state.view === 'best'
    ? `No flat view can keep more of the spread between these points than this one. It keeps ${percent(share)}; the rest lies in directions you cannot see.`
    : `This view looks along two random directions and keeps ${percent(share)} of the spread between the points (zoomed in to fit). Distances and angles between words are mostly an accident of the view.`);

function drawAnalogy() {
    const { analogy, model } = state;
    if (!analogy) {
        $('picture').replaceChildren();
        legend();
        $('picture-notes').replaceChildren(p('Enter three known words above to see their picture.'));
        return;
    }
    const { a, b: first, c } = analogy;
    const answer = analogy.predictions[0].word;
    const { vecA, vecB, vecC, result } = analogy.intermediateVectors;
    const vecD = model.getUnitVector(answer);
    const { points, share } = flatten([vecB, vecA, vecC, result, vecD]);
    drawPicture($('picture'), {
        points: [first, a, c, 'computed point', answer].map((label, i) => ({ at: points[i], label: toDisplay(label), kind: ['start', 'start', 'end', 'computed', 'end'][i] })),
        arrows: [{ from: 0, to: 1, kind: 'first' }, { from: 2, to: 3, kind: 'copy' }, { from: 2, to: 4, kind: 'second' }],
        description: `Arrow from ${first} to ${a}, the same arrow starting at ${c}, and the arrow from ${c} to ${answer}`
    });
    legend(['c-first', '', `${first} → ${a}`], ['c-copy', 'dashed', `the same step, starting at ${c}`], ['c-second', '', `${c} → ${toDisplay(answer)}, the nearest word found`]);
    const parallel = model.cosineSimilarity(model.vectorSubtract(vecA, vecB), model.vectorSubtract(vecD, vecC));
    const notes = [p('The blue and dashed arrows are parallel in every view, but only because we copied one to make the other. The real question is whether the ', b('green'), ' arrow matches them.')];
    if (toKey(a) !== toKey(first)) {
        notes.push(p(`In all ${model.dimensions} dimensions, the blue and green arrows have a similarity of `, b(two(parallel)), ' (1 would be perfectly parallel; two unrelated steps score near 0).'));
    }
    notes.push(p(shareNote(share)));
    $('picture-notes').replaceChildren(...notes);
}

function drawRelation(category) {
    const { model } = state;
    if (!state.pairs) { $('picture-notes').replaceChildren(p('Loading the word pairs…')); return; }
    const seen = new Set();
    const pairs = state.pairs[category].filter((pair) => {
        const fresh = pair.every((w) => model.hasWord(w) && !seen.has(w));
        if (fresh) pair.forEach((w) => seen.add(w));
        return fresh;
    });
    const shown = pairs.slice(0, $('picture').clientWidth < 560 ? 6 : 10);
    const steps = shown.map(([x, y]) => model.normalize(model.vectorSubtract(model.getUnitVector(y), model.getUnitVector(x))));
    let sum = 0, count = 0;
    steps.forEach((s, i) => steps.slice(i + 1).forEach((t) => { sum += model.dotProduct(s, t); count++; }));
    const { points, share } = flatten(shown.flat().map((w) => model.getUnitVector(w)));
    drawPicture($('picture'), {
        points: shown.flat().map((label, i) => ({ at: points[i], label, kind: i % 2 ? 'end' : 'start' })),
        arrows: shown.map((_, i) => ({ from: 2 * i, to: 2 * i + 1, kind: 'pair' })),
        description: `Arrows for ${shown.map((pair) => pair.join(' to ')).join(', ')}`
    });
    legend(['c-first', 'round', 'first word of each pair'], ['c-second', 'round', 'second word'], ['c-pair', '', 'the step between them']);
    $('picture-notes').replaceChildren(
        p('If this relation were a single direction, all the arrows would be parallel. In all 300 dimensions, the average similarity between two of these arrows is ', b(two(sum / count)), ' (1 would be perfectly parallel, near 0 unrelated).'),
        p(shareNote(share)));
}

// Test ---------------------------------------------------------------------

const MEASURES = [
    ['withRule', 'f-rule', 'c-second', 'typed words left out (the usual rule)'],
    ['withoutRule', 'f-norule', 'c-copy', 'every word allowed'],
    ['noArithmetic', 'f-none', 'c-pair', 'no arithmetic: just the word nearest to the third word']
];

function resetGrade() {
    state.gradeRun++;
    $('grade-output').replaceChildren();
    $('grade-progress').textContent = '';
    $('grade').textContent = 'Run the test';
    $('grade').disabled = false;
}

async function grade() {
    if (!state.model || !state.pairs) { $('grade-progress').textContent = 'The vectors are still loading.'; return; }
    const { model, source } = state;
    const run = ++state.gradeRun;
    $('grade').disabled = true;
    const rows = [];
    const total = { count: 0, withRule: 0, withoutRule: 0, noArithmetic: 0 };
    for (const [category, name] of Object.entries(CATEGORIES)) {
        const answers = [];
        const questions = sampleQuestions(model, state.pairs[category], QUESTIONS_PER_CATEGORY, state.gradeSeed);
        for (const [i, question] of questions.entries()) {
            answers.push(answerQuestion(model, question));
            if (i % 3 === 2) {
                $('grade-progress').textContent = `${total.count + i + 1} questions answered…`;
                await new Promise((resolve) => setTimeout(resolve));
                if (run !== state.gradeRun) return;
            }
        }
        const score = Object.fromEntries(MEASURES.map(([key]) => [key, answers.filter((x) => x.correct[key]).length]));
        total.count += answers.length;
        for (const [key] of MEASURES) total[key] += score[key];
        rows.push({ name, answers, score });
        renderGrade(rows);
    }
    const share = (key) => `${Math.round(100 * total[key] / total.count)}%`;
    $('grade-output').prepend(el('div', { class: 'explanation' },
        p(`${SOURCES[source].name} got `, b(share('withRule')), ` of ${total.count} questions right with the typed words left out, and only `, b(share('withoutRule')),
            ' when every word was allowed. Skipping the arithmetic and taking the word nearest to the third word got ', b(share('noArithmetic')), '.'),
        p('So the vectors do hold real relations, and more in some categories than others. But the step from one word to its partner is not enough on its own: the rule does a lot of the work. Open a category to see each question. Scores move by several points when you draw new questions.')));
    $('grade-progress').textContent = 'Done.';
    $('grade').textContent = 'Draw new questions';
    $('grade').disabled = false;
    state.gradeSeed++;
}

function renderGrade(rows) {
    const output = $('grade-output');
    if (rows.length === 1) {
        output.replaceChildren(el('div', { class: 'legend' }, ...MEASURES.map(([, , color, text]) => el('span', {}, el('i', { class: `${color} round` }), text))));
    }
    const { name, answers, score } = rows.at(-1);
    output.append(el('details', { class: 'grade-row' },
        el('summary', {},
            el('span', { class: 'grade-name' }, name),
            el('span', { class: 'grade-bars' }, ...MEASURES.map(([key, fill, , text]) => {
                const share = Math.round(100 * score[key] / answers.length);
                return el('span', { class: 'grade-bar', title: `${text}: ${score[key]} of ${answers.length}` },
                    el('div', {}, el('i', { class: fill, style: `width:${share}%` })), `${share}%`);
            }))),
        el('ul', { class: 'questions' }, ...answers.map((x) => el('li', {},
            el('button', { type: 'button', title: 'Open this question in the solver', onclick: () => setQuestion([x.b, x.a, x.c], { scroll: true }) },
                `${x.correct.withRule ? '✓' : '✗'} ${x.b} : ${x.a} :: ${x.c} : `, el('b', {}, toDisplay(x.withRule)), x.correct.withRule ? '' : ` (expected ${x.answer})`))))));
}

// Nearest words --------------------------------------------------------------

function findNear() {
    if (!state.model) return;
    const word = $('near-word').value.trim();
    const message = $('near-message');
    message.replaceChildren();
    $('near-word').setAttribute('aria-invalid', false);
    const found = word && state.model.findSimilar(word, Number($('near-count').value));
    if (found) { renderBars($('near-results'), found); return; }
    $('near-results').replaceChildren();
    $('near-word').setAttribute('aria-invalid', true);
    if (!word) message.textContent = 'Type a word first.';
    else showMissing(message, [word], (_, right) => { $('near-word').value = right; findNear(); });
}

function lookUp(word) {
    $('near-word').value = toDisplay(word);
    findNear();
    $('near-title').scrollIntoView({ block: 'start' });
}

// Leanings -------------------------------------------------------------------

function drawBias() {
    const { model } = state;
    if (!model) return;
    const [left, right] = $('bias-pair').value.split(',');
    const range = model.leaningRange(right, left); // positive = toward `right`
    const row = (word) => ({ word, lean: model.leaning(word, right, left) });
    const known = (words) => words.filter((w) => model.hasWord(w)).map(row).sort((x, y) => x.lean - y.lean);
    const groups = [['Jobs', known(JOBS)], ['Words that are about gender, for comparison', known(GENDERED)], ['Your words', known(state.added)]];
    const limit = 1.05 * Math.max(...range.map(Math.abs), ...groups.flatMap(([, rows]) => rows.map((r) => Math.abs(r.lean))));
    const at = (x) => 50 + 50 * x / limit;
    const chart = $('bias-chart');
    chart.replaceChildren(el('div', { class: 'lean lean-head' }, el('span'), el('span', { class: 'ends' }, el('span', {}, `← closer to ${left}`), el('span', {}, `closer to ${right} →`)), el('span')));
    for (const [title, rows] of groups) {
        if (!rows.length) continue;
        chart.append(el('p', { class: 'lean-group' }, title));
        for (const { word, lean } of rows) {
            chart.append(el('div', { class: 'lean' },
                el('span', { class: 'word' }, toDisplay(word)),
                el('span', { class: 'track' },
                    el('span', { class: 'band', style: `left:${at(range[0])}%;width:${at(range[1]) - at(range[0])}%` }),
                    el('span', { class: `bar ${lean < 0 ? 'to-left' : 'to-right'}`, style: `left:${Math.min(50, at(lean))}%;width:${Math.abs(at(lean) - 50)}%` }),
                    el('span', { class: 'zero' })),
                el('span', { class: 'value' }, signed(lean))));
        }
    }
    $('bias-band').textContent = `Each number is similarity to “${right}” minus similarity to “${left}”. The gray band holds the middle 90% of all ${wordCount()} words (${signed(range[0])} to ${signed(range[1])}), so a bar inside it is nothing unusual.`;

    $('bias-analogies').tBodies[0].replaceChildren(...HEADLINES.filter((q) => q.every((w) => model.hasWord(w))).map(([first, a, c]) => {
        const { everything, predictions } = model.solveAnalogy(a, first, c, 3);
        const say = (x) => [el('b', {}, toDisplay(x.word)), ` ${two(x.similarity)}`];
        return el('tr', {},
            el('td', {}, `${first} is to ${a} as ${c} is to…`),
            el('td', {}, ...say(everything[0])),
            el('td', {}, ...predictions.flatMap((x, i) => [i ? ', ' : '', ...say(x)])));
    }));
}

function addBiasWord() {
    if (!state.model) return;
    const input = $('bias-word');
    const word = input.value.trim();
    const message = $('bias-message');
    message.replaceChildren();
    if (!word) message.textContent = 'Type a word to add.';
    else if (!state.model.hasWord(word)) showMissing(message, [word], (_, right) => { input.value = right; addBiasWord(); });
    else {
        const key = toKey(word);
        if ([...JOBS, ...GENDERED, ...state.added].includes(key)) message.textContent = `“${word}” is already in the chart.`;
        else { state.added.push(key); drawBias(); }
        input.value = '';
    }
}

// Set up ---------------------------------------------------------------------

function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
    $('theme-icon').textContent = theme === 'dark' ? '\u{1F319}' : '\u2600\uFE0F';
}
setTheme(document.documentElement.dataset.theme);
$('theme-toggle').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));

const chips = (target, items, label, use) => target.append(...items.map((item) => el('button', { type: 'button', class: 'chip', onclick: () => use(item) }, label(item))));
chips($('examples-work'), WORKS, ([x, y, z]) => `${x} : ${y} :: ${z}`, setQuestion);
chips($('examples-fail'), FAILS, ([x, y, z]) => `${x} : ${y} :: ${z}`, setQuestion);
chips($('near-examples'), NEAR, (w) => w, (w) => { $('near-word').value = w; findNear(); });

document.querySelectorAll('[data-source]').forEach((button) => button.addEventListener('click', () => chooseSource(button.dataset.source)));
$('analogy-form').addEventListener('submit', (event) => { event.preventDefault(); solve(); });
$('leave-out').addEventListener('change', renderSolution);
$('picture-content').addEventListener('change', drawView);
$('best-view').addEventListener('click', () => { state.view = 'best'; drawView(); });
$('random-view').addEventListener('click', () => { state.view = 'random'; state.seed++; drawView(); });
$('grade').addEventListener('click', grade);
$('near-form').addEventListener('submit', (event) => { event.preventDefault(); findNear(); });
$('near-count').addEventListener('change', findNear);
$('bias-pair').addEventListener('change', drawBias);
$('bias-form').addEventListener('submit', (event) => { event.preventDefault(); addBiasWord(); });

let width = window.innerWidth;
window.addEventListener('resize', () => { if (window.innerWidth !== width) { width = window.innerWidth; drawView(); } });

const aboutRow = (label, value) => el('tr', {}, el('th', {}, label), ...Object.values(SOURCES).map((s) => el('td', {}, value(s))));
$('about-rows').append(
    aboutRow('Released', (s) => String(s.year)),
    aboutRow('Learned from', (s) => `${s.textFrom}, ${s.textSize}`),
    aboutRow('Words in the original', (s) => s.full),
    aboutRow('Words here', () => 'about 30,000: the most common, plus the ones the analogy test and examples need'),
    aboutRow('Capitals', (s) => s.note),
    aboutRow('Source', (s) => el('a', { href: s.link }, `${s.name} project page`)));

chooseSource('glove');
loadPairs().then((pairs) => { state.pairs = pairs; drawView(); }).catch((error) => {
    console.error(error);
    $('grade-progress').textContent = 'The test questions could not be downloaded. Check your connection and reload the page.';
});
