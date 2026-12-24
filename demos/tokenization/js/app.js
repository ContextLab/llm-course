/** The page: tabs, the choice of tokenizers, and the "Compare" and "What costs more" views. */
import { ModelStatus } from '../../shared/js/model-loader.js';
import { TOKENIZERS, load, countCharacters, countWords, firstCharacters } from './tokenizers.js';
import { EXAMPLES, LANGUAGES, KINDS } from './examples.js';
import { $, el, say, chooser, chips, drawTokens, drawBars } from './ui.js';
import { initBpe } from './bpe-view.js';
import { initVocabulary } from './vocabulary-view.js';

const MOST_CHARACTERS = 20000;
const number = (n) => n.toLocaleString('en-US');

/* ---------- Theme and tabs ---------- */

function showTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('theme-icon').textContent = theme === 'dark' ? '🌙' : '☀️';
}
showTheme(localStorage.getItem('theme') || 'dark');
$('theme-toggle').addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', theme);
    showTheme(theme);
});

const tabs = [...document.querySelectorAll('[role="tab"]')];
const onOpen = {}; // panel id -> function

function openTab(name, { focus = false, address = true } = {}) {
    const chosen = tabs.find((tab) => tab.getAttribute('aria-controls') === name) || tabs[0];
    for (const tab of tabs) {
        const on = tab === chosen;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        $(tab.getAttribute('aria-controls')).hidden = !on;
    }
    const id = chosen.getAttribute('aria-controls');
    if (address && location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
    if (focus) chosen.focus();
    onOpen[id]?.();
}
tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => openTab(tab.getAttribute('aria-controls')));
    tab.addEventListener('keydown', (event) => {
        const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (move) openTab(tabs[(i + move + tabs.length) % tabs.length].getAttribute('aria-controls'), { focus: true });
    });
});
window.addEventListener('hashchange', () => openTab(location.hash.slice(1)));

/* ---------- Which tokenizers are on show ---------- */

const ready = new Map(); // key -> LoadedTokenizer
const chosen = new Set(TOKENIZERS.filter((t) => t.start).map((t) => t.key));
const cards = new Map(); // key -> parts of the card

function makeCard(info) {
    const status = el('div');
    const body = el('div', { hidden: true });
    const count = el('span', { className: 'big' });
    const ratio = el('span', { className: 'hint' });
    const tokens = el('div');
    const back = el('p', { className: 'back' });
    body.append(el('p', { className: 'count' }, count, ratio), tokens, back);
    const size = el('span');
    const root = el('article', { className: 'card' },
        el('h2', {}, info.name),
        el('p', { className: 'hint' }, `${info.method}, ${info.maker}, ${info.year}`, size),
        status, body);
    return { root, status: new ModelStatus(status, { onRetry: () => bring(info.key) }), body, size, count, ratio, tokens, back };
}

/** Download a tokenizer and show it as soon as it is there. */
async function bring(key) {
    const info = TOKENIZERS.find((t) => t.key === key);
    if (!cards.has(key)) cards.set(key, makeCard(info));
    const card = cards.get(key);
    if (!ready.has(key)) {
        card.status.render('loading', `Downloading the ${info.name} tokenizer (${info.megabytes} MB, only needed once)…`);
        refresh();
        try {
            const tokenizer = await load(key);
            ready.set(key, tokenizer);
            card.size.textContent = `, ${number(tokenizer.vocabulary.size)} entries`;
            card.status.element.replaceChildren();
        } catch (error) {
            card.status.fail(`The ${info.name} tokenizer`, error);
            console.warn(error);
        }
    }
    refresh();
}

function drawPickers() {
    for (const picker of document.querySelectorAll('[data-picker]')) {
        const focused = picker.contains(document.activeElement) ? document.activeElement.dataset.key : null;
        picker.replaceChildren(...TOKENIZERS.map((info) => {
            const on = chosen.has(info.key);
            const waiting = on && !ready.has(info.key);
            const button = el('button', { type: 'button', className: 'chip toggle', onclick: () => toggle(info.key) },
                `${on ? '✓' : '+'} ${info.name}`, el('small', {}, waiting ? ' loading…' : ready.has(info.key) ? ` ${info.year}` : ` ${info.year}, ${info.megabytes} MB`));
            button.dataset.key = info.key;
            button.setAttribute('aria-pressed', String(on));
            return button;
        }));
        if (focused) picker.querySelector(`[data-key="${focused}"]`).focus();
    }
}

