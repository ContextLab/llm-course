import { getTransformers, loadModel, loadTokenizer, ModelStatus } from '../../shared/js/model-loader.js';
import { analyze, isPunctuation, ruleEntities, MAX_CHARACTERS } from './text.js';
import { UNIVERSAL, PENN, RELATIONS, pennToUniversal } from './tagsets.js';
import { NeuralParser, loadParserModels, PARSER_TOKENIZER } from './neural-parser.js';
import { NER_MODEL, neuralEntities } from './neural-ner.js';
import { drawSentence } from './diagrams.js';

const $ = (id) => document.getElementById(id);
const input = $('text-input');
const ENTITY_TYPES = { PER: 'person', LOC: 'place', ORG: 'organization', MISC: 'other name' };

const state = {
    sentences: [],      // from analyze(); each word gains .neural once the network has run
    tagset: 'universal',
    diagram: 'arcs',
    view: 'tags',
    selected: null,     // {s, w}
    sentence: 0,        // shown under "Sentence structure"
    showAllTags: false,
    parser: null,
    ner: null,
    entities: null      // neural entity spans, or null
};
let run = 0; // increases with every change of text, so that late results are dropped

/** Build an element: h('p', {class: 'x'}, 'text', child). Text is never parsed as HTML. */
function h(tag, attributes = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) {
        if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
        else if (value !== false && value !== null) node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.filter((c) => c !== null));
    return node;
}
const percent = (p) => (p >= 0.995 ? '>99%' : p < 0.01 ? '<1%' : `${Math.round(100 * p)}%`);

/* ---------- tags of one word in the chosen tagset ---------- */

const neuralUniversal = (word) => pennToUniversal(word.neural.tags[0].tag, word.text, word.neural.relation);
function tagsOf(word) {
    const universal = state.tagset === 'universal';
    return {
        rules: word.rule ? (universal ? word.rule.universal : word.rule.penn) : null,
        neural: word.neural ? (universal ? neuralUniversal(word) : word.neural.tags[0].tag) : null
    };
}
const describe = (tag) => (state.tagset === 'universal' ? UNIVERSAL[tag] && `${UNIVERSAL[tag].name}: ${UNIVERSAL[tag].about}` : PENN[tag]) || 'no tag';
/** Universal tag that decides a chip's color. */
const family = (word, who) => (who === 'rules' ? word.rule?.universal : word.neural && neuralUniversal(word)) || 'X';
const disagree = (word) => {
    const { rules, neural } = tagsOf(word);
    return neural !== null && !isPunctuation(word.text) && rules !== neural;
};

/* ---------- analysis ---------- */

async function update() {
    if (!window.nlp) return; // the message about the missing rule library stays up
    const mine = ++run;
    const full = input.value;
    const text = full.slice(0, MAX_CHARACTERS);
    const sentences = text.trim() ? analyze(text, window.nlp) : [];
    const note = [];
    if (full.length > MAX_CHARACTERS) note.push(`Only the first ${MAX_CHARACTERS.toLocaleString('en-US')} characters are tagged.`);
    const letters = text.match(/\p{L}/gu) || [];
    if (letters.length && letters.filter((c) => /\p{Script=Latin}/u.test(c)).length < letters.length / 2) {
        note.push('Both taggers only know English, so expect nonsense here.');
    }
    $('input-note').textContent = note.join(' ');

    const show = () => {
        if (state.sentences !== sentences) {
            Object.assign(state, { sentences, selected: null, sentence: 0, entities: null });
        }
        render();
    };
    // With the network loaded, wait briefly for its answer rather than flashing half a result.
    const early = state.parser ? setTimeout(() => { if (mine === run) show(); }, 200) : null;
    try {
        if (state.parser) await runParser(sentences, mine);
        if (mine !== run) return;
        show();
        if (state.ner) await updateEntities(mine);
    } catch (error) {
        if (mine !== run) return;
        console.error(error);
        show();
        $('input-note').textContent = `The neural network could not process this text: ${error?.message || error}`;
    } finally {
        clearTimeout(early);
    }
}

async function runParser(sentences, mine) {
    for (const { words } of sentences) {
        const parsed = await state.parser.parse(words.map((w) => w.text));
        words.forEach((word, i) => { word.neural = parsed[i]; });
        await new Promise((resolve) => setTimeout(resolve)); // let the page respond between sentences
        if (mine !== run) return;
    }
}

async function updateEntities(mine) {
    const spans = [];
    for (const { words } of state.sentences) {
        spans.push(...await neuralEntities(state.ner, words));
        await new Promise((resolve) => setTimeout(resolve));
        if (mine !== run) return;
    }
    state.entities = spans;
    renderEntities();
}

