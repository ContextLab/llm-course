/** The page: search, quality, limits and speed. The computing is in the other modules. */
import { detectDevice, loadPipeline, ModelStatus } from '../../shared/js/model-loader.js';
import { articleLink } from '../../topic-modeling/data/sample-docs.js';
import { ALL_QUERIES, LABELED, PAIRS, PRESETS, TYPES } from '../data/queries.js';
import { ARTICLES_URL, Collection, MAX_OWN, MAX_OWN_LENGTH, parseDocuments, splitDocuments, prepareArticles, prepareQueryVectors, QUERY_VECTORS_URL, VECTORS_URL } from './collection.js';
import { average, ENGINES, fusionEffect, judge, mrrDifference, thresholdEffect } from './quality.js';
import { cosine, rankByMeaning, RRF_DEPTH, RRF_K, unit } from './ranking.js';

const MODEL = 'Xenova/all-MiniLM-L6-v2';
const MODEL_LABEL = 'MiniLM (the meaning model)';
const NAMES = { keyword: 'Keyword search', meaning: 'Semantic search', combined: 'Hybrid search' };

const $ = (id) => document.getElementById(id);
/** Build an element. Strings become text, never HTML. */
function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
        if (name in node) node[name] = value; else node.setAttribute(name, value);
    }
    node.append(...children.filter((child) => child !== null && child !== undefined));
    return node;
}
const count = (n) => n.toLocaleString('en-US');
const plural = (n, noun) => `${count(n)} ${noun}${n === 1 ? '' : 's'}`;
const percent = (x) => `${Math.round(100 * x)}%`;
/** The model does not see upper case, so queries that differ only in case share a vector and labels. */
const keyOf = (query) => query.trim().replace(/\s+/g, ' ').toLowerCase();

const state = {
    wiki: null, own: null, all: null, scope: 'all', // collections
    vectors: new Map(), // query -> vector
    prepared: new Set(ALL_QUERIES.map(keyOf)),
    judgments: new Map(LABELED.map((q) => [keyOf(q.query), new Set(q.relevant)])), // query -> keys of relevant articles
    model: null, loading: false,
    query: '', result: null, run: 0
};
const active = () => (state.own ? state[state.scope] : state.wiki);
const settings = () => ({ topK: +$('top-k').value, threshold: +$('threshold').value || -1 });

/* ---------- Theme and tabs ---------- */

function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('theme-toggle').textContent = theme === 'dark' ? '\u{1F319}' : '\u2600\uFE0F';
    try { localStorage.setItem('theme', theme); } catch { /* storage is blocked: the choice lasts for this visit */ }
}
setTheme(document.documentElement.dataset.theme);
$('theme-toggle').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));

const tabs = [...document.querySelectorAll('[role="tab"]')];
function openTab(name, focus = false) {
    for (const tab of tabs) {
        const on = tab.id === `tab-${name}`;
        tab.setAttribute('aria-selected', on);
        tab.tabIndex = on ? 0 : -1;
        if (on && focus) tab.focus();
        $(tab.getAttribute('aria-controls')).hidden = !on;
    }
    if (!state.wiki) return;
    if (name === 'quality') renderQuality();
    if (name === 'limits' && !$('pair-result').hasChildNodes()) comparePair(PAIRS[0].a, PAIRS[0].b);
    if (name === 'speed') startSpeed();
}
tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => openTab(tab.id.slice(4)));
    tab.addEventListener('keydown', (event) => {
        const to = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
        if (to === undefined) return;
        event.preventDefault();
        openTab(tabs[to].id.slice(4), true);
    });
});

/* ---------- The meaning model ---------- */

const status = new ModelStatus($('model-status'), { onRetry: () => loadModel() });
detectDevice().then((device) => { $('model-size').textContent = device === 'webgpu' ? '46 MB' : '23 MB'; });

/** @param {HTMLElement} after where to show the progress */
async function loadModel(after = $('need-model')) {
    after.after($('model-status'));
    if (state.loading) return;
    state.loading = true;
    refresh();
    try {
        state.model = await loadPipeline('feature-extraction', MODEL, { label: MODEL_LABEL, status });
        await embedOwnDocuments();
        state.loading = false;
        if (state.query) await search(state.query);
    } catch (error) {
        console.error(error); // the status line has told the visitor
        state.loading = false;
        refresh(); // offers the download again
    }
}
$('load-model').addEventListener('click', () => loadModel());

async function embed(texts) {
    const output = await state.model(texts, { pooling: 'mean', normalize: true });
    const rows = output.tolist().map(unit);
    output.dispose?.();
    return rows;
}

/** The query's vector: prepared, remembered or computed now. Null when it needs a model that is not loaded. */
async function vectorFor(query) {
    const key = keyOf(query);
    if (!state.vectors.has(key)) {
        if (!state.model) return null;
        state.vectors.set(key, (await embed([key]))[0]);
    }
    return state.vectors.get(key);
}

/* ---------- Searching ---------- */