function toggle(key) {
    if (chosen.has(key)) {
        if (chosen.size === 1) return; // always leave one to look at
        chosen.delete(key);
        refresh();
    } else {
        chosen.add(key);
        bring(key);
    }
}

const onShow = () => TOKENIZERS.filter((t) => chosen.has(t.key));
const readyOnShow = () => onShow().map((t) => ready.get(t.key)).filter(Boolean);

/* ---------- Compare ---------- */

let view = 'text';
const VIEW_HELP = {
    text: '␣ is a space and ↵ a line break. ## means “continues the word before” (BERT). ⟨F0 9F⟩ are bytes of a character that is split over several tokens. Select any token to look inside it.',
    raw: 'The exact entries in each vocabulary. Ġ (GPT-2, GPT-4o, Qwen3) and ▁ (T5) stand for a space, Ċ for a line break, ## (BERT) for “continues the word before”. GPT-style entries write each byte as one character, so text outside the English alphabet looks scrambled here.',
    ids: 'All that a language model receives: the position of each token in the vocabulary. The numbers only mean something for the model that uses the same tokenizer.'
};
const markView = chooser($('view'), 'view', setView);
function setView(value) {
    view = value;
    markView(view);
    $('view-help').textContent = VIEW_HELP[view];
    drawCompare();
}

function drawCompare() {
    const typed = $('text-input').value;
    const text = firstCharacters(typed, MOST_CHARACTERS);
    say($('text-message'), typed.length > text.length ? `Only the first ${number(MOST_CHARACTERS)} of ${number(typed.length)} characters are used, to keep the page quick.` : '');

    const special = $('special').checked;
    const lengths = [{ label: 'Characters', value: countCharacters(text), quiet: true }];
    const shown = onShow().map((info) => cards.get(info.key)).filter(Boolean);
    $('cards').replaceChildren(...shown.map((card) => card.root));
    for (const { key, name } of onShow()) {
        const tokenizer = ready.get(key);
        const card = cards.get(key);
        if (!card) continue;
        card.body.hidden = !tokenizer;
        if (!tokenizer) continue;
        const pieces = tokenizer.encode(text, { special });
        lengths.push({ label: name, value: pieces.length });
        card.count.textContent = `${number(pieces.length)} token${pieces.length === 1 ? '' : 's'}`;
        card.ratio.textContent = text && pieces.length ? ` ${(countCharacters(text) / pieces.length).toFixed(1)} characters per token` : '';
        if (pieces.length) drawTokens(card.tokens, pieces, tokenizer, { view });
        else card.tokens.replaceChildren(el('p', { className: 'hint' }, text ? 'No tokens: this tokenizer ignores blank space.' : 'Type something above.'));
        drawBack(card.back, text, tokenizer, pieces);
    }
    lengths.push({ label: 'Words', value: countWords(text), quiet: true });
    drawBars($('lengths'), lengths);
}

/** Turn the tokens back into text, to show whether anything was lost on the way. */
function drawBack(node, text, tokenizer, pieces) {
    const added = pieces.some((p) => p.kind === 'special');
    if (!text || (added && $('special').checked)) return node.replaceChildren();
    const result = tokenizer.decode(pieces);
    if (result === text) return node.replaceChildren('Turned back into text: an exact copy. Nothing was lost.');
    const unknown = pieces.filter((p) => p.kind === 'unknown').length;
    return node.replaceChildren(
        `Turned back into text: not the same.${unknown ? ` ${unknown} unknown token${unknown === 1 ? '' : 's'}.` : ''} `,
        el('q', {}, result.length > 300 ? `${result.slice(0, 300)}…` : result));
}

const input = $('text-input');
let example = null;
function useExample(item) {
    example = item;
    input.value = item.text;
    say($('notice'), item.notice);
    setView(item.view || (view === 'ids' ? 'text' : view));
    markExample();
}
const markExample = () => [...$('examples').children].forEach((chip, i) => chip.setAttribute('aria-pressed', String(EXAMPLES[i] === example)));