let timer;
input.addEventListener('input', () => {
    $('passage-select').value = '';
    clearTimeout(timer);
    timer = setTimeout(update, 200);
});

function setText(text, view) {
    clearTimeout(timer);
    input.value = text;
    if (view) selectView(view);
    return update();
}

/* ---------- models ---------- */

// Once the program that runs networks fails to download, the browser refuses to fetch it again until the page is reloaded.
let needsReload = false;
const parserStatus = new ModelStatus($('parser-status'), {
    onRetry: () => {
        if (!needsReload) return loadParser();
        const url = new URL(location);
        url.searchParams.set('text', input.value.slice(0, MAX_CHARACTERS));
        url.searchParams.set('view', state.view);
        location.replace(url);
    }
});
let parserLoading = false;
async function loadParser() {
    if (parserLoading || state.parser) return;
    parserLoading = true;
    const label = 'The neural tagger';
    setLoadButtons();
    try {
        parserStatus.start(label);
        for (let attempt = 1; ; attempt++) {
            try {
                const lib = await getTransformers();
                const files = new Map();
                const progress_callback = ({ status, file, loaded, total }) => {
                    if (status !== 'progress') return;
                    files.set(file, { loaded, total });
                    const sum = (key) => [...files.values()].reduce((a, f) => a + (f[key] || 0), 0);
                    parserStatus.progress(label, { loaded: sum('loaded'), total: sum('total') });
                };
                const [tokenizer, models] = await Promise.all([loadTokenizer(PARSER_TOKENIZER), loadParserModels(lib, { progress_callback })]);
                state.parser = new NeuralParser(lib, tokenizer, models);
                break;
            } catch (error) {
                if (/no available backend/i.test(String(error?.message))) needsReload = true;
                if (needsReload || attempt === 3 || !/network error|failed to fetch|load failed|dynamically imported/i.test(String(error?.message || error))) throw error;
                parserStatus.retrying(label);
                await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
            }
        }
        parserStatus.ready(label, 'wasm');
    } catch (error) {
        console.error(error);
        if (needsReload) error = new Error('a file did not arrive. “Try again” reloads the page and keeps your text.');
        else if (/could not locate file/i.test(String(error?.message))) error = new Error('its files are no longer at huggingface.co. The rules still work without it.');
        parserStatus.fail(label, error);
    }
    parserLoading = false;
    setLoadButtons();
    if (state.parser) await update();
}

function setLoadButtons() {
    const failed = $('parser-status').dataset.state === 'error';
    $('load-neural').hidden = Boolean(state.parser) || failed; // after a failure the status line offers "Try again"
    $('load-neural').disabled = parserLoading;
    renderStructure();
}

const nerStatus = new ModelStatus($('ner-status'), { onRetry: () => loadNer() });
async function loadNer() {
    if ($('load-ner').disabled) return;
    $('load-ner').disabled = true;
    try {
        state.ner = await loadModel('AutoModelForTokenClassification', NER_MODEL, { label: 'The name finder', status: nerStatus, dtype: 'q8', device: 'wasm' });
        $('load-ner').hidden = true;
        await updateEntities(run);
    } catch (error) {
        console.error(error);
        if (state.ner) nerStatus.fail('The name finder', error);
        $('load-ner').hidden = true;
        $('load-ner').disabled = false;
    }
}

/* ---------- word tags ---------- */

function render() {
    renderTags();
    renderStructure();
    renderEntities();
}

const EMPTY = 'Type a sentence above, or pick one of the examples.';

function chip(word, who) {
    const tag = tagsOf(word)[who];
    return h('span', { class: `chip${tag ? '' : ' none'}`, 'data-family': family(word, who) },
        h('span', { class: 'who' }, who === 'rules' ? 'R' : 'N'), tag || '–');
}