function showPresets() {
    for (const { group, queries } of PRESETS) {
        $('presets').append(el('div', {}, el('span', {}, `${group}:`), ...queries.map((query) =>
            el('button', { type: 'button', className: 'ss-chip', onclick: () => search(query) }, query))));
    }
    for (const pair of PAIRS) {
        const button = el('button', { type: 'button', className: 'ss-chip', onclick: () => comparePair(pair.a, pair.b) }, `${pair.a} / ${pair.b}`);
        $('pair-presets').append(el('div', {}, el('span', {}, `${pair.name}:`), button));
    }
}

const message = (text, kind = '') => { $('page-message').textContent = text; $('page-message').dataset.kind = kind; };

async function search(query) {
    query = query.trim();
    $('query').value = query;
    if (!query) {
        message('Type something to search for, or pick an example.');
        $('query').focus();
        return;
    }
    state.query = query;
    if (!state.wiki) return; // runs as soon as the articles are there
    message('');
    const run = ++state.run;
    state.result = active().search(query, state.vectors.get(keyOf(query)), settings());
    renderResults(); // keyword results do not wait for the model
    if ($('results').getBoundingClientRect().top > innerHeight * 0.6) $('search-form').scrollIntoView();
    if (state.result.meaning || !state.model) return;
    try {
        const vector = await vectorFor(query);
        if (run !== state.run) return; // a newer search has started
        state.result = active().search(query, vector, settings());
        renderResults();
    } catch (error) {
        console.error(error);
        if (run === state.run) message(`Semantic search failed on this query: ${error.message}`, 'error');
    }
}
/** Same query, new settings. */
function refresh() {
    if (!state.query || !state.wiki) return;
    state.result = active().search(state.query, state.vectors.get(keyOf(state.query)), settings());
    renderResults();
}

$('search-form').addEventListener('submit', (event) => { event.preventDefault(); search($('query').value); });
$('top-k').addEventListener('change', refresh);
for (const id of ['k1', 'b']) {
    const update = () => {
        $(`${id}-value`).textContent = $(id).value;
        for (const collection of [state.wiki, state.own, state.all]) if (collection) collection.bm25[id] = +$(id).value;
    };
    update();
    $(id).addEventListener('input', () => { update(); refresh(); });
}
const showThreshold = () => { $('threshold-value').textContent = +$('threshold').value ? (+$('threshold').value).toFixed(2) : 'off'; };
showThreshold();
$('threshold').addEventListener('input', () => { showThreshold(); refresh(); });

/* ---------- Results ---------- */

