import { loadPipeline, ModelStatus } from '../../shared/js/model-loader.js';
import { DATASETS, loadDataset } from '../data/sample-docs.js';
import { cssColor, drawCurve, drawScatter, h, topicColor } from './charts.js';
import { tokenSpans } from './text.js';

const $ = (id) => document.getElementById(id);
const MINILM = 'Xenova/all-MiniLM-L6-v2';
const METHOD_NAMES = { lda: 'LDA', lsa: 'LSA', bertopic: 'BERTopic' };
const MAX_CUSTOM_DOCS = 3000;
const LSA_CARDS = 20;

/** Slider positions and the values they stand for. */
const SCALES = {
    alpha: [0.01, 0.03, 0.05, 0.1, 0.3, 0.5, 1, 2, 5, 10],
    beta: [0.001, 0.005, 0.01, 0.05, 0.1, 0.2, 0.5, 1, 2, 5],
    iterations: [10, 20, 50, 100, 150, 200, 300, 500]
};
const minSizeScale = () => (numDocs() >= 1000 ? [10, 15, 20, 30, 40, 50, 75, 100] : [3, 4, 5, 6, 8, 10, 12, 15]);

const state = {
    method: 'lda',
    view: 'topics',
    dataset: null,        // the loaded collection
    results: {},          // method -> latest result
    running: null,        // { id, method, ... } while the worker is busy
    replaying: null,
    runs: [],             // rows of "Compare runs"
    doc: 0, topic: 'all', query: '', listLimit: 60, only: null, word: null,
    topWords: 10, rank: 'top', style: 'bars', axes: [1, 2],
    lookup: 'bank', lookupDims: 100, yours: ''
};
let runCounter = 0;
let customCounter = 0;

const numDocs = () => state.dataset?.documents.length ?? 3000;
const result = () => state.results[state.method];
/** The LDA checkpoint on show, or the whole result for the other methods. */
const shown = () => { const r = result(); return r?.checkpoints ? r.checkpoints[r.current] : r; };
const noun = (n) => `${n.toLocaleString()} ${state.dataset.noun}${n === 1 ? '' : 's'}`;
const percent = (x, digits = 0) => `${(100 * x).toFixed(digits)}%`;
const decimals = (x, digits = 2) => (Number.isFinite(x) ? x.toFixed(digits).replace('-', '−') : 'n/a');
const docTitle = (d) => state.dataset.titles?.[d] ?? `${state.dataset.documents[d].slice(0, 70)}${state.dataset.documents[d].length > 70 ? '…' : ''}`;
const topicName = (k) => (state.method === 'lsa' ? `Dimension ${k + 1}` : `Topic ${k + 1}`);
/** A topic's number with a few words to recognize it by. */
const topicLabel = (k, words = 3) => {
    const topic = topicsShown()[k];
    return `${topicName(k)}: ${(topic.distinctive ?? topic.top).slice(0, words).map((w) => w.word).join(', ')}`;
};
const topicsShown = () => (state.method === 'lsa' ? result().dimensions : shown().topics);

/* ---------- Worker ---------- */

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const corpora = new Map();   // key -> corpus, as the worker reports it
const waiting = new Map();   // corpus key or question id -> { resolve, reject }
let questionCounter = 0;

worker.onerror = (event) => { finishRun(); say(`The calculation could not start: ${event.message || 'the script did not load'}. Reload the page to try again.`, 'error'); };
worker.onmessage = ({ data }) => {
    if (data.type === 'corpus') {
        corpora.clear();
        corpora.set(data.key, data.corpus);
        waiting.get(data.key)?.resolve(data.corpus);
        waiting.delete(data.key);
    } else if (data.type === 'answer') {
        const { resolve, reject } = waiting.get(data.id);
        waiting.delete(data.id);
        if (data.error) reject(new Error(data.error)); else resolve(data.answer);
    } else if (state.running?.id === data.run) onRunMessage(data);
};

const textOptions = () => ({ removeStopwords: $('remove-stopwords').checked, useStemming: $('use-stemming').checked });

/** Have the worker count the words of the current collection (once per collection and word settings). */
function prepareCorpus(options) {
    const key = `${state.dataset.id}|${JSON.stringify(options)}`;
    if (corpora.has(key)) return Promise.resolve({ key, corpus: corpora.get(key) });
    return new Promise((resolve, reject) => {
        waiting.set(key, { resolve: (corpus) => resolve({ key, corpus }), reject });
        worker.postMessage({ type: 'corpus', key, collection: state.dataset.id, texts: state.dataset.documents, options });
    });
}

function ask(about, question) {
    const id = `question-${++questionCounter}`;
    return new Promise((resolve, reject) => {
        waiting.set(id, { resolve, reject });
        worker.postMessage({ type: 'ask', id, about, ...question });
    });
}

/* ---------- Embeddings (BERTopic) ---------- */

const modelStatus = new ModelStatus($('model-status'));
let storedEmbeddings = null;

/** The built-in collections' embeddings, computed ahead of time by scripts/build-embeddings.mjs. */
async function builtInEmbeddings(id) {
    storedEmbeddings ??= (async () => {
        const [info, data] = await Promise.all(['embeddings.json', 'embeddings.bin'].map(async (name) => {
            const response = await fetch(new URL(`../data/${name}`, import.meta.url));
            if (!response.ok) throw new Error(`the embeddings could not be downloaded (${response.status})`);
            return name.endsWith('.json') ? response.json() : new Int8Array(await response.arrayBuffer());
        }));
        return { info, data };
    })().catch((error) => { storedEmbeddings = null; throw error; });
    const { info, data } = await storedEmbeddings;
    let start = 0;
    for (const [name, count] of Object.entries(info.collections)) {
        if (name === id) return { dims: info.dims, data: data.slice(start * info.dims, (start + count) * info.dims) };
        start += count;
    }
    throw new Error(`no stored embeddings for ${id}`);
}

const getEncoder = () => loadPipeline('feature-extraction', MINILM, { label: 'MiniLM sentence encoder', status: modelStatus });

async function embed(texts, onProgress) {
    const encoder = await getEncoder();
    let data, dims;
    // The encoder shares the page's thread. Begin with one text, take more at a time only while that
    // stays quick (it does on a GPU), and let the page draw and take clicks after every batch.
    for (let i = 0, size = 1; i < texts.length;) {
        if (onProgress?.(i / texts.length) === false) return null;
        await new Promise((resolve) => { setTimeout(resolve, 0); });
        const started = performance.now();
        const batch = texts.slice(i, i + size);
        const output = await encoder(batch, { pooling: 'mean', normalize: true });
        dims ??= output.dims.at(-1);
        data ??= new Float32Array(texts.length * dims);
        data.set(output.data, i * dims);
        output.dispose();
        i += batch.length;
        const took = performance.now() - started;
        if (took < 60) size = Math.min(16, size * 2); else if (took > 200) size = Math.max(1, size >> 1);
    }
    return { dims, data };
}

async function collectionEmbeddings(run) {
    if (state.dataset.id in DATASETS) return builtInEmbeddings(state.dataset.id);
    if (!state.dataset.embeddings) progress('Getting the sentence encoder ready…');
    state.dataset.embeddings ??= await embed(state.dataset.documents, (done) => {
        if (state.running !== run) return false;
        progress(`Embedding your documents: ${percent(done)}`, done);
        return true;
    });
    return state.dataset.embeddings;
}