function renderTags() {
    const words = state.sentences.flatMap((s) => s.words);
    const scored = words.filter((w) => !isPunctuation(w.text));
    const differ = scored.filter(disagree).length;
    const summary = $('tag-summary');
    if (!words.length) summary.textContent = EMPTY;
    else if (!words.some((w) => w.neural)) summary.textContent = 'R is the tag from the rules. Click a word for details. Add the neural tagger above to compare.';
    else {
        summary.textContent = `R is the tag from the rules, N the tag from the neural network. They ${differ ? `disagree on ${differ} of ${scored.length} words, outlined below` : `agree on ${scored.length === 1 ? 'the word' : `all ${scored.length} words`}`}. Click a word for details.`;
    }

    const neural = words.some((w) => w.neural);
    $('tags').replaceChildren(...state.sentences.map(({ words: list }, s) => h('div', { class: 'sentence' }, ...list.map((word, w) => {
        const tags = tagsOf(word);
        const selected = state.selected?.s === s && state.selected?.w === w;
        return h('button', {
            type: 'button', class: `token${disagree(word) ? ' differ' : ''}`, 'aria-pressed': String(selected),
            'aria-label': `${word.text}. Rules: ${tags.rules || 'no tag'}.${tags.neural ? ` Neural: ${tags.neural}.` : ''}`,
            onclick: () => { state.selected = selected ? null : { s, w }; renderTags(); $('tags').children[s]?.children[w]?.focus({ preventScroll: true }); }
        }, h('span', { class: 'word' }, word.text), chip(word, 'rules'), neural ? chip(word, 'neural') : null);
    }))));
    renderDetails();
    renderLegend(words);
}

function renderDetails() {
    const box = $('word-details');
    const word = state.selected && state.sentences[state.selected.s]?.words[state.selected.w];
    box.hidden = !word;
    if (!word) return box.replaceChildren();
    const { rules, neural } = tagsOf(word);
    const parts = [h('h3', {}, `“${word.text}”`)];
    const rulesText = rules
        ? [h('strong', {}, `Rules say ${rules}`), ` (${describe(rules)}). The library’s own labels: ${word.rule.tags.join(', ') || 'none'}.`]
        : [h('strong', {}, 'Rules give no tag. '), isPunctuation(word.text) ? 'The library does not tag punctuation or symbols.' : 'The library has no label of this kind for the word.'];
    parts.push(h('p', {}, ...rulesText));
    if (neural) {
        parts.push(h('p', {}, h('strong', {}, `The network says ${neural}`), ` (${describe(neural)}). It gives every tag a probability:`));
        const totals = new Map();
        for (const { tag, p } of word.neural.tags) {
            const key = state.tagset === 'universal' ? pennToUniversal(tag, word.text, word.neural.relation) : tag;
            totals.set(key, (totals.get(key) || 0) + p);
        }
        const top = [...totals].sort((a, b) => b[1] - a[1]).filter(([, p], i) => i < 3 || (i < 6 && p > 0.01));
        parts.push(h('div', { class: 'bars' }, ...top.map(([tag, p]) => {
            const bar = h('span', { class: 'bar' }, h('span'));
            bar.firstChild.style.width = `${100 * p}%`;
            return h('div', { class: 'bar-row' }, h('span', { class: 'bar-tag', title: describe(tag) }, tag), bar, h('span', { class: 'bar-value' }, percent(p)));
        })));
    } else if (!state.parser) {
        parts.push(h('p', {}, 'Add the neural tagger to see what a network says, and how sure it is.'));
    }
    box.replaceChildren(...parts);
}

function renderLegend(words) {
    const count = (who) => {
        const totals = {};
        for (const word of words) { const tag = tagsOf(word)[who]; if (tag) totals[tag] = (totals[tag] || 0) + 1; }
        return totals;
    };
    const rules = count('rules'), neural = count('neural');
    const hasNeural = words.some((w) => w.neural);
    const universal = state.tagset === 'universal';
    const all = Object.keys(universal ? UNIVERSAL : PENN);
    const used = [...new Set([...Object.keys(rules), ...Object.keys(neural)])];
    const total = (tag) => (rules[tag] || 0) + (neural[tag] || 0);
    const shown = (state.showAllTags ? [...new Set([...used, ...all])] : used).sort((a, b) => total(b) - total(a));
    const rows = shown.map((tag) => h('tr', {},
        h('th', { scope: 'row' }, h('span', { class: 'chip', 'data-family': universal ? tag : pennToUniversal(tag, '', '') }, tag)),
        h('td', {}, universal ? h('strong', {}, UNIVERSAL[tag].name) : '', universal ? `: ${UNIVERSAL[tag].about}` : PENN[tag] || 'a label only the rule library uses',
            universal ? h('span', { class: 'examples' }, ` (${UNIVERSAL[tag].examples})`) : ''),
        h('td', { class: 'number' }, String(rules[tag] || 0)),
        hasNeural ? h('td', { class: 'number' }, String(neural[tag] || 0)) : null));
    $('legend').replaceChildren(
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Tag'), h('th', { scope: 'col' }, 'Meaning'), h('th', { scope: 'col', class: 'number' }, 'Rules'),
            hasNeural ? h('th', { scope: 'col', class: 'number' }, 'Neural') : null)),
        h('tbody', {}, ...rows),
        h('tfoot', {}, h('tr', {}, h('td', { colspan: '4' }, h('button', {
            type: 'button', class: 'btn btn-secondary btn-small', onclick: () => { state.showAllTags = !state.showAllTags; renderLegend(words); $('legend').querySelector('tfoot button').focus(); }
        }, state.showAllTags ? 'Show only the tags in this text' : universal ? 'Show all 17 tags' : 'Show all Penn tags')))));
}

