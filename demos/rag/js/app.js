import { chunkDocuments, chunkingStats, wordSpans } from './chunking.js';
import { DIMENSIONS, KeywordIndex, fuse, searchByMeaning, terms, textKey, unpackVectors } from './search.js';
import { buildPrompt, traceAnswer } from './prompt.js';
import { MAX_FILE_BYTES, MAX_WORDS, prepareDocuments, readFileText } from './own-text.js';
import { Models } from './models.js';
import * as presets from './presets.js';
import { ModelStatus, detectDevice } from '../../shared/js/model-loader.js';

const $ = (id) => document.getElementById(id);
const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
}

/* ---- state ---- */

const state = {
    question: presets.HANDBOOK_QUESTIONS[0],
    collection: 'handbook',
    planted: new Set(),
    setting: { ...presets.DEFAULTS },
    method: 'meaning',
    count: 3,
    generator: 'small',
    instruction: presets.GENERATORS.small.instruction
};
const documents = { handbook: [], planted: [], wikipedia: null, own: [] };
const vectors = new Map(); // key of a text -> its embedding
const loadedModels = new Set(); // 'embedder', 'small' or 'large'
let chunks = [], keywordIndex = new KeywordIndex([]), results = { meaning: null, keyword: [], hybrid: null };
let embedJob = null, embedError = '';

const models = new Models({
    embedder: new ModelStatus($('embedder-status'), { onRetry: () => embedMissing() }),
    generator: new ModelStatus($('generator-status'), { onRetry: () => generate() })
});

/* ---- built-in documents and their stored vectors ---- */

async function getFile(name, type) {
    const response = await fetch(new URL(`../data/${name}`, import.meta.url));
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return response[type]();
}

async function loadVectors(name) {
    const [keys, buffer] = await Promise.all([getFile(`${name}.keys.json`, 'json'), getFile(`${name}.vectors`, 'arrayBuffer')]);
    for (const [key, vector] of unpackVectors(keys, buffer)) vectors.set(key, vector);
}

function currentDocuments() {
    if (state.collection === 'handbook') return [...documents.handbook, ...documents.planted.filter((doc) => state.planted.has(doc.id))];
    return documents[state.collection] || [];
}

/* ---- search ---- */

/** Split the documents again and search. Call after a change to the documents or the chunk settings. */
function rebuild() {
    chunks = chunkDocuments(currentDocuments(), presets.inWords(state.setting));
    keywordIndex = new KeywordIndex(chunks);
    renderChunkStats();
    renderViewer();
    search();
}

const missingTexts = () => [...new Set([state.question, ...chunks.map((chunk) => chunk.text)])].filter((text) => text && !vectors.has(textKey(text)));

/** Search with everything that is available now. Meaning needs a vector for the question and for every chunk. */
function search() {
    embedJob?.cancel();
    embedJob = null;
    const queryVector = vectors.get(textKey(state.question));
    const ready = chunks.length > 0 && state.question && !missingTexts().length;
    const started = performance.now();
    results.keyword = state.question ? keywordIndex.search(state.question) : [];
    const keywordTime = performance.now() - started;
    results.meaning = ready ? searchByMeaning(chunks, chunks.map((chunk) => vectors.get(textKey(chunk.text))), queryVector) : null;
    const meaningTime = performance.now() - started - keywordTime;
    results.hybrid = ready ? fuse([results.meaning, results.keyword]) : null;
    $('search-stats').textContent = ready
        ? `The question was compared with all ${count(chunks.length, 'chunk')} in ${Math.max(meaningTime, 0.1).toFixed(1)} ms. With millions of chunks that is too slow, and a vector database finds the nearest ones without comparing them all.`
        : '';
    renderResults();
    scheduleAnswer();
    renderPrompt();
    if (!ready && chunks.length && state.question && loadedModels.has('embedder') && !embedError) embedMissing();
}

