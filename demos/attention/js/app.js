/** Page controller: tabs, the shared sentence, and model downloads on request. */
import { ModelStatus } from '../../shared/js/model-loader.js';
import { builtIn, gapResults } from './builtin.js';
import { showArithmetic } from './arithmetic-view.js';
import { showCaution } from './caution-view.js';
import { chosen, forgetAskers, showCompare, showHeads } from './heads-view.js';
import { chosen as jobChoice, showJobs } from './jobs-view.js';
import { SENTENCES } from './sentences.js';
import { MAX_TOKENS, MODELS } from './specs.js';
import { $, h } from './ui.js';

const TABS = ['arithmetic', 'heads', 'compare', 'jobs', 'caution'];
/** Where each part draws what it has to fetch first. */
const WHERE = { heads: ['heads-view'], compare: ['pane-0', 'pane-1'], jobs: ['job-view'], caution: ['gap-view'] };
const OWN = 'own';
let sentence = 1; // index into SENTENCES, or OWN
let ownText = '';
const ownMaps = new Map(); // `${model}\n${text}` -> AttentionMaps
const ready = {}; // model key -> stored maps
const downloaded = new Set();
let running = null; // model key
let lastRequest = null;

const status = new ModelStatus($('model-status'), { onRetry: () => lastRequest && run(lastRequest) });
const ownKey = (spec) => `${spec.key}\n${ownText}`;

function say(text) {
    $('message').textContent = text;
    $('message').hidden = !text;
}

/* ---- running a model on the visitor's sentence ---- */

async function run(spec) {
    if (running || ownText === '') return;
    const text = ownText;
    lastRequest = spec;
    running = spec.key;
    say('');
    refresh();
    try {
        const { runLive, TooLong } = await import('./live.js');
        try {
            const maps = await runLive(spec, text, status);
            downloaded.add(spec.key);
            if (ownMaps.size > 30) ownMaps.delete(ownMaps.keys().next().value);
            ownMaps.set(`${spec.key}\n${text}`, maps);
        } catch (error) {
            if (error instanceof TooLong) downloaded.add(spec.key);
            else console.warn(error);
            if (error instanceof TooLong || $('model-status').dataset.state !== 'error') say(error.message);
        }
    } catch (error) {
        console.warn(error);
        say('The code that runs the models did not load. Check your connection, then try again.');
    }
    running = null;
    refresh();
    // The visitor typed another sentence in the meantime: read that one too.
    if (sentence === OWN && ownText !== text && $('model-status').dataset.state === 'ready') run(spec);
}

/** What to show where the maps would be, when this model has not read the visitor's sentence. */
function missing(spec) {
    const busy = running === spec.key;
    const label = downloaded.has(spec.key) ? `Run ${spec.name} on it` : `Download ${spec.name} (${spec.megabytes} MB) and run it`;
    return h('div', { className: 'waiting' },
        h('p', {}, busy ? `${spec.name} is reading “${ownText}”…` : `${spec.name} has not read “${ownText}” yet.`),
        h('button', { type: 'button', className: 'btn btn-primary', disabled: Boolean(running), onclick: () => run(spec) }, label));
}

const resultFor = (spec) => {
    const stored = ready[spec.key];
    if (!stored) return null;
    if (sentence !== OWN) return { ...stored, maps: stored.survey[sentence].maps, live: false };
    const maps = ownMaps.get(ownKey(spec));
    return maps ? { ...stored, maps, live: true } : null;
};

/* ---- tabs ---- */

const currentTab = () => (TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'arithmetic');