/* ---------- sentence structure ---------- */

function renderStructure(focusSelector) {
    const box = $('structure');
    $('diagram-choice').hidden = !state.parser;
    if (!state.parser) {
        box.replaceChildren(h('p', {}, 'The rule library only tags words; it cannot work out how they connect. That takes the neural tagger.'),
            h('button', { type: 'button', class: 'btn btn-primary', disabled: parserLoading, onclick: loadParser }, parserLoading ? 'Loading… progress is shown above' : 'Load it (30 MB)'));
        return;
    }
    const sentence = state.sentences[state.sentence];
    if (!sentence) { box.replaceChildren(h('p', {}, EMPTY)); return; }
    if (!sentence.words.every((w) => w.neural)) { box.replaceChildren(h('p', {}, 'Parsing…')); return; }

    const words = sentence.words.map((w) => ({ text: w.text, tag: tagsOf(w).neural, family: family(w, 'neural'), head: w.neural.head, relation: w.neural.relation }));
    const nodes = [];
    if (state.sentences.length > 1) {
        const go = (step) => () => { state.sentence += step; renderStructure(step < 0 ? '.previous' : '.next'); };
        nodes.push(h('div', { class: 'pager' },
            h('button', { type: 'button', class: 'btn btn-secondary btn-small previous', disabled: state.sentence === 0, onclick: go(-1) }, 'Previous'),
            h('span', {}, `Sentence ${state.sentence + 1} of ${state.sentences.length}`),
            h('button', { type: 'button', class: 'btn btn-secondary btn-small next', disabled: state.sentence === state.sentences.length - 1, onclick: go(1) }, 'Next')));
    }
    const explain = h('p', { class: 'explain', role: 'status' }, 'Click a word or an arrow to read the link in words.');
    const table = h('table', { class: 'links' },
        h('thead', {}, h('tr', {}, ...['Word', 'Relation', 'Head', 'Meaning', 'Sure'].map((t) => h('th', { scope: 'col', class: t === 'Sure' ? 'number' : null }, t)))),
        h('tbody', {}, ...words.map((w, i) => h('tr', { 'data-word': i, onclick: () => select(i) },
            h('th', { scope: 'row' }, h('button', { type: 'button', class: 'plain' }, w.text)), h('td', {}, h('code', {}, w.relation)),
            h('td', {}, w.head < 0 ? '–' : words[w.head].text), h('td', {}, RELATIONS[w.relation]), h('td', { class: 'number' }, percent(sentence.words[i].neural.headP))))));
    const select = (i) => {
        const w = words[i];
        for (const node of box.querySelectorAll('[data-word]')) node.classList.toggle('selected', Number(node.dataset.word) === i);
        explain.replaceChildren(...(w.head < 0
            ? [h('strong', {}, w.text), ' is the root: everything else in the sentence hangs from it.']
            : [h('strong', {}, w.text), ' depends on ', h('strong', {}, words[w.head].text), '. Relation: ', h('code', {}, w.relation), `, ${RELATIONS[w.relation]}.`]));
    };
    const svg = drawSentence(words, state.diagram, select);
    nodes.push(h('div', { class: 'diagram-scroll', tabindex: '0', role: 'group', 'aria-label': 'Sentence diagram' }, svg), explain,
        h('details', { class: 'more', open: words.length <= 15 }, h('summary', {}, 'All links in this sentence'),
            h('p', {}, '“Sure” is the probability the network gives to that head. On hand-labeled web text, the head is wrong for about 3 subjects in 100, 6 adjectives and 8 objects.'),
            h('div', { class: 'table-scroll' }, table)));
    box.replaceChildren(...nodes);
    if (typeof focusSelector === 'string') (box.querySelector(`${focusSelector}:not(:disabled)`) || box.querySelector('.pager button:not(:disabled)'))?.focus();
}

/* ---------- named entities ---------- */