/* ---------- Messages ---------- */

function say(text, kind = '') {
    $('message').dataset.kind = kind;
    $('message').textContent = text;
}
function progress(text, fraction = null) {
    say(text);
    $('progress').hidden = false;
    if (fraction === null) $('progress').removeAttribute('value'); else $('progress').value = fraction;
}

/* ---------- Settings ---------- */

function settings() {
    const words = textOptions();
    if (state.method === 'lda') {
        return {
            numTopics: Number($('num-topics').value), alpha: SCALES.alpha[$('alpha').value], beta: SCALES.beta[$('beta').value],
            iterations: SCALES.iterations[$('iterations').value], seed: Math.max(0, Math.floor(Number($('seed').value)) || 0), ...words
        };
    }
    if (state.method === 'lsa') return { dims: Number($('dims').value), tfidf: $('tfidf').checked, ...words };
    return { minSize: minSizeScale()[$('min-size').value], ...words };
}

const fingerprint = () => JSON.stringify([state.dataset?.id, settings()]);

function syncSettings() {
    $('num-topics-value').textContent = $('num-topics').value;
    for (const id of ['alpha', 'beta', 'iterations']) {
        $(`${id}-value`).textContent = SCALES[id][$(id).value];
        $(id).setAttribute('aria-valuetext', SCALES[id][$(id).value]);
    }
    $('dims-value').textContent = $('dims').value;
    $('min-size-value').textContent = `${minSizeScale()[$('min-size').value]} documents`;
    $('min-size').setAttribute('aria-valuetext', $('min-size-value').textContent);
    for (const element of document.querySelectorAll('[data-for]')) element.hidden = element.dataset.for !== state.method;
    if (state.running) return;
    const changed = result() && result().fingerprint !== fingerprint();
    if (changed) say('Settings changed. Press “Find topics” to use them.', 'changed');
    else if (['changed', 'done'].includes($('message').dataset.kind)) say('');
}

function resetSettings() {
    for (const input of document.querySelectorAll('.tm-settings input')) {
        if (input.type === 'checkbox') input.checked = input.defaultChecked; else input.value = input.defaultValue;
    }
    $('min-size').value = numDocs() >= 1000 ? 4 : 2;
    syncSettings();
}

/* ---------- Collections ---------- */

async function chooseDataset(id) {
    stopRun();
    stopReplay();
    $('custom-field').hidden = id !== 'custom';
    if (id === 'custom') {
        $('dataset-note').textContent = '';
        $('custom-text').focus();
        useDataset(null);
        return;
    }
    const { note } = DATASETS[id];
    $('dataset-note').textContent = note;
    useDataset(null);
    progress(`Loading ${DATASETS[id].name}…`);
    try {
        const dataset = await loadDataset(id);
        if ($('dataset').value !== id) return; // the visitor has moved on
        $('progress').hidden = true;
        useDataset(dataset);
        say(`Loaded ${noun(dataset.documents.length)}.`);
    } catch (error) {
        if ($('dataset').value !== id) return;
        $('progress').hidden = true;
        say(`${DATASETS[id].name} could not be loaded (${error.message}). Check your connection, then try again. `, 'error');
        $('message').append(h('button', { type: 'button', class: 'btn btn-secondary btn-small', onclick: () => chooseDataset(id) }, 'Try again'));
    }
}

function useDataset(dataset) {
    state.dataset = dataset;
    state.results = {};
    Object.assign(state, { doc: 0, topic: 'all', query: '', listLimit: 60, only: null, word: null });
    $('run').disabled = !dataset;
    if (dataset) $('min-size').value = numDocs() >= 1000 ? 4 : 2;
    syncSettings();
    render();
}

function useCustomText() {
    const text = $('custom-text').value.trim();
    const pieces = (/\n\s*\n/.test(text) ? text.split(/\n\s*\n/) : text.split('\n')).map((d) => d.trim()).filter(Boolean);
    if (pieces.length < 2) {
        say('That is only one document. A topic model compares documents, so give it at least two: one per line, or separated by blank lines.', 'error');
        return;
    }
    stopRun();
    useDataset({ id: `custom-${++customCounter}`, name: 'Your documents', noun: 'document', documents: pieces.slice(0, MAX_CUSTOM_DOCS) });
    say(pieces.length > MAX_CUSTOM_DOCS ? `Using the first ${noun(MAX_CUSTOM_DOCS)}; the rest are left out.` : `Ready: ${noun(pieces.length)}.`);
}

/* ---------- Running ---------- */

function stopRun() {
    if (!state.running) return;
    worker.postMessage({ type: 'stop' });
    finishRun();
}

function finishRun() {
    state.running = null;
    $('progress').hidden = true;
    $('run').textContent = 'Find topics';
    $('run').disabled = !state.dataset;
}

async function startRun() {
    stopReplay();
    const { method, dataset } = state;
    const params = settings();
    const run = { id: ++runCounter, method, params, fingerprint: fingerprint(), started: performance.now() };
    state.running = run;
    $('run').textContent = 'Stop';
    progress('Counting words…');
    try {
        const { key, corpus } = await prepareCorpus(textOptions());
        if (state.running !== run) return;
        if (!corpus.wordIds.length) throw new Error('No words are left to model. Use longer documents that share some words, or turn off “Drop very common words”.');
        run.corpus = corpus;
        run.options = { removeStopwords: params.removeStopwords, useStemming: params.useStemming };
        let embeddings;
        if (method === 'bertopic') {
            if (dataset.documents.length < 10) throw new Error('BERTopic needs at least 10 documents to find groups. Add more, or use LDA or LSA.');
            embeddings = await collectionEmbeddings(run);
            if (state.running !== run) return;
        }
        worker.postMessage({ type: 'run', run: run.id, method, key, params, embeddings });
    } catch (error) {
        if (state.running !== run) return;
        finishRun();
        say(error.message, 'error');
    }
}

function onRunMessage(data) {
    const run = state.running;
    const base = { method: run.method, params: run.params, corpus: run.corpus, options: run.options, fingerprint: run.fingerprint };
    const visible = () => state.method === run.method;
    if (data.type === 'progress') {
        progress(data.text, data.fraction);
    } else if (data.type === 'checkpoint') {
        const { checkpoint } = data;
        const first = !run.reporting;
        run.reporting = true;
        if (first) {
            state.results.lda = { ...base, checkpoints: [checkpoint], current: 0 };
            if (state.topic >= run.params.numTopics) state.topic = 'all';
            state.only = null;
            state.word = null;
        } else {
            const r = state.results.lda;
            if (r.checkpoints.at(-1).sweep !== checkpoint.sweep) r.checkpoints.push(checkpoint);
            r.current = r.checkpoints.length - 1;
        }
        progress(`Sweep ${checkpoint.sweep} of ${data.total}`, checkpoint.sweep / data.total);
        // Later checkpoints do not redraw a view that does not show them, or a box someone is typing in.
        const typing = $('view').contains(document.activeElement) && document.activeElement.matches('input, textarea');
        if (visible() && (first || (!typing && !['yours', 'runs', 'how'].includes(state.view)))) render();
    } else if (data.type === 'lsa' || data.type === 'bertopic') {
        const { type, run: id, ...values } = data;
        state.results[run.method] = { ...base, ...values };
        if (state.method === run.method) {
            Object.assign(state, { topic: 'all', only: null, word: null });
            state.lookupDims = Math.min(100, data.rank ?? 100);
        }
        if (data.type === 'lsa') state.axes = data.rank > 2 ? [1, 2] : [0, Math.min(1, data.rank - 1)];
    } else if (data.type === 'failed') {
        finishRun();
        say(`Something went wrong: ${data.message}`, 'error');
    } else if (data.type === 'done') {
        const seconds = ((performance.now() - run.started) / 1000).toFixed(1);
        finishRun();
        recordRun(state.results[run.method], data.stopped);
        say(data.stopped ? 'Stopped early. The topics so far are shown.' : `Finished in ${seconds} seconds.`, 'done');
        if (visible()) render();
    }
}