/** About 200 characters around the query word that earned the most points, or the start of the text. */
function snippet(doc, query, bm25, index) {
    const top = bm25.explain(query, index).filter((t) => t.count).sort((a, b) => b.contribution - a.contribution)[0];
    const telling = top && top.idf > 1.5; // not worth scrolling to a “the”
    let start = 0;
    if (telling) {
        const words = [...doc.text.matchAll(/[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*/gu)];
        const hit = words.findIndex((w) => bm25.tokenize(w[0])[0] === top.term);
        if (hit > 0 && words[hit].index > 120) start = words[Math.max(0, hit - 10)].index;
    }
    const text = doc.text.slice(start, start + 220);
    const cut = start + 220 < doc.text.length ? text.replace(/\s+\S*$/, '') : text;
    return `${start ? '… ' : ''}${bm25.highlightTerms(cut, query)}${start + 220 < doc.text.length ? ' …' : ''}`;
}

function whyKeyword(index, bm25) {
    const terms = bm25.explain(state.query, index).sort((a, b) => b.contribution - a.contribution);
    const total = terms.reduce((sum, t) => sum + t.contribution, 0);
    const words = bm25.docLengths[index];
    return [
        el('p', {}, 'Points for a word = rarity × repeats:'),
        el('div', { className: 'ss-scroll' }, el('table', {},
            el('thead', {}, el('tr', {}, ...['Word', 'Texts with it', 'Rarity', 'Times here', 'Repeats', 'Points'].map((h) => el('th', { scope: 'col' }, h)))),
            el('tbody', {}, ...terms.map((t) => el('tr', {},
                el('td', {}, t.timesInQuery > 1 ? `${t.term} (×${t.timesInQuery} in query)` : t.term),
                el('td', {}, count(t.docsWithTerm)), el('td', {}, t.idf.toFixed(2)), el('td', {}, String(t.count)),
                el('td', {}, t.saturation.toFixed(2)), el('td', {}, t.contribution.toFixed(2)))),
            el('tr', { className: 'total' }, el('th', { scope: 'row' }, 'Score'), el('td', { colSpan: 5 }, total.toFixed(2)))))),
        el('p', {}, `Rarity is the inverse document frequency (IDF): a word in few texts says more. Repeats level off: they can never reach ${(bm25.k1 + 1).toFixed(1)}. This text has ${count(words)} words (average ${Math.round(bm25.avgDocLength)}), which ${bm25.b === 0 ? 'does not matter while b is 0' : words > bm25.avgDocLength ? 'lowers its points' : 'raises its points'}.`)
    ];
}

function whyMeaning(index, score, bm25) {
    const shared = bm25.explain(state.query, index).filter((t) => t.count).map((t) => t.term);
    const place = state.result.all.findIndex((r) => r.index === index) + 1;
    return [
        el('p', {}, `Cosine similarity ${score.toFixed(3)}: how closely the query's 384 numbers point the same way as this text's. Place ${count(place)} of ${count(state.result.all.length)}.`),
        el('p', {}, `Query words in this text: ${shared.length ? shared.join(', ') : 'none'}.`),
        el('p', {}, 'Unlike a BM25 score, this one cannot be split into points per word.')
    ];
}

function whyCombined(ranks) {
    const part = (name, rank) => (rank ? `${name} place ${rank} gives 1 ÷ (${RRF_K} + ${rank}) = ${(1 / (RRF_K + rank)).toFixed(4)}` : `${name}: not in the first ${RRF_DEPTH}, so 0`);
    return [el('p', {}, `${part('Keyword', ranks[0])}. ${part('Meaning', ranks[1])}.`), el('p', {}, 'Being on both lists usually beats being first on one.')];
}

function renderResults() {
    const { result, query } = state;
    const collection = active();
    const { docs, bm25 } = collection;
    const { topK, threshold } = settings();
    const key = keyOf(query);
    const labels = LABELED.find((q) => keyOf(q.query) === key);
    $('results').hidden = false;
    $('results-title').textContent = `Results for “${query}”`;
    $('judge-note').textContent = labels
        ? (labels.relevant.length
            ? 'This is one of the labeled queries: the articles already ticked were judged relevant beforehand. Change a tick if you disagree.'
            : 'This is one of the labeled queries, and no article answers it. Everything below is wrong.')
        : 'Tick the results that really are relevant to see precision and reciprocal rank.';

    const ranks = Object.fromEntries(ENGINES.map((e) => [e, new Map((result[e] || []).map((r, i) => [r.index, i + 1]))]));
    const relevant = new Set([...(state.judgments.get(key) || [])].map((k) => collection.indexOf.get(k)).filter((i) => i !== undefined));

    for (const engine of ENGINES) {
        const ranking = result[engine];
        const shown = (ranking || []).slice(0, topK);
        const top = engine === 'meaning' ? 1 : ranking?.[0]?.score;
        $(`list-${engine}`).replaceChildren(...shown.map(({ index, score, ranks: places }, i) => {
            const doc = docs[index], link = doc.own ? null : articleLink(doc.key);
            const title = doc.own ? el('span', {}, doc.title, ' ', el('span', { className: 'ss-tag' }, 'yours'))
                : link ? el('a', { href: link, target: '_blank', rel: 'noopener' }, doc.title)
            : el('span', { title: 'Wikipedia has since deleted this article.' }, doc.title);
            const place = (other) => (ranks[other].has(index) ? `place ${count(ranks[other].get(index))}` : other === 'keyword' ? 'no match' : doc.vector ? 'hidden' : 'not read yet');
            const elsewhere = engine === 'combined' ? `Keyword: ${place('keyword')} · Meaning: ${place('meaning')}`
                : engine === 'meaning' ? `Keyword: ${place('keyword')}` : result.meaning ? `Meaning: ${place('meaning')}` : '';
            const box = el('input', { type: 'checkbox', checked: relevant.has(index), onchange: (e) => mark(doc.key, e.target.checked, engine, i) });
            const why = el('details', { className: 'ss-why' }, el('summary', {}, 'Why this score?'));
            why.addEventListener('toggle', () => {
                if (why.open && why.childElementCount === 1) why.append(...(engine === 'keyword' ? whyKeyword(index, bm25) : engine === 'meaning' ? whyMeaning(index, score, bm25) : whyCombined(places)));
            });
            const bar = el('div', { className: 'ss-bar' }, el('i'));
            bar.firstChild.style.width = percent(Math.max(0, score / top));
            const text = el('div', { className: 'ss-snippet' });
            text.innerHTML = snippet(doc, query, bm25, index); // highlightTerms escapes the text
            return el('li', { className: relevant.has(index) ? 'ss-relevant' : '' },
                el('div', { className: 'ss-title' }, el('span', {}, `${i + 1}. `, title), el('b', {}, score.toFixed(engine === 'keyword' ? 1 : engine === 'meaning' ? 2 : 4))),
                bar, text, el('div', { className: 'ss-foot' }, el('span', {}, elsewhere), el('label', {}, box, ' Relevant')), why);
        }));

        let metrics = '';
        if (ranking && relevant.size) {
            const cell = judge({ keyword: [], meaning: [], combined: [], [engine]: ranking }, relevant, topK)[engine];
            metrics = `${Math.round(cell.precision * topK)} of ${topK} places relevant (precision ${percent(cell.precision)}). ${cell.reciprocalRank ? `First relevant at place ${cell.place} (reciprocal rank 1 ÷ ${cell.place} = ${cell.reciprocalRank.toFixed(2)}).` : 'None in the first 10 (reciprocal rank 0).'}`;
        }
        $(`metrics-${engine}`).textContent = metrics;
    }

    const words = [...new Set(bm25.tokenize(query))];
    const missing = words.filter((w) => !bm25.postings.has(w));
    const nouns = state.own && state.scope === 'own' ? (docs.length === 1 ? 'document' : 'documents') : state.own ? 'texts' : 'articles';
    $('note-keyword').textContent = !words.length ? 'There are no letters or digits to look for.'
        : result.keyword.length === 0 ? `Nothing found. No text contains ${words.length === 1 ? `the word “${words[0]}”` : 'any of these words'}. A different ending already counts as a different word.`
        : `${count(result.keyword.length)} of ${count(docs.length)} ${nouns} contain${result.keyword.length === 1 ? 's' : ''} at least one of your words.${missing.length ? ` In none of them: ${missing.join(', ')}.` : ''}`;
    $('need-model').hidden = Boolean(result.meaning || state.model || state.loading);
    const unread = docs.filter((d) => !d.vector).length;
    $('note-meaning').textContent = !result.meaning ? (state.model ? 'Reading your query…' : state.loading ? 'Your results appear here when the model is ready.' : '')
        : `${threshold > 0 ? `${count(result.meaning.length)} of ${count(result.all.length)} ${nouns} score at least ${threshold.toFixed(2)}.` : result.all.length === 1 ? 'There is only one text to score.' : `All ${count(result.all.length)} ${nouns} get a score. These are the highest.`}${unread ? ` ${plural(unread, 'document')} of yours not read yet${state.loading ? '' : ': download the model below'}.` : ''}`;
    if (unread && !state.model && !state.loading) $('need-model').hidden = false;
    $('note-combined').textContent = result.combined ? (result.combined.length ? '' : 'Both lists are empty.') : 'Needs both lists.';
    $('threshold-panel').hidden = !result.all?.length;
    if (result.all?.length) renderThreshold(threshold);
}

function mark(docKey, on, engine, position) {
    const key = keyOf(state.query);
    const marks = state.judgments.get(key) || new Set();
    if (on) marks.add(docKey); else marks.delete(docKey);
    if (marks.size || LABELED.some((q) => keyOf(q.query) === key)) state.judgments.set(key, marks); else state.judgments.delete(key);
    renderResults();
    $(`list-${engine}`).children[position]?.querySelector('input').focus(); // the list was redrawn
}

/* ---------- Threshold ---------- */

const svg = (tag, attributes, text) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text) node.textContent = text;
    return node;
};