/** Compute the vectors that are missing. The first call downloads the embedding model, so only a button press starts it. */
async function embedMissing() {
    embedError = '';
    const texts = missingTexts();
    if (!texts.length) return search();
    embedJob?.cancel();
    $('embedder-need').hidden = true;
    const started = performance.now();
    const showProgress = (done) => {
        const seconds = Math.ceil((performance.now() - started) / 1000 / done * (texts.length - done));
        $('embedding-progress').hidden = false;
        $('embedding-text').textContent = `Embedding ${count(texts.length, 'text')} on your computer: ${done} done${done >= 10 && seconds > 1 ? `, about ${seconds} seconds left` : ''}. You can use the keyword results meanwhile.`;
        Object.assign($('embedding-bar'), { max: texts.length, value: done });
    };
    if (loadedModels.has('embedder')) showProgress(0);
    const job = models.embed(texts, (done) => { if (embedJob === job) showProgress(done); });
    embedJob = job;
    try {
        const { vectors: made, tooLong } = await job;
        loadedModels.add('embedder');
        made.forEach((vector, i) => vectors.set(textKey(texts[i]), vector));
        if (embedJob !== job) return; // something changed meanwhile, and a newer search is running
        embedJob = null;
        search();
        if (tooLong) $('search-stats').append(` ${count(tooLong, 'chunk is', 'chunks are')} longer than the 512 tokens that the embedding model reads, so only the start of ${tooLong === 1 ? 'it' : 'each'} was used.`);
    } catch (error) {
        if (embedJob !== job) return;
        embedJob = null;
        embedError = error.message;
        renderResults();
    }
}

const chosen = () => (results[state.method] || []).slice(0, state.count);

/* ---- drawing ---- */

