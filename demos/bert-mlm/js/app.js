import { ModelStatus } from '../../shared/js/model-loader.js';
import { MODELS } from './masked-lm.js';
import { openModel } from './remote.js';
import { parseWords } from './text.js';
import { HideView, JobsView, ModelsView, SeveralView, SidesView, StepsView, SwapView } from './views.js';

const $ = (id) => document.getElementById(id);

const app = { lm: null, loading: false };
const views = { hide: HideView, sides: SidesView, swap: SwapView, several: SeveralView, steps: StepsView, jobs: JobsView, models: ModelsView };
for (const name of Object.keys(views)) views[name] = new views[name](app);

/* ---- tabs ---- */

const tabs = [...document.querySelectorAll('[role="tab"]')];
let open = 'hide';

function openTab(name, { focus = false, remember = true } = {}) {
    open = name;
    for (const tab of tabs) {
        const active = tab.getAttribute('aria-controls') === name;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        $(tab.getAttribute('aria-controls')).hidden = !active;
        if (active && focus) tab.focus();
        if (active) $('tabs').scrollTo({ left: tab.offsetLeft - 20 });
    }
    if (remember) history.replaceState(null, '', `#${name}`);
    views[name].refresh();
}

for (const [i, tab] of tabs.entries()) {
    tab.addEventListener('click', () => openTab(tab.getAttribute('aria-controls')));
    tab.addEventListener('keydown', (event) => {
        const move = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
        if (move === undefined) return;
        event.preventDefault();
        openTab(tabs.at(move % tabs.length).getAttribute('aria-controls'), { focus: true });
    });
}
const fromAddress = () => location.hash.slice(1);
window.addEventListener('hashchange', () => { if (fromAddress() in views && fromAddress() !== open) openTab(fromAddress()); });

/* ---- model ---- */

const status = new ModelStatus($('model-status'), { onRetry: () => load() });
const chosen = () => MODELS[document.querySelector('input[name="model"]:checked').value];

function drawModelControls() {
    const spec = chosen(), button = $('load');
    const running = app.lm?.spec === spec;
    button.hidden = running && !app.loading;
    button.disabled = app.loading;
    button.textContent = app.loading ? 'Loading…' : `${app.lm ? 'Switch to' : 'Download'} ${spec.name} (${spec.megabytes} MB)`;
    for (const radio of document.querySelectorAll('input[name="model"]')) radio.disabled = app.loading;
}

/** Explanations name the model that is running, or the chosen one before a download. */
function nameModel() {
    const spec = app.lm?.spec ?? chosen();
    for (const e of document.querySelectorAll('.model-name')) e.textContent = spec.name;
    for (const e of document.querySelectorAll('[data-for]')) e.hidden = e.dataset.for !== spec.key;
}

/** The browser reports lack of memory in many ways, some of them only a number. */
function explain(error, spec) {
    return /memory|alloc|aborted|^\d+$/i.test(error.message)
        ? new Error(`there was not enough free memory. Close other tabs and try again${spec === MODELS.bert ? '' : ', or choose BERT, which is smaller'}.`)
        : error;
}

/** Ask one easy question, which also prepares the graphics card. Some cards return the same score for every word. */
async function start(spec, device) {
    const lm = await openModel(spec, { status, device, onStop: (error) => { if (app.lm === lm) stopped(lm, error); } });
    try {
        const { ids } = lm.encode(parseWords('The capital of Japan is [MASK].'));
        const [probabilities] = await lm.predict(ids, [ids.indexOf(lm.mask)]);
        if (lm.top(probabilities, 1)[0].word.toLowerCase() !== 'tokyo') throw new Error('The model returned numbers that make no sense on this device.');
        return lm;
    } catch (error) {
        lm.close();
        throw error;
    }
}

/** A running model failed, for instance because the graphics card was reset. Its files are saved, so starting again is quick. */
function stopped(lm, error) {
    console.error(error);
    lm.close();
    app.lm = null;
    refreshAll();
    const reason = explain(error, lm.spec);
    status.render('error', reason === error ? `${lm.spec.name} stopped working. Press “Download” to start it again. The saved copy is used, if your browser kept it.` : `${lm.spec.name} stopped: ${reason.message}`);
}

function refreshAll() {
    drawModelControls();
    nameModel();
    views[open].refresh();
}

async function load() {
    if (app.loading) return;
    const spec = chosen(), previous = app.lm;
    app.loading = true;
    app.lm = null;
    refreshAll();
    try {
        if (previous) {
            await previous.queue; // let the last prediction finish before freeing its model
            previous.close();
        }
        try {
            app.lm = await start(spec, spec.device);
        } catch (error) {
            if (spec.device === 'wasm' || !/make no sense|gpu|device|buffer|shader/i.test(error.message)) throw error;
            console.warn('The graphics card gave no usable answer; using the processor instead.', error);
            app.lm = await start(spec, 'wasm');
        }
        status.ready(spec.name, app.lm.device);
    } catch (error) {
        console.error(error);
        status.fail(spec.name, explain(error, spec));
    } finally {
        app.loading = false;
        refreshAll();
    }
}

$('load').addEventListener('click', load);
for (const radio of document.querySelectorAll('input[name="model"]')) radio.addEventListener('change', () => { drawModelControls(); nameModel(); });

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

drawModelControls();
nameModel();
openTab(fromAddress() in views ? fromAddress() : 'hide', { remember: false });