/** Full rankings by meaning of the judged queries on the built-in articles. They never change, so keep them. */
const wikiRankings = new Map();
function judgedQueries() {
    return [...state.judgments].filter(([key]) => state.vectors.has(key)).map(([key, marks]) => {
        if (!wikiRankings.has(key)) wikiRankings.set(key, rankByMeaning(state.vectors.get(key), state.wiki.docs.map((d) => d.vector)));
        return { key, ranking: wikiRankings.get(key), relevant: new Set([...marks].map((k) => state.wiki.indexOf.get(k)).filter((i) => i !== undefined)) };
    });
}

function renderThreshold(threshold) {
    const { all, meaning } = state.result;
    const [low, high, step] = [-0.2, 0.8, 0.02];
    const bins = new Array(Math.round((high - low) / step)).fill(0);
    for (const { score } of all) bins[Math.max(0, Math.min(bins.length - 1, Math.floor((score - low) / step + 1e-9)))]++;
    const x = (value) => 10 + ((value - low) / (high - low)) * 580;
    const tallest = Math.log1p(Math.max(...bins));
    const parts = bins.map((n, i) => {
        const height = n ? Math.max(2, (100 * Math.log1p(n)) / tallest) : 0;
        const from = low + i * step;
        const bar = svg('rect', { x: x(from) + 0.5, width: 580 / bins.length - 1, y: 115 - height, height, class: from + step / 2 < threshold ? 'bar off' : 'bar' });
        bar.append(svg('title', {}, `${from.toFixed(2)} to ${(from + step).toFixed(2)}: ${count(n)}`));
        return bar;
    });
    parts.push(svg('line', { x1: 10, x2: 590, y1: 115, y2: 115, class: 'axis' }));
    for (const tick of [-0.2, 0, 0.2, 0.4, 0.6, 0.8]) parts.push(svg('text', { x: x(tick), y: 130, 'text-anchor': tick === -0.2 ? 'start' : tick === 0.8 ? 'end' : 'middle' }, tick.toFixed(1)));
    parts.push(svg('text', { x: 300, y: 146, 'text-anchor': 'middle' }, 'Cosine similarity to your query (bar heights are compressed)'));
    if (threshold > 0) parts.push(svg('line', { x1: x(threshold), x2: x(threshold), y1: 5, y2: 115, class: 'line' }));
    $('histogram').replaceChildren(...parts);
    $('histogram').setAttribute('aria-label', `Similarity of all ${all.length} texts to the query. Highest ${all[0].score.toFixed(2)}.`);
    $('threshold-this').textContent = `This query: the best score is ${all[0].score.toFixed(2)} (${active().docs[all[0].index].title}). ${threshold > 0 ? `${count(meaning.length)} of ${count(all.length)} are above the threshold.` : 'The threshold is off.'}`;
    const effect = thresholdEffect(judgedQueries(), threshold);
    $('threshold-labeled').textContent = threshold > 0
        ? `All judged queries: this threshold returns nothing for ${effect.silent} of the ${effect.unanswerable} that no article answers. It also hides ${effect.hidden} of the ${effect.relevant} relevant articles of the others.`
        : `${effect.unanswerable} of the labeled queries have no answer in the collection. Move the slider to see how many of them it silences, and how many relevant articles it hides on the others.`;
}