function recordRun(r, stopped) {
    const final = r.checkpoints ? r.checkpoints.at(-1) : r;
    const { params } = r;
    const words = `${params.removeStopwords ? '' : ', common words kept'}${params.useStemming ? ', endings merged' : ''}`;
    state.runs.unshift({
        number: state.runs.length + 1, method: r.method, collection: state.dataset.name,
        settings: (r.method === 'lda' ? `K ${params.numTopics}, alpha ${params.alpha}, beta ${params.beta}, ${final.sweep} sweeps, start ${params.seed}`
            : r.method === 'lsa' ? `k ${r.rank}, ${params.tfidf ? 'TF-IDF' : 'plain counts'}` : `smallest topic ${params.minSize}`) + words + (stopped ? ' (stopped)' : ''),
        topics: r.method === 'lda' ? params.numTopics : r.method === 'lsa' ? r.rank : r.topics.length,
        perplexity: final.perplexity, coherence: final.coherence, topicsPerDoc: final.topicsPerDoc, wordsPerTopic: final.wordsPerTopic,
        leftOut: r.method === 'bertopic' ? r.outliers / r.labels.length : undefined
    });
}

/* ---------- Timeline ---------- */

function showCheckpoint(index) {
    const r = state.results.lda;
    r.current = Math.max(0, Math.min(r.checkpoints.length - 1, index));
    render();
}

function stopReplay() {
    clearTimeout(state.replaying);
    state.replaying = null;
    $('replay').textContent = 'Replay';
}

function replay() {
    if (state.replaying) { stopReplay(); return; }
    $('replay').textContent = 'Pause';
    const r = state.results.lda;
    let next = r.current >= r.checkpoints.length - 1 ? 0 : r.current;
    const step = () => {
        if (state.results.lda !== r || state.method !== 'lda' || next >= r.checkpoints.length) { stopReplay(); return; }
        showCheckpoint(next++);
        state.replaying = setTimeout(step, 900);
    };
    state.replaying = true;
    step();
}

function renderTimeline() {
    const r = state.results.lda;
    const show = state.method === 'lda' && r && !['how', 'runs', 'yours'].includes(state.view);
    $('timeline').hidden = !show;
    if (!show) return;
    const checkpoint = r.checkpoints[r.current];
    $('timeline-title').textContent = checkpoint.sweep === 0 ? 'Sweep 0: every word has a random topic' : `After ${checkpoint.sweep} sweep${checkpoint.sweep === 1 ? '' : 's'}`;
    $('scrub').max = r.checkpoints.length - 1;
    $('scrub').value = r.current;
    $('scrub').setAttribute('aria-valuetext', `Sweep ${checkpoint.sweep}`);
    $('replay').disabled = Boolean(state.running);
    drawCurve($('curve'), r.checkpoints, r.current, (i) => { stopReplay(); showCheckpoint(i); });
    $('timeline-note').textContent = `Perplexity (lower is better): with these topics, guessing the next word is as hard as picking among ${Math.round(checkpoint.perplexity).toLocaleString()} equally likely words. When the curve goes flat, more sweeps change little.`;
}

/* ---------- Views ---------- */

const lead = (...content) => h('p', { class: 'tm-lead' }, ...content);
const select = (label, value, options, onchange) => h('label', {}, label,
    h('select', { class: 'form-select', onchange: (event) => onchange(event.target.value) },
        options.map(([key, text]) => h('option', { value: key, selected: String(key) === String(value) }, text))));

function wordList(words, { count, color, unit }) {
    const largest = words[0]?.weight || 1;
    if (state.style === 'cloud') {
        const smallest = words[Math.min(count, words.length) - 1]?.weight ?? 0;
        const cloud = words.slice(0, count).map((w) => h('span', { style: `font-size: ${(0.8 + 1.1 * (w.weight - smallest) / (largest - smallest || 1)).toFixed(2)}rem` }, w.word));
        return h('div', { class: 'tm-cloud' }, cloud.flatMap((node) => [node, ' ']));
    }
    return h('ol', { class: 'tm-words', '--topic': color }, words.slice(0, count).map((w) => h('li', { '--share': Math.min(1, w.weight / largest) },
        h('span', {}, w.word), h('span', {}, unit === 'probability' ? percent(w.weight, 1) : w.weight.toFixed(3)))));
}

function showArticlesOf(topic) {
    Object.assign(state, { view: 'articles', topic, query: '', listLimit: 60, only: null, word: null });
    const list = matchingDocs();
    if (list.length) state.doc = list[0];
    render();
    $('tab-articles').focus({ preventScroll: true });
}