function marked(text, spans) {
    const nodes = [];
    let at = 0;
    for (const { start, end, type, p } of spans) {
        nodes.push(text.slice(at, start), h('mark', { 'data-type': type, title: p ? `${ENTITY_TYPES[type]}, probability ${percent(p)}` : ENTITY_TYPES[type] },
            text.slice(start, end), h('span', { class: 'type' }, ENTITY_TYPES[type])));
        at = end;
    }
    nodes.push(text.slice(at));
    return h('p', { class: 'entity-text' }, ...nodes);
}

function renderEntities() {
    const text = input.value.slice(0, MAX_CHARACTERS);
    if (!state.sentences.length) { $('entities').replaceChildren(h('p', {}, EMPTY)); return; }
    const spans = ruleEntities(text, window.nlp);
    const tally = (list) => (list.length ? `${list.length} ${list.length === 1 ? 'name' : 'names'}` : 'no names found');
    const blocks = [h('h3', {}, 'Rules ', h('small', {}, tally(spans))), marked(text, spans)];
    if (state.entities) blocks.push(h('h3', {}, 'Neural ', h('small', {}, tally(state.entities))), marked(text, state.entities));
    else if (state.ner) blocks.push(h('h3', {}, 'Neural'), h('p', {}, 'Looking for names…'));
    $('entities').replaceChildren(...blocks);
}

/* ---------- controls ---------- */

const VIEWS = ['tags', 'structure', 'entities'];
function selectView(view) {
    state.view = view;
    for (const name of VIEWS) {
        const tab = $(`tab-${name}`);
        tab.setAttribute('aria-selected', String(name === view));
        tab.tabIndex = name === view ? 0 : -1;
        $(`view-${name}`).hidden = name !== view;
    }
}
VIEWS.forEach((name, i) => {
    $(`tab-${name}`).addEventListener('click', () => selectView(name));
    $(`tab-${name}`).addEventListener('keydown', (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        const next = VIEWS[(i + step + VIEWS.length) % VIEWS.length];
        selectView(next);
        $(`tab-${next}`).focus();
    });
});
for (const button of document.querySelectorAll('.example')) {
    button.addEventListener('click', async () => {
        $('passage-select').value = '';
        await setText(button.dataset.text, button.dataset.view || 'tags');
        // On narrow screens the guide sits above the results, so bring them into view.
        if ($('tabs').getBoundingClientRect().top > innerHeight - 200) $('tabs').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
}
for (const radio of document.querySelectorAll('[name=tagset]')) radio.addEventListener('change', () => { state.tagset = radio.value; render(); });
for (const radio of document.querySelectorAll('[name=diagram]')) radio.addEventListener('change', () => { state.diagram = radio.value; renderStructure(); });
$('load-neural').addEventListener('click', loadParser);
$('load-ner').addEventListener('click', loadNer);
$('clear').addEventListener('click', () => { $('passage-select').value = ''; setText(''); input.focus(); });

let passages = [];
const choosePassage = (i) => { if (passages[i]) setText(passages[i].text); };
$('passage-select').addEventListener('change', (event) => { if (event.target.value !== '') choosePassage(Number(event.target.value)); });
$('random-passage').addEventListener('click', () => {
    const i = Math.floor(Math.random() * passages.length);
    $('passage-select').value = i;
    choosePassage(i);
});
async function loadPassages() {
    try {
        const response = await fetch('data/wikipedia-passages.json');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        passages = await response.json();
        $('passage-select').append(...passages.map((p, i) => h('option', { value: i }, p.title)));
    } catch (error) {
        console.error(error);
        $('passage-select').options[0].textContent = 'Passages could not be loaded';
        $('passage-select').disabled = $('random-passage').disabled = true;
    }
}

const root = document.documentElement;
function setTheme(theme) {
    root.setAttribute('data-theme', theme);
    $('theme-icon').textContent = theme === 'dark' ? '\u{1F319}' : '\u2600\uFE0F';
}
setTheme(localStorage.getItem('theme') || 'dark');
$('theme-toggle').addEventListener('click', () => {
    const theme = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', theme);
    setTheme(theme);
});

// Links such as ?text=I saw her duck&view=structure open the page on that sentence.
const query = new URLSearchParams(location.search);
if (query.has('text')) input.value = query.get('text');
if (VIEWS.includes(query.get('view'))) selectView(query.get('view'));

loadPassages();
if (window.nlp) update();
else {
    $('input-note').textContent = 'The rule library could not be downloaded. Check your connection and reload the page.';
    $('load-neural').disabled = $('load-ner').disabled = true;
    for (const button of $('structure').querySelectorAll('button')) button.disabled = true;
}