/* ---------- Quality ---------- */

$('quality-k').addEventListener('change', renderQuality);

function renderQuality() {
    const k = +$('quality-k').value;
    const { threshold } = settings();
    const typeOf = new Map(LABELED.map((q) => [keyOf(q.query), q.type]));
    const textOf = new Map(LABELED.map((q) => [keyOf(q.query), q.query]));
    const rows = judgedQueries().map(({ key, relevant }) => {
        const rankings = state.wiki.search(key, state.vectors.get(key), { threshold });
        return { key, query: textOf.get(key) || key, type: typeOf.get(key) || 'own', relevant, ...judge(rankings, relevant, k) };
    }).filter((row) => row.relevant.size || row.type !== 'own');
    // A query whose last relevant label was removed counts as unanswerable from then on.
    const answerable = rows.filter((row) => row.relevant.size);
    const typeNames = { ...TYPES, own: 'Your own queries' };
    const number = (value, best) => el('td', { className: best ? 'best' : '' }, value.toFixed(2));

    const head = (first, a, b) => el('thead', {},
        el('tr', {}, el('th', { rowSpan: 2, scope: 'col' }, first), ...ENGINES.map((e) => el('th', { colSpan: 2, scope: 'colgroup' }, NAMES[e]))),
        el('tr', {}, ...ENGINES.flatMap(() => [el('th', { scope: 'col' }, a), el('th', { scope: 'col' }, b)])));

    const summaryRow = (name, group, total) => {
        const mean = average(group);
        const best = (measure) => Math.max(...ENGINES.map((e) => mean[e][measure])) - 1e-9;
        return el('tr', { className: total ? 'total' : '' }, el('th', { scope: 'row' }, `${name} (${group.length})`),
            ...ENGINES.flatMap((e) => ['reciprocalRank', 'precision'].map((m) => number(mean[e][m], mean[e][m] >= best(m) && best(m) > 0))));
    };
    $('quality-summary').replaceChildren(el('table', {}, head('Average over', 'MRR', `P@${k}`), el('tbody', {},
        ...Object.keys(typeNames).flatMap((type) => {
            const group = answerable.filter((row) => row.type === type);
            return group.length ? [summaryRow(typeNames[type], group)] : [];
        }), ...(answerable.length ? [summaryRow('All of them', answerable, true)] : []))));

    const effect = fusionEffect(answerable);
    $('quality-reading').textContent = `Hybrid search put the first relevant article above its place on both lists for ${effect.better} of ${answerable.length} queries, and below its better place for ${effect.worse}. It is a compromise: it pulls up answers that one engine missed, and pulls down answers that only one engine found.`;
    $('quality-luck').replaceChildren();
    if (answerable.length > 1) {
        const signed = (x) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(2)}`;
        const compare = (a, b) => ({ a, b, ...mrrDifference(answerable, a, b) });
        const pairs = [compare('meaning', 'keyword'), compare('combined', 'keyword'), compare('combined', 'meaning')];
        const unclear = pairs.filter((p) => p.low <= 0 && p.high >= 0).length;
        $('quality-luck').append(
            el('p', {}, `Could these differences be luck? Draw ${answerable.length} queries at random from the same list, with repeats, 2,000 times. In 95% of the draws, the difference in MRR lies between:`),
            el('ul', { className: 'ss-defs' }, ...pairs.map((p) => el('li', {}, `${NAMES[p.a]} minus ${NAMES[p.b].toLowerCase()}: ${signed(p.low)} and ${signed(p.high)} (here ${signed(p.difference)})`))),
            el('p', {}, `${unclear === 3 ? 'All three ranges include 0, so these queries do not show that any engine is better overall.' : unclear ? `${unclear === 1 ? 'One range includes' : 'Two ranges include'} 0: there the order of the engines could be luck.` : 'None of the ranges includes 0.'} The overall average also depends on how many queries of each type somebody chose to write. The rows by type say more, but with 6 queries each they are only hints.`));
    }

    const { k1, b } = state.wiki.bm25;
    const changed = [k1 !== 1.5 && `k1 = ${k1}`, b !== 0.75 && `b = ${b}`, threshold > 0 && `threshold = ${threshold.toFixed(2)}`].filter(Boolean);
    $('quality-settings').replaceChildren(changed.length ? `Uses your settings from the Search tab: ${changed.join(', ')}. ` : 'Settings you change on the Search tab apply here too.');
    if (changed.length) {
        $('quality-settings').append(el('button', { type: 'button', className: 'ss-chip', onclick: () => {
            for (const [id, value] of [['k1', 1.5], ['b', 0.75], ['threshold', 0]]) { $(id).value = value; $(id).dispatchEvent(new Event('input')); }
            renderQuality();
        } }, 'Back to the defaults'));
    }

    const cells = (row) => ENGINES.flatMap((e) => {
        const cell = row[e];
        if (!row.relevant.size) return [el('td', { colSpan: 2 }, cell.returned ? `${cell.returned} wrong` : 'nothing (right)')];
        const best = Math.min(...ENGINES.map((o) => row[o].place ?? Infinity));
        return [el('td', { className: cell.place && cell.place === best ? 'best' : '' }, cell.place ? String(cell.place) : '–'), el('td', {}, cell.precision.toFixed(2))];
    });
    $('quality-table').replaceChildren(el('table', {}, head('Query', 'First', `P@${k}`), el('tbody', {},
        ...Object.keys(typeNames).flatMap((type) => {
            const group = rows.filter((row) => row.type === type);
            if (!group.length) return [];
            return [el('tr', { className: 'group' }, el('th', { colSpan: 7, scope: 'rowgroup' }, typeNames[type])), ...group.map((row) => el('tr', {},
                el('td', {}, el('button', { type: 'button', className: 'ss-chip', onclick: () => { openTab('search', true); state.scope = 'all'; $('scope').value = 'all'; search(row.query); } }, row.query)), ...cells(row)))];
        }))));
}

/* ---------- Where meaning fails ---------- */

let pairRun = 0;
async function comparePair(a, b) {
    a = a.trim(); b = b.trim();
    $('pair-a').value = a; $('pair-b').value = b;
    const note = $('pair-message');
    note.replaceChildren();
    if (!a || !b) { note.textContent = 'Type two queries to compare.'; return; }
    const run = ++pairRun;
    if (!state.model && ![a, b].every((q) => state.vectors.has(keyOf(q)))) {
        note.textContent = 'Your own queries need the meaning model. Downloading it now.';
        await loadModel($('pair-message'));
        while (state.loading) await new Promise((resolve) => setTimeout(resolve, 200)); // started from the Search tab
        if (!state.model) { note.textContent = 'Your own queries need the meaning model. Until it is here, you can pick one of the examples.'; return; }
        if (run !== pairRun) return;
        note.textContent = '';
    }
    try {
        const vectors = [await vectorFor(a), await vectorFor(b)];
        if (run !== pairRun) return;
        const results = [a, b].map((q, i) => state.wiki.search(q, vectors[i]));
        const lists = (engine) => results.map((r) => r[engine].slice(0, 10).map((x) => x.index));
        const overlap = ([x, y]) => x.filter((i) => y.includes(i)).length;
        const meaning = lists('meaning'), keyword = lists('keyword');
        const list = (indices, other) => el('ol', {}, ...indices.map((i) => el('li', {}, state.wiki.docs[i].title, ' ', other.includes(i) ? el('span', { className: 'ss-tag' }, 'both') : null)));
        const similarity = cosine(...vectors);
        const sameWords = JSON.stringify(state.wiki.bm25.tokenize(a).sort()) === JSON.stringify(state.wiki.bm25.tokenize(b).sort());
        $('pair-result').replaceChildren(
            el('p', {}, 'The two queries have a cosine similarity of ', el('strong', {}, similarity.toFixed(3)), ' (1 means the same direction). Semantic search puts ', el('strong', {}, `${overlap(meaning)} of the same 10 articles`), ' in both lists.'),
            el('div', { className: 'ss-two' },
                el('div', {}, el('h3', {}, `“${a}”`), list(meaning[0], meaning[1])),
                el('div', {}, el('h3', {}, `“${b}”`), list(meaning[1], meaning[0]))),
            el('p', {}, sameWords
                ? 'Keyword search cannot tell them apart at all: both queries have the same words, and BM25 ignores their order.'
                : `Keyword search shares ${overlap(keyword)} of its first 10. To BM25, a changed word is just one more word to look for: “not” does not exclude anything, and 1905 is as different from 1906 as from 1950.`),
            el('p', {}, 'Search systems often repair this in a second step: a slower model reads the query and each of the best results together and sorts them again (re-ranking).'));
    } catch (error) {
        console.error(error);
        note.textContent = `The comparison failed: ${error.message}`;
    }
}
$('pair-form').addEventListener('submit', (event) => { event.preventDefault(); if (state.wiki) comparePair($('pair-a').value, $('pair-b').value); });

/* ---------- Faster search ---------- */

let worker = null, speedRun = 0;
function startSpeed() {
    if (worker) { if (!$('speed-body').hidden) fillSpeedQueries(); return; }
    $('speed-status').textContent = 'Linking the articles…';
    worker = new Worker(new URL('./speed-worker.js', import.meta.url), { type: 'module' });
    worker.onerror = (event) => {
        event.preventDefault?.();
        $('speed-status').textContent = 'The graph could not be built in this browser. Reload the page to try again.';
        worker.terminate();
        worker = null;
    };
    worker.onmessage = ({ data }) => {
        if (data.type === 'progress') $('speed-status').textContent = `Linking the articles: ${percent(data.fraction)}`;
        else if (data.type === 'built') showSpeedTables(data);
        else if (data.id === speedRun) showSpeedResult(data);
    };
    worker.postMessage({ type: 'build', vectors: state.wiki.docs.map((d) => d.vector), queries: LABELED.map((q) => state.vectors.get(keyOf(q.query))) });
}

function fillSpeedQueries() {
    const select = $('speed-query');
    const keys = new Set(LABELED.map((q) => keyOf(q.query)));
    const mine = [...state.vectors.keys()].filter((key) => !state.prepared.has(key));
    const wanted = select.value;
    select.replaceChildren(...LABELED.map((q) => el('option', { value: keyOf(q.query) }, q.query)), ...mine.filter((key) => !keys.has(key)).map((key) => el('option', { value: key }, key)));
    select.value = wanted || keyOf('shipwreck');
}

function showSpeedTables({ growth, tradeoff }) {
    const total = state.wiki.docs.length;
    $('speed-status').textContent = '';
    $('speed-body').hidden = false;
    fillSpeedQueries();
    const table = (heads, rows) => el('table', {}, el('thead', {}, el('tr', {}, ...heads.map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, ...rows.map((cells) => el('tr', {}, ...cells.map((c) => el('td', {}, c))))));
    $('speed-tradeoff').replaceChildren(
        el('p', {}, `Average over the ${LABELED.length} labeled queries, measured in your browser just now. Recall is the share of the true ten nearest articles that the graph found.`),
        table(['Candidates (ef)', 'Comparisons', 'Recall at 10'], [...tradeoff.map((t) => [String(t.ef), `${count(Math.round(t.comparisons))} (${percent(t.comparisons / total)})`, percent(t.recall)]), ['every article', `${count(total)} (100%)`, '100%']]));
    const [first, last] = [growth[0], growth[growth.length - 1]];
    $('speed-growth').replaceChildren(
        table(['Articles', 'Exact search', 'Graph (ef 40)', 'Recall at 10'], growth.map((g) => [count(g.size), count(g.size), count(Math.round(g.comparisons)), percent(g.recall)])),
        el('p', {}, `With ${Math.round(last.size / first.size)} times as many articles, exact search needs ${Math.round(last.size / first.size)} times the comparisons. The graph needs ${(last.comparisons / first.comparisons).toFixed(1)} times as many, though its recall changes too, from ${percent(first.recall)} to ${percent(last.recall)}.`));
    const vectors = state.wiki.docs.map((d) => d.vector), query = state.vectors.get(keyOf('shipwreck'));
    const start = performance.now();
    for (let i = 0; i < 20; i++) rankByMeaning(query, vectors);
    const ms = (performance.now() - start) / 20;
    $('speed-note').textContent = `Is it worth it here? No. Comparing with all ${count(total)} articles and sorting them takes ${ms < 1 ? 'under 1' : `about ${Math.round(ms)}`} ms on this computer, so the rest of this page always does the exact search.`;
    runSpeed();
}

function runSpeed() {
    $('speed-ef-value').textContent = $('speed-ef').value;
    worker.postMessage({ type: 'search', id: ++speedRun, vector: state.vectors.get($('speed-query').value), ef: +$('speed-ef').value });
}
$('speed-ef').addEventListener('input', () => { if (worker) runSpeed(); });
$('speed-query').addEventListener('change', runSpeed);
$('speed-ef-value').textContent = $('speed-ef').value;

function showSpeedResult({ results, comparisons, route }) {
    const { docs } = state.wiki;
    const exact = rankByMeaning(state.vectors.get($('speed-query').value), docs.map((d) => d.vector)).slice(0, 10);
    const found = new Set(results.map((r) => r.index));
    const missed = exact.filter((r) => !found.has(r.index));
    $('speed-result').replaceChildren(
        el('p', {}, 'Compared the query with ', el('strong', {}, `${count(comparisons)} of ${count(docs.length)}`), ` articles (${percent(comparisons / docs.length)}) and found `, el('strong', {}, `${10 - missed.length} of the true top 10`),
            missed.length ? `. Missed: ${missed.map((r) => `${docs[r.index].title} (place ${exact.indexOf(r) + 1})`).join(', ')}.` : '.'),
        el('p', { className: 'ss-hint' }, 'The way there, each step closer to the query than the last (number: cosine similarity):'),
        el('ol', { className: 'ss-route' }, ...route.map((step) => el('li', {}, `${docs[step.node].title} `, el('b', {}, step.score.toFixed(2))))));
}

/* ---------- Your own documents ---------- */

async function embedOwnDocuments() {
    const docs = state.own?.docs.filter((d) => !d.vector) || [];
    for (let i = 0; i < docs.length; i += 8) {
        $('own-message').textContent = `Reading your documents for semantic search: ${i} of ${docs.length}`;
        const batch = docs.slice(i, i + 8);
        const vectors = await embed(batch.map((d) => d.text));
        batch.forEach((doc, j) => { doc.vector = vectors[j]; });
        await new Promise((resolve) => setTimeout(resolve));
    }
    if (docs.length && state.own) describeOwn();
}

function describeOwn() {
    const n = state.own.docs.length;
    const unread = state.own.docs.some((d) => !d.vector);
    $('collection-name').textContent = `3,000 Wikipedia articles and ${plural(n, 'document')} of yours`;
    $('own-message').textContent = `${plural(n, 'document')} added. ${unread ? 'Keyword search can find them now. For semantic search, download the model (the button is with the results).' : 'Both engines can find them now.'}${state.own.cuts}`;
}

/** Ticks on documents that are no longer there would count for whatever takes their place. */
function forgetOwnMarks() {
    for (const [key, marks] of [...state.judgments]) {
        const kept = [...marks].filter((k) => !k.startsWith('own-'));
        if (kept.length || LABELED.some((q) => keyOf(q.query) === key)) state.judgments.set(key, new Set(kept)); else state.judgments.delete(key);
    }
}

let ownBusy = false;
$('own-add').addEventListener('click', async () => {
    if (ownBusy) return;
    if (!state.wiki) { $('own-message').textContent = 'The articles are still loading. Try again in a moment.'; return; }
    const docs = parseDocuments($('own-text').value);
    if (!docs.length) { $('own-message').textContent = 'Paste or type at least one document first.'; return; }
    ownBusy = true;
    $('own-message').textContent = 'Counting words…';
    try {
        const own = await Collection.build(docs);
        const pasted = splitDocuments($('own-text').value);
        const long = pasted.slice(0, MAX_OWN).filter((text) => [...text].length > MAX_OWN_LENGTH).length;
        own.cuts = `${pasted.length > MAX_OWN ? ` You pasted ${count(pasted.length)}; only the first ${MAX_OWN} are used.` : ''}${long ? ` Only the first ${count(MAX_OWN_LENGTH)} characters of ${plural(long, 'long document')} are used.` : ''}`;
        const all = await Collection.build([...state.wiki.docs, ...docs]);
        for (const collection of [own, all]) Object.assign(collection.bm25, { k1: state.wiki.bm25.k1, b: state.wiki.bm25.b });
        forgetOwnMarks();
        Object.assign(state, { own, all });
        for (const id of ['own-remove', 'scope-label']) $(id).hidden = false;
        describeOwn();
        refresh();
        if (state.model) { await embedOwnDocuments(); refresh(); }
    } catch (error) {
        console.error(error);
        $('own-message').textContent = `Your documents could not be added: ${error.message}`;
    } finally {
        ownBusy = false;
    }
});
$('own-remove').addEventListener('click', () => {
    if (ownBusy) return;
    forgetOwnMarks();
    Object.assign(state, { own: null, all: null, scope: 'all' });
    $('scope').value = 'all';
    for (const id of ['own-remove', 'scope-label']) $(id).hidden = true;
    $('collection-name').textContent = '3,000 Wikipedia articles';
    $('own-message').textContent = 'Your documents are gone from the collection.';
    refresh();
});
$('scope').addEventListener('change', () => { state.scope = $('scope').value; refresh(); });

/* ---------- Start ---------- */

async function get(url, as) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} for ${url.pathname.split('/').pop()}`);
    return response[as]();
}

async function start() {
    message('Loading the articles (3 MB)…');
    try {
        const [articles, vectors, queries] = await Promise.all([get(ARTICLES_URL, 'json'), get(VECTORS_URL, 'arrayBuffer'), get(QUERY_VECTORS_URL, 'json')]);
        for (const [query, vector] of prepareQueryVectors(queries)) state.vectors.set(keyOf(query), vector);
        const wiki = await Collection.build(prepareArticles(articles, vectors), (fraction) => message(`Counting the words in 3,000 articles: ${percent(fraction)}`));
        Object.assign(wiki.bm25, { k1: +$('k1').value, b: +$('b').value });
        state.wiki = wiki;
        message('');
        openTab(tabs.find((t) => t.getAttribute('aria-selected') === 'true').id.slice(4));
        if (state.query) search(state.query);
    } catch (error) {
        console.error(error);
        message('The articles could not be loaded. Check your internet connection, then try again. ', 'error');
        $('page-message').append(el('button', { type: 'button', className: 'btn btn-secondary btn-small', onclick: start }, 'Try again'));
    }
}
showPresets();
start();