const views = {
    topics() {
        const { method } = state;
        const r = shown();
        const toolbar = h('div', { class: 'tm-toolbar' },
            select('Words per topic', state.topWords, [5, 10, 20, 30].map((n) => [n, n]), (v) => { state.topWords = Number(v); render(); }),
            method === 'lda' && select('Show the', state.rank, [['top', 'most probable words'], ['distinctive', 'most distinctive words']], (v) => { state.rank = v; render(); }),
            select('As', state.style, [['bars', 'bars'], ['cloud', 'word cloud']], (v) => { state.style = v; render(); }));
        if (method === 'lda') {
            const mainTopic = new Int32Array(r.topics.length);
            const K = r.topics.length;
            for (let d = 0; d < numDocs(); d++) {
                let best = 0;
                for (let k = 1; k < K; k++) if (r.theta[d * K + k] > r.theta[d * K + best]) best = k;
                mainTopic[best]++;
            }
            return [
                lead(`The bars show the probability of each word within its topic. The model only makes lists of words; the names are up to you. Topic numbers mean nothing: they come from the random start.`),
                K > numDocs() / 10 && h('p', { class: 'tm-hint' }, `${K} topics is a lot for ${noun(numDocs())}, so expect muddled ones. Try a smaller K.`),
                toolbar,
                h('div', { class: 'tm-cards' }, r.topics.map((topic, k) => h('article', { class: 'tm-card', '--topic': topicColor(k) },
                    h('h3', {}, topicName(k), h('small', {}, topic.distinctive.slice(0, 3).map((w) => w.word).join(', '))),
                    wordList(topic[state.rank], { count: state.topWords, color: topicColor(k), unit: 'probability' }),
                    h('footer', {}, `${percent(topic.share)} of all words. Main topic of ${noun(mainTopic[k])}. Coherence ${decimals(topic.coherence)}.`,
                        h('br'), h('button', { type: 'button', class: 'btn btn-secondary btn-small', 'aria-label': `See ${state.dataset.noun}s about ${topicName(k)}`, onclick: () => showArticlesOf(k) }, `See ${state.dataset.noun}s`))))),
            ];
        }
        if (method === 'lsa') {
            const count = Math.min(LSA_CARDS, r.rank);
            return [
                lead(`Each dimension is a line with two ends. Words listed together at one end tend to share ${state.dataset.noun}s; words at opposite ends tend not to. These ${r.rank} dimensions keep ${percent(r.variance)} of the variation in the word-by-document table.`),
                toolbar,
                h('div', { class: 'tm-cards' }, r.dimensions.slice(0, count).map((topic, k) => h('article', { class: 'tm-card', '--topic': topicColor(k) },
                    h('h3', {}, topicName(k)),
                    h('p', { class: 'tm-end' }, 'Positive end'), wordList(topic.top, { count: Math.ceil(state.topWords / 2), color: topicColor(k) }),
                    h('p', { class: 'tm-end' }, 'Negative end'), topic.negative.length ? wordList(topic.negative, { count: Math.ceil(state.topWords / 2), color: topicColor(-1) }) : h('p', { class: 'tm-hint' }, 'None: every word points the same way.'),
                    h('footer', {}, `Singular value ${r.singularValues[k].toFixed(2)}, ${percent(topic.share, 1)} of the variation.`,
                        h('br'), h('button', { type: 'button', class: 'btn btn-secondary btn-small', 'aria-label': `See ${state.dataset.noun}s highest on ${topicName(k)}`, onclick: () => showArticlesOf(k) }, `See ${state.dataset.noun}s`))))),
                r.rank > count && h('p', { class: 'tm-hint' }, `The first ${count} of ${r.rank} dimensions are shown. All ${r.rank} are used for similar words.`)
            ];
        }
        if (!r.topics.length) return [lead(`No dense groups of ${r.params.minSize} or more documents were found, so there are no topics. Lower “Smallest topic”, or use more documents.`)];
        return [
            lead(`Found ${r.topics.length} topic${r.topics.length === 1 ? '' : 's'}, biggest first. ${r.outliers ? `${noun(r.outliers)} (${percent(r.outliers / numDocs())}) fell between the dense groups and got no topic. That is by design: BERTopic would rather say “none” than force a poor match.` : `Every ${state.dataset.noun} fit into a group.`} The bars show class-based TF-IDF: words common in this group and rare in the others.`),
            toolbar,
            h('div', { class: 'tm-cards' }, r.topics.map((topic, k) => h('article', { class: 'tm-card', '--topic': topicColor(k) },
                h('h3', {}, topicName(k), h('small', {}, topic.top.slice(0, 3).map((w) => w.word).join(', '))),
                wordList(topic.top, { count: state.topWords, color: topicColor(k) }),
                h('footer', {}, `${noun(topic.size)} (${percent(topic.share)}). Coherence ${decimals(topic.coherence)}.`,
                    h('br'), h('button', { type: 'button', class: 'btn btn-secondary btn-small', 'aria-label': `See ${state.dataset.noun}s about ${topicName(k)}`, onclick: () => showArticlesOf(k) }, `See ${state.dataset.noun}s`)))))
        ];
    },

    map() {
        const { method } = state;
        const r = shown();
        const plot = h('div', { class: 'tm-map' });
        if (method === 'lda') {
            const points = r.map.map(([x, y], k) => ({
                x, y, k, r: 10 + 70 * Math.sqrt(r.topics[k].share / 2), color: topicColor(k), alpha: 0.55,
                label: `${k + 1} ${r.topics[k].distinctive[0].word}`, tip: `${topicLabel(k, 6)} (${percent(r.topics[k].share)} of words)`
            }));
            const pairs = [];
            r.distances.forEach((row, i) => row.forEach((distance, j) => { if (i < j) pairs.push({ i, j, distance }); }));
            pairs.sort((a, b) => a.distance - b.distance);
            return [
                lead('Each circle is a topic; bigger circles cover more words. Topics that use similar words sit close together. Click one to read its articles.'), plot,
                h('p', { class: 'tm-hint' }, `Most alike: ${topicLabel(pairs[0].i)} and ${topicLabel(pairs[0].j)} (distance ${pairs[0].distance.toFixed(2)}). Most different: ${topicLabel(pairs.at(-1).i)} and ${topicLabel(pairs.at(-1).j)} (${pairs.at(-1).distance.toFixed(2)}).`),
                h('p', { class: 'tm-hint' }, 'Distance is the Jensen–Shannon distance between word distributions: 0 for identical topics, 1 for topics with no words in common. A flat map can only approximate the distances between many topics (classical multidimensional scaling).'),
                () => drawScatter(plot, points, { description: `Map of ${points.length} topics.`, onPick: (p) => showArticlesOf(p.k) })
            ];
        }
        const openDoc = (p) => { Object.assign(state, { doc: p.doc, view: 'articles', topic: 'all', query: '', only: null, word: null }); render(); };
        if (method === 'lsa') {
            if (r.rank < 2) return [lead('A map needs at least two dimensions.')];
            const [a, b] = state.axes;
            const options = r.dimensions.slice(0, LSA_CARDS).map((d, k) => [k, `Dimension ${k + 1}`]);
            const points = Array.from({ length: numDocs() }, (_, doc) => ({
                x: r.docs[doc * r.rank + a], y: r.docs[doc * r.rank + b], r: 3, color: topicColor(0), alpha: 0.5, doc, tip: docTitle(doc)
            }));
            const ends = (k) => `${topicName(k)}: ${r.dimensions[k].top.slice(0, 3).map((w) => w.word).join(', ')} at the positive end; ${r.dimensions[k].negative.slice(0, 3).map((w) => w.word).join(', ') || 'nothing'} at the negative end.`;
            return [
                lead(`Each dot is one ${state.dataset.noun}, placed by its position on two dimensions. Look for long arms: they are kinds of ${state.dataset.noun}s. Click a dot to read it.`),
                h('div', { class: 'tm-toolbar' },
                    select('Across', a, options, (v) => { state.axes[0] = Number(v); render(); }), select('Up', b, options, (v) => { state.axes[1] = Number(v); render(); })),
                plot, h('p', { class: 'tm-hint' }, `Across, ${ends(a)}`), h('p', { class: 'tm-hint' }, `Up, ${ends(b)}`),
                () => drawScatter(plot, points, { equal: false, zeroLines: true, xLabel: `${topicName(a)} →`, yLabel: `↑ ${topicName(b)}`, description: `Scatter plot of ${noun(points.length)} on ${topicName(a)} and ${topicName(b)}.`, onPick: openDoc })
            ];
        }
        const chosen = state.topic;
        const points = r.plane.map(([x, y], doc) => {
            const k = r.labels[doc];
            const faded = chosen !== 'all' && k !== chosen;
            return { x, y, doc, k, r: k < 0 ? 2 : 3, color: topicColor(k), alpha: faded ? 0.1 : k < 0 ? 0.35 : 0.75, tip: `${docTitle(doc)} (${k < 0 ? 'no topic' : topicLabel(k)})` };
        });
        // Label each topic at its middle document.
        r.topics.forEach((topic, k) => {
            if (chosen !== 'all' && k !== chosen) return;
            const members = points.filter((p) => p.k === k);
            const median = (axis) => members.map((p) => p[axis]).sort((p, q) => p - q)[members.length >> 1];
            const cx = median('x'), cy = median('y');
            const middle = members.reduce((best, p) => (Math.hypot(p.x - cx, p.y - cy) < Math.hypot(best.x - cx, best.y - cy) ? p : best));
            middle.label = `${k + 1} ${topic.top[0]?.word ?? ''}`;
        });
        return [
            lead(`Each dot is one ${state.dataset.noun}. Close dots have similar meanings according to the neural network. Colors are topics; gray dots got none. Click a dot to read it.`),
            h('div', { class: 'tm-toolbar' }, select('Highlight', chosen, [['all', 'all topics'], ...r.topics.map((t, k) => [k, topicLabel(k)])], (v) => { state.topic = v === 'all' ? 'all' : Number(v); render(); })),
            plot, h('p', { class: 'tm-hint' }, 'The axes have no meaning of their own, and distances between far-apart groups are not reliable. Trust who is next to whom.'),
            () => drawScatter(plot, points, { height: 540, description: `Map of ${noun(points.length)} in ${r.topics.length} topics.`, onPick: openDoc })
        ];
    },

    articles() {
        const list = matchingDocs();
        const options = topicsShown().slice(0, state.method === 'lsa' ? LSA_CARDS : undefined).map((_, k) => [k, topicLabel(k)]);
        const items = h('div', { class: 'tm-list', 'aria-label': `Matching ${state.dataset.noun}s` });
        const fill = () => {
            const matches = matchingDocs();
            items.replaceChildren(...matches.slice(0, state.listLimit).map((d) => h('button', {
                type: 'button', 'aria-current': d === state.doc ? 'true' : undefined,
                onclick: () => {
                    Object.assign(state, { doc: d, word: null });
                    const scroll = items.scrollTop;
                    render();
                    const fresh = $('view').querySelector('.tm-list');
                    fresh.scrollTop = scroll;
                    fresh.querySelector('[aria-current]')?.focus({ preventScroll: true });
                }
            }, docTitle(d), h('small', {}, docSummary(d)))));
            if (!matches.length) items.append(h('p', {}, `No ${state.dataset.noun} matches. Try another word${state.topic === 'all' ? '' : ' or choose “any topic”'}.`));
            if (matches.length > state.listLimit) items.append(h('button', { type: 'button', onclick: () => { state.listLimit += 200; const s = items.scrollTop; fill(); items.scrollTop = s; } }, `Show more (${(matches.length - state.listLimit).toLocaleString()} left)`));
        };
        const search = h('input', { type: 'search', class: 'form-select', placeholder: `Search ${state.dataset.noun}s`, value: state.query, 'aria-label': `Search ${state.dataset.noun}s`, oninput: () => { state.query = search.value; state.listLimit = 60; fill(); } });
        fill();
        if (!list.includes(state.doc) && list.length && !state.query) state.doc = list[0];
        return [
            h('div', { class: 'tm-toolbar' }, search,
                select(state.method === 'lsa' ? 'Sort by' : 'About', state.topic, [['all', state.method === 'lsa' ? 'original order' : 'any topic'], ...options, ...(state.method === 'bertopic' ? [[-1, 'no topic']] : [])],
                    (v) => { Object.assign(state, { topic: v === 'all' ? 'all' : Number(v), listLimit: 60, only: null, word: null }); const m = matchingDocs(); if (m.length) state.doc = m[0]; render(); })),
            h('div', { class: 'tm-browser' }, items, articleDetail(state.doc))
        ];
    },

    words() {
        const r = result();
        const output = h('div', { 'aria-live': 'polite' });
        const input = h('input', { type: 'text', class: 'form-select', value: state.lookup, maxlength: 60, 'aria-label': 'Word to look up' });
        const slider = h('input', { type: 'range', class: 'form-range', min: 2, max: r.rank, value: Math.min(state.lookupDims, r.rank), 'aria-label': 'Dimensions used' });
        const value = h('output', {});
        let latest = 0;
        const look = async () => {
            state.lookup = input.value;
            state.lookupDims = Number(slider.value);
            value.textContent = slider.value;
            const mine = ++latest;
            if (!state.lookup.trim()) { output.replaceChildren(lead('Type a word.')); return; }
            const answer = await ask('lsa', { about: 'neighbors', word: state.lookup, dims: state.lookupDims, options: r.options });
            if (mine !== latest) return;
            if (!answer.found) {
                output.replaceChildren(lead(`“${state.lookup.trim().slice(0, 40)}” is not in the vocabulary: ${answer.term ? 'too few or too many documents use it' : 'it is a very common or very short word'}. Try bank, river, music, computer or church.`));
                return;
            }
            output.replaceChildren(
                h('p', { class: 'tm-hint' }, `“${answer.term}” appears in ${noun(answer.docs)}. Closest words by cosine similarity (1 = same direction):`),
                h('div', { class: 'tm-bars' }, answer.neighbors.map((n) => h('button', { type: 'button', class: 'tm-bar', '--topic': topicColor(0), title: `Look up ${n.word}`, onclick: () => { input.value = n.word; look(); } },
                    h('span', {}, n.word), h('span', { class: 'tm-track' }, h('i', { '--share': Math.max(0, n.similarity) })), h('span', {}, decimals(n.similarity))))));
        };
        const form = h('form', { class: 'tm-row', onsubmit: (event) => { event.preventDefault(); look(); } }, input, h('button', { class: 'btn btn-primary btn-small' }, 'Look up'));
        slider.addEventListener('input', look);
        look();
        return [
            lead('After squeezing, every word is a short list of numbers. Words with similar lists were used in similar articles. Nobody told the model what any word means.'),
            form,
            h('p', { class: 'tm-toolbar' }, 'Try: ', ...['bank', 'computer', 'river', 'doctor', 'goal'].map((word) => h('button', { type: 'button', class: 'btn btn-secondary btn-small', onclick: () => { input.value = word; look(); } }, word))),
            h('div', { class: 'tm-field' }, h('label', {}, 'Dimensions used ', value), slider, h('p', { class: 'tm-hint' }, 'With few dimensions there is little room, so unrelated words land on top of each other and similarities climb toward 1. Higher numbers do not mean a better answer.')),
            output
        ];
    },

    yours() {
        const output = h('div', { 'aria-live': 'polite' });
        const area = h('textarea', { class: 'form-textarea', rows: 5, maxlength: 20000, 'aria-label': 'Text to analyze', placeholder: 'Type or paste a paragraph…', oninput: () => { state.yours = area.value; } });
        area.value = state.yours;
        const examples = {
            Sports: 'The championship game went into overtime. The coach brought on two young players, and the team scored in the final minute to win the league title in front of a full stadium.',
            Science: 'Researchers discovered a species of bacteria that breaks down plastic. The enzymes it produces cut long polymer chains into small molecules that other organisms in the water can use.',
            'Two themes': 'After ten seasons as a football player he left the club, bought a guitar and recorded an album. Two songs reached the charts, and he now tours with his band between matches as an assistant coach.',
            'Bank and bank': 'She sat on the bank of the river below the old bridge, wondering whether the bank would lend her company the money.'
        };
        const button = h('button', { type: 'button', class: 'btn btn-primary btn-small' }, 'Analyze');
        const analyze = async () => {
            const text = area.value.trim();
            if (!text) { output.replaceChildren(lead('Type some text first, or pick an example.')); return; }
            const method = state.method;
            button.disabled = true;
            output.replaceChildren(lead(method === 'bertopic' ? 'Embedding your text. The first time, the sentence encoder has to be downloaded (23 to 45 MB); progress is shown under the settings.' : 'Working…'));
            try {
                const content = await analyzers[method](text);
                output.replaceChildren(...content.filter(Boolean));
            } catch (error) {
                output.replaceChildren(h('p', { class: 'tm-message', 'data-kind': 'error' }, `That did not work: ${error.message}. Press “Analyze” to try again.`));
            } finally {
                button.disabled = false;
            }
        };
        button.addEventListener('click', analyze);
        return [
            lead({
                lda: 'Give the finished model a text it has never seen. It keeps its topics fixed and works out the mix for your words.',
                lsa: 'Place a new text among the articles, using the same squeezed dimensions.',
                bertopic: 'The network embeds your text, and we look for the topics and articles closest to it in meaning. Shared words are not needed.'
            }[state.method]),
            area,
            h('div', { class: 'tm-toolbar', style: 'margin-top: 0.75rem' }, button, 'or an example:', ...Object.entries(examples).map(([name, text]) => h('button', { type: 'button', class: 'btn btn-secondary btn-small', onclick: () => { area.value = state.yours = text; analyze(); } }, name))),
            output
        ];
    },

    runs() {
        if (!state.runs.length) return [lead('Each run adds a row here, so that you can change one setting at a time and see what it does.')];
        const cell = (x, digits) => (x === undefined ? '–' : digits === undefined ? x : decimals(x, digits));
        return [
            lead('Change one setting at a time and compare. The newest run is on top.'),
            h('div', { class: 'tm-scroll', tabindex: 0, role: 'region', 'aria-label': 'Table of runs' }, h('table', { class: 'tm-table' },
                h('thead', {}, h('tr', {}, h('th', { class: 'left' }, 'Run'), h('th', { class: 'left' }, 'Collection and settings'), ...['Topics', 'Perplexity', 'Coherence', 'Topics per document', 'Words per topic', 'Left out'].map((t) => h('th', {}, t)))),
                h('tbody', {}, state.runs.map((run) => h('tr', {},
                    h('td', { class: 'left nowrap' }, `${run.number}. ${METHOD_NAMES[run.method]}`), h('td', { class: 'left' }, `${run.collection}: ${run.settings}`),
                    h('td', {}, run.topics), h('td', {}, cell(run.perplexity, 0)), h('td', {}, cell(run.coherence, 2)), h('td', {}, cell(run.topicsPerDoc, 1)), h('td', {}, cell(run.wordsPerTopic, 0)),
                    h('td', {}, run.leftOut === undefined ? '–' : percent(run.leftOut))))))),
            h('ul', { class: 'tm-steps tm-hint' },
                h('li', {}, 'Perplexity: how many equally likely words the model is effectively choosing among. Lower is better, but on the articles it learned from it nearly always favors more topics, and it is only comparable within one collection with the same word settings.'),
                h('li', {}, 'Coherence: whether a topic\'s ten top words turn up in the same documents (1 always, 0 by chance), averaged over topics. For LSA: the positive ends of the first 20 dimensions.'),
                h('li', {}, 'Topics per document and words per topic: how many a typical document or topic is effectively spread over (the exponential of the entropy). Alpha moves the first, beta the second.'),
                h('li', {}, 'Left out: documents that BERTopic put in no topic.'))
        ];
    },

    how() { return [document.getElementById(`how-${state.method}`).content.cloneNode(true)]; }
};

