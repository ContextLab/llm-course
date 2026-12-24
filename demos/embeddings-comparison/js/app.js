import { detectDevice } from '../../shared/js/model-loader.js';
import { ChooseView } from './choose.js';
import { CloserView } from './closer.js';
import { Live, size } from './live.js';
import { PeopleView } from './people.js';
import { Store, WordStore } from './store.js';
import { $, h } from './ui.js';
import { WordView } from './word.js';

const NAMES = { glove: 'GloVe', minilm: 'MiniLM', bert: 'BERT' };
let device = 'wasm', store, live;
const views = {};

/* ---- stored results ---- */

async function get(file) {
    for (let attempt = 1; ; attempt++) {
        try {
            const response = await fetch(new URL(`../data/${file}`, import.meta.url));
            if (!response.ok) throw new Error(`the server answered ${response.status}`);
            return file.endsWith('.json') ? await response.json() : new Int8Array(await response.arrayBuffer());
        } catch (error) {
            if (attempt === 3) throw error;
            await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
        }
    }
}

function trouble(error, retry) {
    console.error(error);
    $('problem').hidden = false;
    $('problem').replaceChildren(`The example data did not load (${error.message}). Check your internet connection. `, h('button', { type: 'button', className: 'btn btn-secondary btn-small', onclick: () => { $('problem').hidden = true; retry(); } }, 'Try again'));
}

/* ---- tabs ---- */

const tabs = [...document.querySelectorAll('[role="tab"]')], names = tabs.map((t) => t.getAttribute('aria-controls'));
let open = names[0];

const makers = {
    closer: () => new CloserView({ store, live, offer }),
    word: async () => new WordView({ words: new WordStore(await get('words.i8')), store, live, offer }),
    people: () => new PeopleView({ store }),
    choose: () => new ChooseView({ store, live })
};

/** A tab does its work when it is first opened. */
async function fill(name) {
    if (!store) return;
    try {
        views[name] ??= await makers[name]();
        views[name].refresh?.();
    } catch (error) {
        trouble(error, () => fill(name));
    }
}

function openTab(name, { focus = false, remember = true } = {}) {
    open = name;
    for (const [i, tab] of tabs.entries()) {
        const active = names[i] === name;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        $(names[i]).hidden = !active;
        if (active && focus) tab.focus();
        if (active) $('tabs').scrollTo({ left: tab.offsetLeft - 20 });
    }
    // The people tab uses only stored results, so the downloads would be a distraction there.
    $('downloads').hidden = name === 'people';
    if (name !== 'word') views.word?.stop();
    if (remember) history.replaceState(null, '', `${location.search}#${name}`);
    fill(name);
}

for (const [i, tab] of tabs.entries()) {
    tab.addEventListener('click', () => openTab(names[i]));
    tab.addEventListener('keydown', (event) => {
        const move = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
        if (move === undefined) return;
        event.preventDefault();
        openTab(names.at(move % tabs.length), { focus: true });
    });
}
window.addEventListener('hashchange', () => { const name = location.hash.slice(1); if (names.includes(name) && name !== open) openTab(name); });

/* ---- downloads ---- */

const label = (id) => (live.state[id] === 'loading' ? `Loading ${NAMES[id]}…` : `Load ${NAMES[id]} (${size(id, device)} MB)`);

/** Shown in place of a result that needs a download. */
function offer(id) {
    return [h('span', {}, 'New sentence. '), h('button', { type: 'button', className: 'btn btn-secondary btn-small', disabled: live.state[id] === 'loading', onclick: () => live.load(id) }, label(id))];
}

function changed() {
    for (const id of Object.keys(NAMES)) {
        const button = $(`load-${id}`);
        button.hidden = live.state[id] === 'ready';
        button.disabled = live.state[id] === 'loading';
        button.textContent = label(id);
    }
    if (open !== 'people') views[open]?.refresh?.();
}

/* ---- theme ---- */

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    $('theme-icon').textContent = theme === 'dark' ? '\u{1F319}' : '\u2600\uFE0F';
}
let theme = 'dark';
try { theme = localStorage.getItem('theme') || 'dark'; } catch { /* storage is blocked: keep the default */ }
applyTheme(theme);
$('theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem('theme', next); } catch { /* the choice lasts for this visit only */ }
});

/* ---- start ---- */

async function start() {
    try {
        const [counts, index, bytes, found] = await Promise.all([get('word-counts.json'), get('sentences.json'), get('sentences.i8'), detectDevice()]);
        device = found;
        const made = new Store({ counts, index, bytes });
        live = new Live({ store: made, element: (id) => $(`status-${id}`), onChange: changed });
        store = made;
    } catch (error) {
        return trouble(error, start);
    }
    for (const id of Object.keys(NAMES)) $(`load-${id}`).addEventListener('click', () => live.load(id));
    changed();
    fill(open);
}

openTab(names.includes(location.hash.slice(1)) ? location.hash.slice(1) : open, { remember: false });
start();