/** The text with the question's words marked, and the part repeated from the previous chunk set apart. */
function markWords(text, words, repeated = 0) {
    const parts = [];
    const add = (piece, isMatch, start) => {
        if (!piece) return;
        const node = isMatch ? el('mark', {}, piece) : document.createTextNode(piece);
        parts.push(start < repeated ? el('span', { className: 'repeat' }, node) : node);
    };
    let last = 0;
    const plain = (from, to) => {
        const cut = Math.min(Math.max(repeated, from), to);
        add(text.slice(from, cut), false, from);
        add(text.slice(cut, to), false, cut);
    };
    for (const match of text.matchAll(/[\p{L}\p{N}]+(?:[-'’.][\p{L}\p{N}]+)*/gu)) {
        if (!words.has(match[0].toLowerCase().replace(/’/g, "'"))) continue;
        plain(last, match.index);
        add(match[0], true, match.index);
        last = match.index + match[0].length;
    }
    plain(last, text.length);
    return parts;
}

function resultItem({ chunk, score, parts }, rank, format, words) {
    const planted = documents.planted.includes(chunk.doc);
    return el('li', { className: `chunk${planted ? ' bad' : ''}` },
        el('div', { className: 'chunk-head' }, el('span', {}, `${rank}. ${chunk.doc.title}`), el('span', { className: 'chunk-score' }, format(score))),
        el('p', {}, ...markWords(chunk.text, words)),
        parts && el('small', {}, `Score: ${parts.map((part) => `“${part.term}” ${part.score.toFixed(1)}`).join(' + ')}`),
        planted && el('small', { className: 'source' }, chunk.doc.source),
        el('button', { type: 'button', className: 'link-button', onclick: () => showInDocument(chunk) }, 'Show in the document'));
}

function renderResults() {
    const words = new Set(terms(state.question));
    const { meaning, keyword, hybrid } = results;

    $('meaning-results').replaceChildren(...(meaning || []).slice(0, state.count).map((result, i) =>
        resultItem(result, i + 1, (score) => `similarity ${score.toFixed(2)}`, words)));
    $('keyword-results').replaceChildren(...(keyword.length
        ? keyword.slice(0, state.count).map((result, i) => resultItem(result, i + 1, (score) => `BM25 ${score.toFixed(1)}`, words))
        : [el('li', { className: 'chunk' }, chunks.length && state.question ? 'No chunk contains a word from the question.' : 'Nothing to search yet.')]));
    $('hybrid-results').replaceChildren(...(hybrid || []).slice(0, state.count).map((result, i) =>
        resultItem(result, i + 1, (score) => `score ${score.toFixed(4)}`, words)));
    $('hybrid-box').hidden = state.method !== 'hybrid';
    if (state.method === 'hybrid' && !hybrid) $('hybrid-results').append(el('li', { className: 'chunk' }, 'This needs the search by meaning first.'));
    $('meaning-column').classList.toggle('chosen', state.method === 'meaning');
    $('keyword-column').classList.toggle('chosen', state.method === 'keyword');

    if (!embedJob) $('embedding-progress').hidden = true;
    const needed = !meaning && chunks.length > 0 && state.question && !embedJob && (!loadedModels.has('embedder') || embedError)
        && $('embedder-status').dataset.state !== 'error'; // the status line then explains, and has its own button
    $('embedder-need').hidden = !needed;
    if (needed) {
        const newChunks = missingTexts().filter((text) => text !== state.question).length;
        $('embedder-reason').textContent = embedError ? `The embedding step failed: ${embedError}`
            : `${newChunks ? `${count(newChunks, 'chunk is', 'chunks are')} new` : 'This question is new'}, so the embedding model has to turn ${newChunks > 1 ? 'them' : 'it'} into numbers first. Until then, use the keyword results.`;
        $('embedder-load').textContent = loadedModels.has('embedder') ? 'Try again' : 'Download the embedding model (23 MB)';
    }
    renderSpread();
    renderFlow();
}

/** Every chunk's similarity on one line, so that "best" can be compared with the rest. */
function renderSpread() {
    const { meaning } = results;
    $('spread').hidden = !meaning;
    if (!meaning) return;
    const low = Math.min(0, Math.floor(meaning.at(-1).score * 10) / 10);
    const x = (score) => ((score - low) / (1 - low) * 1000).toFixed(1);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 1000 44');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Similarity of all ${meaning.length} chunks, from ${meaning.at(-1).score.toFixed(2)} to ${meaning[0].score.toFixed(2)}`);
    const line = (className, x1, x2, y1, y2) => {
        const node = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        for (const [name, value] of Object.entries({ class: className, x1, x2, y1, y2 })) node.setAttribute(name, value);
        svg.append(node);
    };
    line('axis', 0, 1000, 42, 42);
    for (let i = meaning.length - 1; i >= 0; i--) {
        const at = x(meaning[i].score);
        line(i < state.count ? 'found' : 'other', at, at, i < state.count ? 4 : 18, 41);
    }
    $('spread').replaceChildren(svg,
        el('div', { className: 'ends' }, el('span', {}, low.toFixed(1)), el('span', {}, '1.0')),
        el('figcaption', {}, `One line for each chunk, placed by its similarity. The top ${state.count} are orange. Is there a gap between them and the rest?`));
}

function renderChunkStats() {
    const stats = chunkingStats(chunks);
    const documentCount = currentDocuments().length;
    $('chunk-stats').textContent = stats
        ? `${count(documentCount, 'document')} → ${count(stats.totalChunks, 'chunk')}, ${stats.minChunkLength} to ${stats.maxChunkLength} words long (average ${Math.round(stats.avgChunkLength)}). Each chunk becomes one list of ${DIMENSIONS} numbers.`
        : state.collection === 'own' ? 'No documents yet. Paste some text above.' : 'Loading the documents…';
    $('strategy-note').textContent = {
        fixed: 'The cut can fall in the middle of a sentence. With overlap, each chunk repeats the end of the one before, so a sentence that is cut in one chunk may be whole in the next. Real systems often use chunks of 256 to 512 tokens (about 200 to 400 words); these documents are short, so smaller chunks show the effect better.',
        sentence: 'No sentence is cut in half, but a sentence such as “It costs 12 dollars” may still be separated from the sentence that says what “it” is.',
        paragraph: 'Paragraphs follow the author’s own idea of what belongs together. Their lengths vary. A paragraph over 320 words is split.'
    }[state.setting.strategy];
}

function renderViewer(selected = $('viewer-document').value) {
    const docs = currentDocuments();
    $('viewer').hidden = !docs.length;
    if (!docs.length) return;
    const doc = docs.find(({ id }) => id === selected) || docs[0];
    $('viewer-document').replaceChildren(...docs.map(({ id, title }) => new Option(title, id, false, id === doc.id)));
    $('viewer-source').replaceChildren(doc.url
        ? el('a', { href: doc.url, target: '_blank', rel: 'noopener' }, 'Read the article on Wikipedia') : `Source: ${doc.source}`);
    let previousEnd = 0;
    $('viewer-chunks').replaceChildren(...chunks.filter((chunk) => chunk.doc === doc).map((chunk) => {
        const repeated = Math.max(0, previousEnd - chunk.start);
        previousEnd = chunk.end;
        const node = el('li', { className: 'chunk' },
            el('div', { className: 'chunk-head' }, el('span', {}, `Chunk ${chunk.index + 1}`), el('span', { className: 'chunk-score' }, count(chunk.wordCount, 'word'))),
            el('p', {}, ...markWords(chunk.text, new Set(), repeated)),
            repeated ? el('small', {}, 'Dotted underline: repeated from the chunk before.') : null);
        node.dataset.chunk = chunk.id;
        node.tabIndex = -1;
        return node;
    }));
}

function showInDocument(chunk) {
    $('viewer').open = true;
    renderViewer(chunk.doc.id);
    const node = $('viewer-chunks').querySelector(`[data-chunk="${chunk.id}"]`);
    node.classList.add('found');
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'center' });
}

/* ---- the prompt ---- */

let received = null; // what the model really got, once it has answered

function renderPrompt() {
    const passages = chosen();
    const waiting = !results[state.method];
    if (!state.question) $('prompt').textContent = 'Ask a question first.';
    else if (waiting) $('prompt').textContent = 'The prompt appears here when the search is done.';
    else $('prompt').textContent = received?.prompt ?? buildPrompt(state.question, passages.map(({ chunk }) => chunk.text), state.instruction);
    if (!state.question || waiting) $('prompt-stats').textContent = '';
    else if (!passages.length) $('prompt-stats').textContent = 'Nothing was retrieved, so the prompt is only the question.';
    else if (received) {
        const limit = presets.GENERATORS[state.generator].contextTokens;
        const left = passages.length - received.used;
        $('prompt-stats').textContent = `This is exactly what the model received: ${received.tokens} tokens.`
            + (left ? ` This page sends at most ${limit} tokens to this model, so the last ${count(left, 'chunk')} did not fit and ${left === 1 ? 'was' : 'were'} left out.` : '')
            + (received.shortened ? ' The first chunk was too long and was cut short.' : '');
    } else $('prompt-stats').textContent = `${count(wordSpans($('prompt').textContent).length, 'word')}. The model has not read it yet.`;
    renderFlow();
}

function renderFlow() {
    const ready = results[state.method];
    $('flow-query').textContent = state.question ? count(wordSpans(state.question).length, 'word') : 'no question yet';
    $('flow-embed').textContent = `${count(chunks.length, 'chunk')} × ${DIMENSIONS} numbers`;
    $('flow-retrieve').textContent = ready ? `top ${chosen().length} by ${state.method === 'hybrid' ? 'both' : state.method}` : 'waiting';
    $('flow-augment').textContent = ready && state.question ? (received ? `${received.tokens} tokens` : 'prompt is ready') : 'waiting';
    $('flow-generate').textContent = loadedModels.has(state.generator) ? (received ? 'answered' : 'waiting') : 'model not loaded';
}

/* ---- answers ---- */

const NEEDS_SEARCH = 'The search by meaning has to finish first. Download the embedding model in step 3, or choose “Best by keyword”.';
let answering = false, answerAgain = false, answerTimer = null;

/** Once a model has been loaded, answers follow every change. Several quick changes give one answer. */
function scheduleAnswer() {
    received = null;
    clearTimeout(answerTimer);
    if (!loadedModels.has(state.generator)) {
        $('answers').hidden = true;
        $('answer-stats').textContent = '';
        return;
    }
    if (!results[state.method]) return showNoAnswer(NEEDS_SEARCH);
    $('answer-with').classList.add('busy');
    $('answer-without').classList.add('busy');
    answerTimer = setTimeout(generate, 150);
}

async function generate() {
    if (answering) { answerAgain = true; return; }
    if (!state.question) return showNoAnswer('Ask a question first.');
    if (!results[state.method]) return showNoAnswer(NEEDS_SEARCH);
    answering = true;
    answerAgain = false;
    $('generator-load').disabled = true;
    const request = {
        model: state.generator, question: state.question, instruction: state.instruction,
        passages: chosen().map(({ chunk }) => chunk.text)
    };
    const titles = chosen().map(({ chunk }) => chunk.doc.title);
    const shown = JSON.stringify(request);
    const isCurrent = () => shown === JSON.stringify({
        model: state.generator, question: state.question, instruction: state.instruction, passages: chosen().map(({ chunk }) => chunk.text)
    });
    try {
        const withPassages = await models.answer(request);
        const without = request.passages.length ? await models.answer({ ...request, passages: [] }) : withPassages;
        loadedModels.delete('small');
        loadedModels.delete('large');
        loadedModels.add(request.model); // only one answer model is kept in memory
        renderGeneratorChoice();
        if (isCurrent()) {
            received = withPassages;
            renderPrompt();
            // Trace only what the model read: a passage that was cut short counts in its short form.
            renderAnswer(withPassages, without, withPassages.shortened ? [withPassages.passage] : request.passages, titles);
        } else answerAgain = true;
    } catch (error) {
        loadedModels.delete(request.model);
        renderGeneratorChoice();
        $('answers').hidden = true;
        // A failed download is explained by the status line. Anything else, such as too little memory, is explained here.
        if ($('generator-status').dataset.state !== 'error') {
            $('answer-stats').textContent = `The model could not answer: ${error.message} Press the button to try again.`;
        }
        console.error(error);
    } finally {
        answering = false;
        $('generator-load').disabled = false;
        renderFlow();
        if (answerAgain && loadedModels.has(state.generator)) scheduleAnswer();
    }
}

function showNoAnswer(message) {
    $('answers').hidden = true;
    $('answer-stats').textContent = message;
}

const orEmpty = ({ answer }) => answer || '(The model stopped without writing anything.)';

function renderAnswer(withPassages, without, passages, titles) {
    $('answers').hidden = false;
    for (const id of ['answer-with', 'answer-without']) $(id).classList.remove('busy');
    $('answer-with').textContent = orEmpty(withPassages) + (withPassages.cutOff ? ' […]' : '');
    $('answer-without').textContent = orEmpty(without) + (without.cutOff ? ' […]' : '');
    $('answer-stats').textContent = `The answer with retrieval took ${(withPassages.milliseconds / 1000).toFixed(1)} seconds. The model always picks its most likely next word, so the same prompt gives the same answer.`
        + (withPassages.cutOff || without.cutOff ? ' […] marks an answer that was stopped after 80 tokens.' : '');
    renderTrace(withPassages, passages, titles);
}

function renderTrace({ answer, used }, passages, titles) {
    if (!used) {
        $('trace').replaceChildren(el('p', { className: 'note' }, 'Nothing was retrieved, so the model received only the question, as on the other side.'));
        return;
    }
    const rows = traceAnswer(answer.replace(/^Answer:\s*/i, ''), passages.slice(0, used)).filter(({ words }) => words.length).map(({ text, words, best, missing }) => {
        const node = el('div', { className: `trace${missing.length ? ' weak' : ''}` }, el('p', {}, el('strong', {}, text)));
        if (best) {
            const shared = new Set(best.shared);
            node.append(el('p', {}, `Closest sentence, from chunk ${best.passage + 1} (${titles[best.passage]}):`),
                el('blockquote', {}, best.sentence.replace(/\s+/g, ' ')),
                el('p', {}, `They share ${shared.size} of the answer’s ${count(words.length, 'content word')}.`));
        }
        if (missing.length) node.append(el('p', {}, `In none of the retrieved chunks: ${missing.map((word) => `“${word}”`).join(', ')}.`));
        return node;
    });
    $('trace').replaceChildren(...(rows.length ? rows : [el('p', { className: 'note' }, 'This answer makes no claim that can be compared with the chunks.')]),
        el('p', { className: 'note' }, 'This check compares words, not meaning. An answer can share every word with its source and still say the opposite, so read the source sentence.'));
}

/* ---- controls ---- */

const setRadio = (name, value) => { for (const input of document.getElementsByName(name)) input.checked = input.value === value; };

function renderGeneratorChoice() {
    const choice = presets.GENERATORS[state.generator];
    $('generator-load').hidden = loadedModels.has(state.generator);
    $('generator-load').textContent = `Download ${choice.name.split(' (')[0]} (${choice.megabytes} MB) and answer`;
    $('generator-note').textContent = state.generator === 'small'
        ? 'A small model from the FLAN-T5 family, tuned to follow instructions. It runs on your processor. It is good at copying facts from a passage and weak at everything else.'
        : 'About six times the download and eight times the size. It writes more freely and follows instructions better, including instructions that it should not follow.';
}

/** Show the state in the controls after an experiment has changed it. */
function syncControls() {
    $('question').value = state.question;
    setRadio('collection', state.collection);
    setRadio('method', state.method);
    for (const input of document.getElementsByName('planted')) input.checked = state.planted.has(input.value);
    $('strategy').value = state.setting.strategy;
    $('size').value = state.setting.size;
    $('sentences').value = state.setting.sentences;
    renderOverlaps();
    $('count').value = state.count;
    for (const label of document.querySelectorAll('[data-for]')) label.hidden = label.dataset.for !== state.setting.strategy;
    for (const name of ['handbook', 'wikipedia', 'own']) $(`about-${name}`).hidden = state.collection !== name;
    $('experiments-box').hidden = state.collection !== 'handbook';
    renderExamples();
}

function renderOverlaps() {
    const { size, overlap } = state.setting;
    $('overlap').replaceChildren(...presets.OVERLAPS.map((share) =>
        new Option(share ? `${Math.round(size * share)} words (${share * 100}%)` : 'none', share, false, share === overlap)));
}

function renderExamples() {
    const questions = { handbook: presets.HANDBOOK_QUESTIONS, wikipedia: presets.WIKIPEDIA_QUESTIONS, own: [] }[state.collection];
    $('examples').replaceChildren(...questions.map((question) => {
        const button = el('button', { type: 'button', className: 'chip', onclick: () => ask(question) }, question);
        button.setAttribute('aria-pressed', String(question === state.question && !activeExperiment));
        return button;
    }));
    for (const button of $('experiments').children) button.setAttribute('aria-pressed', String(button.textContent === activeExperiment?.name));
}

let activeExperiment = null;

function ask(question) {
    question = question.trim();
    $('question-message').textContent = question ? '' : 'Type a question first.';
    if (!question) return;
    endExperiment();
    state.question = question;
    embedError = '';
    syncControls();
    search();
}

function endExperiment() {
    activeExperiment = null;
    $('look').hidden = true;
}

function runExperiment(experiment) {
    activeExperiment = experiment;
    Object.assign(state, { question: experiment.question, method: experiment.method, collection: 'handbook', count: 3,
        setting: { ...presets.DEFAULTS, ...experiment.setting }, planted: new Set(experiment.planted) });
    embedError = '';
    $('question-message').textContent = '';
    $('look').hidden = false;
    $('look').replaceChildren(el('strong', {}, `What to look at: ${experiment.name.toLowerCase()}`), experiment.look);
    syncControls();
    rebuild();
}

async function chooseCollection(collection) {
    state.collection = collection;
    state.setting = { ...(collection === 'wikipedia' ? presets.WIKIPEDIA_DEFAULTS : presets.DEFAULTS) };
    endExperiment();
    embedError = '';
    const examples = { handbook: presets.HANDBOOK_QUESTIONS, wikipedia: presets.WIKIPEDIA_QUESTIONS }[collection];
    state.question = examples ? examples[0] : '';
    $('question-message').textContent = '';
    syncControls();
    rebuild();
    if (collection === 'wikipedia' && !documents.wikipedia) {
        try {
            const [articles] = await Promise.all([getFile('wikipedia-60.json', 'json'), loadVectors('wikipedia-60')]);
            documents.wikipedia = articles;
        } catch (error) {
            if (state.collection === 'wikipedia') $('chunk-stats').textContent = 'The articles could not be loaded. Check your connection, then choose them again.';
            console.error(error);
            return;
        }
        if (state.collection === 'wikipedia') rebuild();
    }
}

function useOwn(items) {
    const { documents: own, words, cut } = prepareDocuments(items);
    if (!own.length) {
        $('own-message').textContent = 'There are no words in that text.';
        return;
    }
    documents.own = own;
    embedError = '';
    $('own-message').textContent = `Using ${count(own.length, 'document')} with ${count(words, 'word')}.`
        + (cut ? ` That was more than ${MAX_WORDS.toLocaleString('en-US')} words, so the rest was left out to keep the page quick.` : '')
        + (state.question ? '' : ' Now ask a question about it in step 1.');
    rebuild();
}

async function openFiles(files) {
    const items = [];
    const problems = [];
    for (const file of files) {
        if (file.size > MAX_FILE_BYTES) { problems.push(`${file.name} is larger than 5 MB and was skipped.`); continue; }
        try {
            const text = await file.text();
            if (/\0/.test(text.slice(0, 5000))) throw new Error(`${file.name} is not a text file.`);
            items.push(...readFileText(file.name, text));
        } catch (error) { problems.push(error.message); }
    }
    if (items.length) useOwn(items);
    else $('own-message').textContent = '';
    if (problems.length) $('own-message').append(` ${problems.join(' ')}`);
}

function connectControls() {
    $('size').append(...presets.SIZES.map((size) => new Option(`${size} words`, size)));
    $('sentences').append(...presets.SENTENCES.map((n) => new Option(n, n)));
    $('experiments').append(...presets.EXPERIMENTS.map((experiment) =>
        el('button', { type: 'button', className: 'chip', onclick: () => runExperiment(experiment) }, experiment.name)));

    $('question-form').addEventListener('submit', (event) => { event.preventDefault(); ask($('question').value); });
    for (const input of document.getElementsByName('collection')) input.addEventListener('change', () => chooseCollection(input.value));
    for (const input of document.getElementsByName('planted')) {
        input.addEventListener('change', () => { state.planted[input.checked ? 'add' : 'delete'](input.value); rebuild(); });
    }
    for (const id of ['strategy', 'size', 'overlap', 'sentences']) {
        $(id).addEventListener('change', ({ target }) => {
            state.setting[id] = id === 'strategy' ? target.value : Number(target.value);
            embedError = '';
            syncControls();
            rebuild();
        });
    }
    for (const input of document.getElementsByName('method')) {
        input.addEventListener('change', () => { state.method = input.value; renderResults(); scheduleAnswer(); renderPrompt(); });
    }
    $('count').addEventListener('change', ({ target }) => { state.count = Number(target.value); renderResults(); scheduleAnswer(); renderPrompt(); });
    $('viewer-document').addEventListener('change', () => renderViewer());

    $('instruction').value = state.instruction;
    const setInstruction = (text) => { state.instruction = text; scheduleAnswer(); renderPrompt(); };
    $('instruction').addEventListener('change', ({ target }) => setInstruction(target.value));
    $('instruction-reset').addEventListener('click', () => {
        $('instruction').value = presets.GENERATORS[state.generator].instruction;
        setInstruction($('instruction').value);
    });

    $('embedder-load').addEventListener('click', () => embedMissing());
    $('generator-load').addEventListener('click', () => generate());
    for (const input of document.getElementsByName('generator')) {
        input.addEventListener('change', () => {
            const unchanged = state.instruction === presets.GENERATORS[state.generator].instruction;
            state.generator = input.value;
            if (unchanged) $('instruction').value = state.instruction = presets.GENERATORS[input.value].instruction;
            $('generator-status').replaceChildren();
            renderGeneratorChoice();
            scheduleAnswer();
            renderPrompt();
        });
    }

    $('own-use').addEventListener('click', () => useOwn([{ title: 'Pasted text', content: $('own-text').value }]));
    $('own-files').addEventListener('change', async ({ target }) => { await openFiles([...target.files]); target.value = ''; });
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

connectControls();
renderGeneratorChoice();
syncControls();

try {
    [documents.handbook, documents.planted] = await Promise.all([getFile('handbook.json', 'json'), getFile('planted.json', 'json'), loadVectors('handbook')]);
    if (state.collection === 'handbook') rebuild();
} catch (error) {
    $('chunk-stats').textContent = 'The documents could not be loaded. Check your connection, then reload the page.';
    console.error(error);
}

if (await detectDevice() === 'wasm') {
    const large = document.querySelector('[name="generator"][value="large"]');
    large.disabled = true;
    large.parentElement.append(' (this browser has no suitable GPU)');
}