/** Documents that fit the search box and topic menu, best match for the topic first. */
function matchingDocs() {
    const r = shown();
    const query = state.query.trim().toLowerCase();
    let docs = Array.from({ length: numDocs() }, (_, d) => d);
    if (query) docs = docs.filter((d) => docTitle(d).toLowerCase().includes(query) || state.dataset.documents[d].toLowerCase().includes(query));
    if (state.topic === 'all') return docs;
    const k = state.topic;
    if (state.method === 'bertopic') return docs.filter((d) => r.labels[d] === k);
    const columns = state.method === 'lda' ? r.topics.length : r.rank;
    const values = state.method === 'lda' ? r.theta : r.docs;
    if (state.method === 'lda') docs = docs.filter((d) => values[d * columns + k] >= 0.1);
    return docs.sort((a, b) => values[b * columns + k] - values[a * columns + k]);
}

/** One line about a document for the list. */
function docSummary(d) {
    const r = shown();
    if (state.method === 'bertopic') return r.labels[d] < 0 ? 'No topic' : topicLabel(r.labels[d]);
    if (state.method === 'lsa') return state.topic === 'all' ? '' : `${topicName(state.topic)}: ${decimals(r.docs[d * r.rank + state.topic])}`;
    const K = r.topics.length;
    const mix = Array.from(r.theta.subarray(d * K, (d + 1) * K), (share, k) => ({ share, k })).sort((a, b) => b.share - a.share);
    return state.topic === 'all' ? mix.slice(0, 2).filter((m) => m.share >= 0.1).map((m) => `${percent(m.share)} topic ${m.k + 1}`).join(', ') || 'Spread over many topics'
        : `${percent(r.theta[d * K + state.topic])} topic ${state.topic + 1}`;
}