/** Get the stored maps that a part needs, then draw it. */
async function refresh() {
    const tab = currentTab();
    for (const name of TABS) {
        $(`part-${name}`).hidden = name !== tab;
        $(`tab-${name}`).setAttribute('aria-selected', String(name === tab));
        $(`tab-${name}`).tabIndex = name === tab ? 0 : -1;
    }
    $('sentence-panel').hidden = !['heads', 'compare'].includes(tab);
    if (tab === 'arithmetic') return showArithmetic();
    try {
        if (tab === 'caution') {
            const results = await gapResults();
            return showCaution(results, refresh);
        }
        const needed = tab === 'heads' ? [chosen.model] : tab === 'compare' ? chosen.panes.map((p) => p.model) : [jobChoice.model];
        if (needed.some((key) => !ready[key])) {
            for (const id of WHERE[tab]) $(id).replaceChildren(h('p', { className: 'waiting' }, 'Getting the stored maps…'));
            await Promise.all(needed.map(async (key) => { ready[key] = await builtIn(MODELS[key]); }));
            if (currentTab() !== tab) return; // moved on while waiting
        }
        if (tab === 'heads') showHeads(resultFor(MODELS[chosen.model]), missing, refresh);
        if (tab === 'compare') showCompare(resultFor, missing, refresh);
        if (tab === 'jobs') showJobs((key) => ready[key], openHead, refresh);
    } catch (error) {
        console.warn(error);
        const [target, ...others] = WHERE[tab];
        for (const id of others) $(id).replaceChildren();
        $(target).replaceChildren(h('div', { className: 'waiting' }, h('p', {}, 'The stored maps for this part did not load. Check your connection.'),
            h('button', { type: 'button', className: 'btn btn-secondary', onclick: refresh }, 'Try again')));
    }
}

/** Open a head from part 4 in part 2. */
function openHead(model, index, layer, head) {
    Object.assign(chosen, { model, layer, head });
    setSentence(index);
    location.hash = 'heads';
    setTimeout(() => $('heads-view').scrollIntoView({ block: 'start' }), 100);
}

for (const [i, name] of TABS.entries()) {
    const tab = $(`tab-${name}`);
    tab.addEventListener('click', () => { location.hash = name; });
    tab.addEventListener('keydown', (event) => {
        const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!move) return;
        event.preventDefault();
        const next = TABS[(i + move + TABS.length) % TABS.length];
        location.hash = next;
        $(`tab-${next}`).focus();
    });
}
addEventListener('hashchange', refresh);
document.addEventListener('themechange', () => { if (currentTab() !== 'arithmetic') refresh(); });

/* ---- the sentence ---- */

function setSentence(value) {
    sentence = value;
    forgetAskers();
    $('sentence').value = String(value);
}

$('sentence').append(...SENTENCES.map(({ text }, i) => h('option', { value: i }, text)));
$('sentence').value = String(sentence);
$('sentence').addEventListener('change', () => {
    say('');
    setSentence($('sentence').value === OWN ? OWN : Number($('sentence').value));
    refresh();
});

$('own-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const text = $('own-text').value.replace(/\s+/g, ' ').trim();
    if (!text) return say('Type a sentence first.');
    if (text.split(' ').length > MAX_TOKENS) return say(`That is ${text.split(' ').length} words, and the pictures have room for ${MAX_TOKENS} tokens. Please shorten it.`);
    say('');
    ownText = text;
    let option = $('sentence').querySelector(`option[value="${OWN}"]`);
    if (!option) $('sentence').prepend(option = h('option', { value: OWN }));
    option.textContent = `Yours: ${text}`;
    setSentence(OWN);
    refresh();
    // If a model is already in memory and on screen, use it straight away.
    import('./live.js').then(async ({ isDownloaded, loadedKey }) => {
        const shown = currentTab() === 'heads' ? [chosen.model] : chosen.panes.map((p) => p.model);
        if (shown.includes(loadedKey()) && !ownMaps.has(ownKey(MODELS[loadedKey()]))) return run(MODELS[loadedKey()]);
        const before = downloaded.size;
        for (const spec of Object.values(MODELS)) if (await isDownloaded(spec)) downloaded.add(spec.key);
        if (downloaded.size !== before) refresh();
    }).catch((error) => console.warn(error));
});

refresh();