let waiting;
input.addEventListener('input', () => {
    if (!input.value || (example && !example.stay)) say($('notice'), '');
    example = null;
    markExample();
    clearTimeout(waiting);
    waiting = setTimeout(drawCompare, input.value.length > 2000 ? 250 : 0);
});
$('special').addEventListener('change', drawCompare);
$('clear-btn').addEventListener('click', () => {
    input.value = '';
    example = null;
    markExample();
    say($('notice'), '');
    drawCompare();
    input.focus();
});

/* ---------- What costs more ---------- */

function look(item) {
    openTab('compare');
    useExample({ text: item.text, view: 'text', notice: item.notice || '' });
    $('tab-compare').scrollIntoView({ block: 'start' });
}

function costTable(table, rows, heading, cell) {
    const tokenizers = readyOnShow();
    if (!tokenizers.length) {
        table.replaceChildren(el('caption', {}, 'Waiting for the first tokenizer to download…'));
        return;
    }
    const counts = tokenizers.map((t) => rows.map((row) => {
        const pieces = t.encode(row.text);
        return { count: pieces.length, unknown: pieces.some((p) => p.kind === 'unknown'), characters: countCharacters(row.text) };
    }));
    table.replaceChildren(
        el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, heading), ...tokenizers.map((t) => el('th', { scope: 'col' }, t.info.name)))),
        el('tbody', {}, ...rows.map((row, r) => el('tr', {},
            el('th', { scope: 'row' }, el('button', { type: 'button', className: 'link', onclick: () => look(row) }, row.label)),
            ...tokenizers.map((_, t) => cell(counts[t][r], counts[t][0]))))));
}

/** Darker means more expensive; unknown text is marked instead, because its count is meaningless. */
function costCell(strength, unknown, ...content) {
    const cell = el('td', { className: unknown ? 'lost' : '' }, ...content);
    if (!unknown) cell.style.setProperty('--cost', `${Math.round(Math.min(1, Math.max(0, strength)) * 60)}%`);
    if (unknown) cell.append(el('span', { className: 'lost-mark', title: 'Part of this text is unknown to the tokenizer' }, ' ⚠'));
    return cell;
}

function drawCost() {
    costTable($('languages'), LANGUAGES, 'Language', ({ count, unknown }, english) => {
        const times = count / english.count;
        return costCell((times - 1) / 6, unknown, number(count), unknown ? '' : el('small', {}, ` (${times.toFixed(1)}×)`));
    });
    costTable($('kinds'), KINDS, 'Kind of text', ({ count, unknown, characters }) => {
        const each = characters / count;
        return costCell((5 - each) / 5, unknown, unknown ? '–' : each.toFixed(1));
    });
}

/* ---------- Start ---------- */

function refresh() {
    drawPickers();
    if (!$('compare').hidden) drawCompare();
    if (!$('cost').hidden) drawCost();
}
onOpen.compare = refresh;
onOpen.cost = refresh;

chips($('examples'), EXAMPLES, useExample);
const bpe = initBpe();
const vocabulary = initVocabulary();
onOpen.bpe = bpe.open;
onOpen.vocabulary = vocabulary.open;

const runs = {
    cost: () => openTab('cost'),
    train: () => { openTab('bpe'); bpe.demonstrate(); },
    magikarp: () => { openTab('vocabulary'); vocabulary.show('gpt2', 'SolidGoldMagikarp'); }
};
for (const item of EXAMPLES) runs[item.key] = () => { openTab('compare'); useExample(item); };
document.querySelectorAll('[data-run]').forEach((button) => button.addEventListener('click', () => {
    runs[button.dataset.run]();
    document.querySelector('.tabs').scrollIntoView({ block: 'start' });
}));

useExample(EXAMPLES[0]);
const linked = new URLSearchParams(location.search).get('text');
if (linked) { input.value = linked; example = null; say($('notice'), ''); markExample(); }
// Without an address to keep: a browser that finds #compare there while loading scrolls past the introduction.
openTab(location.hash.slice(1), { address: false });
for (const key of [...chosen]) bring(key);