/** Rows of topic shares; with `onpick`, clicking one shows only that topic's words. */
function topicBars(rows, { limit = 8, digits = 0, onpick, pressed } = {}) {
    const visible = rows.slice(0, limit);
    return h('div', { class: 'tm-bars' }, visible.map(({ k, share }) => h(onpick ? 'button' : 'div', {
        class: 'tm-bar', '--topic': topicColor(k), title: topicLabel(k, 8), type: onpick ? 'button' : undefined,
        'aria-pressed': onpick ? String(pressed === k) : undefined, onclick: onpick ? () => onpick(k) : undefined
    }, h('span', {}, topicLabel(k)), h('span', { class: 'tm-track' }, h('i', { '--share': Math.min(1, share) })), h('span', {}, percent(share, digits)))));
}

/** Text with some words colored by topic. `note` goes below the paragraph that holds the pressed word. */
function coloredText(text, spans, { only, onword, pressed, note }) {
    const nodes = [];
    const noteAt = note ? [text.indexOf('\n', spans[pressed].end), text.length].find((i) => i >= 0) : Infinity;
    const plain = (from, to) => {
        if (note && noteAt >= from && noteAt <= to) nodes.push(text.slice(from, noteAt), note, text.slice(noteAt + 1, to));
        else nodes.push(text.slice(from, to));
    };
    let at = 0;
    spans.forEach((span, i) => {
        plain(at, span.start);
        const dim = only !== null && only !== undefined && span.topic !== only;
        nodes.push(h(onword ? 'button' : 'span', {
            class: dim ? 'w dim' : 'w', '--topic': topicColor(span.topic), title: topicLabel(span.topic, 4), type: onword ? 'button' : undefined,
            'aria-pressed': onword ? String(pressed === i) : undefined, onclick: onword ? () => onword(i) : undefined
        }, text.slice(span.start, span.end)));
        at = span.end;
    });
    plain(at, text.length);
    return h('div', { class: 'tm-text' }, nodes);
}

const docLink = (d) => state.dataset.links && h('p', { class: 'tm-hint' }, state.dataset.links[d]
    ? h('a', { href: state.dataset.links[d], target: '_blank', rel: 'noopener' }, 'Read the full article on Wikipedia')
    : 'Wikipedia has since deleted this article.');

function articleDetail(d) {
    const { documents } = state.dataset;
    const r = shown();
    const text = documents[d];
    const heading = [h('h3', {}, docTitle(d)), docLink(d)];
    if (state.method === 'lsa') {
        const position = Array.from({ length: Math.min(r.rank, LSA_CARDS) }, (_, k) => ({ k, value: r.docs[d * r.rank + k] })).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
        return h('div', { class: 'tm-article' }, heading, h('p', { class: 'tm-hint' }, 'Where this one sits on its strongest dimensions:'), signedBars(position.slice(0, 6)), h('div', { class: 'tm-text' }, text));
    }
    if (state.method === 'bertopic') {
        const k = r.labels[d];
        const words = new Set(k < 0 ? [] : r.topics[k].top.map((w) => w.word));
        const spans = tokenSpans(text, r.options).filter((s) => words.has(r.corpus.words[r.corpus.vocabulary.get(s.term)])).map((s) => ({ ...s, topic: k }));
        return h('div', { class: 'tm-article' }, heading,
            h('p', {}, k < 0 ? 'No topic: it sits in a sparse area between the dense groups.' : topicLabel(k, 8)),
            k >= 0 && h('p', { class: 'tm-hint' }, 'Colored words are among the 30 that describe this topic. They did not put the document here; its embedding did.'),
            coloredText(text, spans, {}));
    }
    const { corpus } = result();
    const K = r.topics.length;
    const start = corpus.docStart[d];
    const spans = tokenSpans(text, result().options).filter((s) => corpus.vocabulary.has(s.term)).map((s, i) => ({ ...s, topic: r.z[start + i] }));
    const mix = Array.from(r.theta.subarray(d * K, (d + 1) * K), (share, k) => ({ share, k })).sort((a, b) => b.share - a.share);
    const pick = (k) => { state.only = state.only === k ? null : k; keepScroll(render); };
    const choose = (i) => { state.word = state.word === i ? null : i; keepScroll(render); };
    return h('div', { class: 'tm-article' }, heading,
        h('p', { class: 'tm-hint' }, 'Topic mix. Click a topic to see only its words:'),
        topicBars(mix, { limit: 6, onpick: pick, pressed: state.only }),
        coloredText(text, spans, { only: state.only, onword: choose, pressed: state.word, note: spans[state.word] && explainWord(d, start + state.word, spans[state.word]) }),
        h('p', { class: 'tm-hint' }, 'Each color is a topic. Uncolored words were left out: very common, very short, or too rare. Click a colored word to see why it has its topic.'));
}

/** The numbers behind one Gibbs draw, computed from the labels at the checkpoint on show. */
function explainWord(d, index, span) {
    const r = shown();
    const { corpus, params: { alpha, beta } } = result();
    const K = r.topics.length;
    const word = corpus.wordIds[index];
    const inDoc = new Int32Array(K), ofWord = new Int32Array(K), total = new Int32Array(K);
    for (let i = 0; i < r.z.length; i++) {
        if (i === index) continue;
        total[r.z[i]]++;
        if (corpus.wordIds[i] === word) ofWord[r.z[i]]++;
        if (i >= corpus.docStart[d] && i < corpus.docStart[d + 1]) inDoc[r.z[i]]++;
    }
    const weights = Array.from(total, (n, k) => (inDoc[k] + alpha) * (ofWord[k] + beta) / (n + corpus.words.length * beta));
    const sum = weights.reduce((a, b) => a + b, 0);
    const rows = weights.map((w, k) => ({ k, p: w / sum })).sort((a, b) => b.p - a.p);
    const kept = rows.slice(0, 5);
    if (!kept.some((row) => row.k === span.topic)) kept.push(rows.find((row) => row.k === span.topic));
    return h('div', { class: 'tm-why' },
        h('strong', {}, `Why is “${corpus.words[word]}” in topic ${span.topic + 1}?`),
        h('p', {}, 'If the next sweep redrew this word now, these would be the odds:'),
        h('div', { class: 'tm-scroll' }, h('table', { class: 'tm-table' },
            h('thead', {}, h('tr', {}, h('th', { class: 'left' }, 'Topic'), h('th', {}, 'Other words here with this topic'), h('th', {}, `Other uses of “${corpus.words[word]}” with this topic`), h('th', {}, 'Chance'))),
            h('tbody', {}, kept.map(({ k, p }) => h('tr', { class: k === span.topic ? 'win' : undefined }, h('td', { class: 'left' }, topicLabel(k)), h('td', {}, inDoc[k]), h('td', {}, ofWord[k].toLocaleString()), h('td', {}, p < 0.001 ? '<0.1%' : percent(p, 1))))))),
        h('p', { class: 'tm-hint' }, `The bold row is the topic it has now. Topics that are common in this ${state.dataset.noun} and that use this word a lot win most draws, but any topic can win.`));
}

const signedBars = (rows) => {
    const largest = Math.max(...rows.map((row) => Math.abs(row.value)), 1e-12);
    return h('div', { class: 'tm-bars' }, rows.map(({ k, value }) => {
        const words = (value >= 0 ? result().dimensions[k].top : result().dimensions[k].negative).slice(0, 3).map((w) => w.word).join(', ');
        return h('div', { class: 'tm-bar', '--topic': topicColor(k), title: `${topicName(k)}, ${value >= 0 ? 'positive' : 'negative'} end: ${words}` },
            h('span', {}, `${k + 1}${value >= 0 ? '+' : '−'}: ${words}`), h('span', { class: 'tm-track' }, h('i', { '--share': Math.abs(value) / largest })), h('span', {}, decimals(value)));
    }));
};

const nearestList = (docs) => [
    h('h3', {}, `Closest ${state.dataset.noun}s`),
    h('div', { class: 'tm-bars' }, docs.map(({ doc, similarity }) => h('button', { type: 'button', class: 'tm-bar', '--topic': topicColor(0), title: docTitle(doc), onclick: () => { Object.assign(state, { doc, view: 'articles', topic: 'all', query: '', word: null, only: null }); render(); } },
        h('span', {}, docTitle(doc)), h('span', { class: 'tm-track' }, h('i', { '--share': Math.max(0, similarity) })), h('span', {}, decimals(similarity)))))
];

const analyzers = {
    async lda(text) {
        const { theta, spans, known } = await ask('lda', { text });
        if (!known) return [lead('The model knows none of these words, so it has nothing to go on. It only learned words from this collection. Try a longer English text.')];
        const checkpoints = state.results.lda.checkpoints;
        state.results.lda.current = checkpoints.length - 1; // the answer uses the finished topics
        const rows = theta.map((share, k) => ({ share, k })).sort((a, b) => b.share - a.share);
        return [topicBars(rows, { limit: 6 }), h('p', { class: 'tm-hint' }, `Based on ${known} word${known === 1 ? '' : 's'} the model knows (colored).${known < 8 ? ' That is very few, so do not trust it much.' : ''}`), coloredText(text, spans, {})];
    },
    async lsa(text) {
        const r = result();
        const { position, known, nearest } = await ask('lsa', { text, options: r.options });
        if (!known) return [lead('None of these words are in the vocabulary, so this text cannot be placed. Try a longer English text.')];
        const rows = position.slice(0, LSA_CARDS).map((value, k) => ({ value, k })).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 6);
        return [h('p', { class: 'tm-hint' }, `Based on ${known} known word${known === 1 ? '' : 's'}. Strongest dimensions:`), signedBars(rows), ...nearestList(nearest)];
    },
    async bertopic(text) {
        const { data } = await embed([text]);
        const { similarities, nearest } = await ask('bertopic', { embedding: data });
        const rows = similarities.map((share, k) => ({ share, k })).sort((a, b) => b.share - a.share).slice(0, 6);
        return [
            rows.length > 0 && h('h3', {}, 'Closest topics'),
            rows.length > 0 && h('div', { class: 'tm-bars' }, rows.map(({ k, share }) => h('div', { class: 'tm-bar', '--topic': topicColor(k), title: topicLabel(k, 8) }, h('span', {}, topicLabel(k)), h('span', { class: 'tm-track' }, h('i', { '--share': Math.max(0, share) })), h('span', {}, decimals(share))))),
            ...nearestList(nearest),
            h('p', { class: 'tm-hint' }, 'Cosine similarity: 1 means the same direction. These are not probabilities, and something is always closest, even for nonsense. Look at how high the numbers are.')
        ];
    }
};

/* ---------- Rendering ---------- */

const keepScroll = (action) => { const y = window.scrollY; const list = $('view').querySelector('.tm-list')?.scrollTop; action(); const fresh = $('view').querySelector('.tm-list'); if (fresh && list) fresh.scrollTop = list; window.scrollTo({ top: y, behavior: 'instant' }); };

function emptyView() {
    if (!state.dataset) return [lead($('dataset').value === 'custom' ? 'Paste your documents on the left, then press “Use these documents”.' : 'Loading the collection…')];
    const samples = [0.0385, 0.1458, 0.6135, 0.9048, 0.8818, 0.5].map((f) => Math.floor(f * numDocs())).filter((d, i, all) => all.indexOf(d) === i);
    return [
        h('h2', {}, `${noun(numDocs())}, no labels`),
        lead(`Here are a few. Press “Find topics” to have ${METHOD_NAMES[state.method]} sort out what the whole collection is about.`),
        h('p', { class: 'tm-toolbar' }, h('button', { type: 'button', class: 'btn btn-primary', disabled: Boolean(state.running), onclick: startRun }, 'Find topics')),
        h('div', { class: 'tm-cards' }, samples.map((d) => h('article', { class: 'tm-card', '--topic': topicColor(-1) }, state.dataset.titles && h('h3', {}, docTitle(d)), h('p', { class: 'tm-hint' }, `${state.dataset.documents[d].slice(0, 170)}${state.dataset.documents[d].length > 170 ? '…' : ''}`))))
    ];
}

function render() {
    for (const input of document.querySelectorAll('input[name="method"]')) input.checked = input.value === state.method;
    if (state.view === 'words' && state.method !== 'lsa') state.view = 'topics';
    for (const tab of document.querySelectorAll('[role="tab"]')) {
        tab.hidden = Boolean(tab.dataset.only) && tab.dataset.only !== state.method;
        tab.setAttribute('aria-selected', String(tab.dataset.view === state.view));
        tab.tabIndex = tab.dataset.view === state.view ? 0 : -1;
        if (tab.dataset.view === 'articles') tab.textContent = { snippet: 'Snippets', review: 'Reviews', document: 'Documents' }[state.dataset?.noun] ?? 'Articles';
    }
    $('view').setAttribute('aria-labelledby', `tab-${state.view}`);
    renderTimeline();
    const needsResult = !['how', 'runs'].includes(state.view);
    const content = needsResult && !(state.dataset && result()) ? emptyView() : views[state.view]();
    $('view').replaceChildren(...content.flat().filter((node) => node && typeof node !== 'function'));
    for (const draw of content) if (typeof draw === 'function') draw(); // charts need their final width
}

/* ---------- Wiring ---------- */

function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('theme-toggle').textContent = theme === 'dark' ? '\u{1F319}' : '\u2600\uFE0F';
    try { localStorage.setItem('theme', theme); } catch { /* storage is blocked: the choice lasts for this visit */ }
}
setTheme(document.documentElement.dataset.theme);
$('theme-toggle').addEventListener('click', () => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    if (state.view === 'map' && result()) render(); // canvases do not follow the style sheet
});

for (const input of document.querySelectorAll('input[name="method"]')) {
    input.addEventListener('change', () => {
        stopRun();
        stopReplay();
        Object.assign(state, { method: input.value, topic: 'all', only: null, word: null, listLimit: 60 });
        say(''); // messages belong to the previous method
        syncSettings();
        render();
    });
}
const tabs = [...document.querySelectorAll('[role="tab"]')];
const openTab = (tab) => { state.view = tab.dataset.view; render(); };
tabs.forEach((tab) => tab.addEventListener('click', () => openTab(tab)));
document.querySelector('[role="tablist"]').addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const available = tabs.filter((tab) => !tab.hidden);
    const next = available[(available.findIndex((tab) => tab.dataset.view === state.view) + step + available.length) % available.length];
    openTab(next);
    next.focus();
});

$('dataset').addEventListener('change', () => chooseDataset($('dataset').value));
$('use-custom').addEventListener('click', useCustomText);
for (const input of document.querySelectorAll('.tm-settings input')) input.addEventListener('input', syncSettings);
$('new-seed').addEventListener('click', () => { $('seed').value = Math.floor(Math.random() * 1e6); syncSettings(); });
$('reset').addEventListener('click', resetSettings);
$('run').addEventListener('click', () => {
    if (!state.running) { startRun(); return; }
    // LDA reports its topics so far when it stops; the other methods have nothing to show yet.
    if (state.running.method === 'lda' && state.running.reporting) {
        $('run').disabled = true;
        worker.postMessage({ type: 'stop' });
    } else {
        stopRun();
        say('Stopped.');
    }
});
$('scrub').addEventListener('input', () => { stopReplay(); showCheckpoint(Number($('scrub').value)); });
$('replay').addEventListener('click', replay);

let resizeTimer;
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
    if (window.innerWidth === lastWidth) return; // phones resize when the address bar hides
    lastWidth = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (state.view === 'map' && result()) render(); else renderTimeline(); }, 150);
});

chooseDataset('wikipedia');
