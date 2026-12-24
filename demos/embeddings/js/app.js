/** Text embeddings explorer: connects the controls, the worker and the map. */
import { COLLECTIONS, DIMS, loadCollection } from './datasets.js';
import { MapView } from './map-view.js';
import { adjustedRandIndex, MAX_PAIRS } from './measures.js';
import { typicalWords } from './words.js';
import { loadPipeline, ModelStatus } from '../../shared/js/model-loader.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
};
const percent = (v) => (v > 0 && v < 0.01 ? 'under 1%' : `${Math.round(v * 100)}%`);
const NAMES = { pca: 'PCA', tsne: 't-SNE', umap: 'UMAP' };
const MAX_OWN = 300, MAX_CHARACTERS = 2000, MIN_ALONE = 6, MAX_NAMED = 25, MAX_LISTED = 5;

const state = {
    collection: 'things',
    base: null,              // the loaded collection
    own: [],                 // [{text, vector}] added by the visitor
    method: 'pca', dims: 3, start: 'pca', seed: 1,
    colorBy: 'kind', only: null, selected: null,
    layout: null, layoutDims: 3, scores: null,
    clusters: null, clusterSeed: 1,
    drawing: false,          // a picture is being made
    clusterLater: false      // clusters of the picture were asked for before it was done
};

// ------------------------------------------------------------------ the points on show

let X = null, items = [], n = 0;
/** What the visitor asked for, to be restored after a small collection forced a slider down. */
const chosen = { perplexity: 30, neighbors: 15, k: 8 };

const kindsOf = () => (state.collection === 'own' ? null : COLLECTIONS[state.collection].kinds);
const isSynthetic = () => Boolean(COLLECTIONS[state.collection]?.synthetic);
const isLight = () => document.documentElement.dataset.theme === 'light';
/** The visitor's texts on show now: sentences have no place among made-up numbers. */
const ownShown = () => (isSynthetic() ? [] : state.own);
const nameOf = (item) => item.title || item.text;

/** Combine the collection with the visitor's texts and hand the result to the worker. */
function gather() {
    const base = state.collection === 'own' ? { X: new Float32Array(0), texts: [] } : state.base;
    items = [...base.texts, ...ownShown().map((o) => ({ text: o.text, own: true }))];
    n = items.length;
    X = new Float32Array(n * DIMS);
    X.set(base.X);
    ownShown().forEach((o, i) => X.set(o.vector, (base.texts.length + i) * DIMS));
    Object.assign(state, { selected: null, only: null, clusters: null, clusterLater: false, layout: null, scores: null });
    if (state.colorBy === 'cluster' || !kindsOf()) state.colorBy = 'kind';
    view.clear(); // the old layout no longer matches the points
    worker.postMessage({ type: 'data', X, n, d: DIMS });
    for (const [id, most] of [['perplexity', Math.min(100, n - 2)], ['neighbors', Math.min(100, n - 1)], ['k', Math.min(20, n - 1)]]) {
        $(id).max = most; // a small collection has fewer neighbors to offer
        $(id).value = chosen[id];
        $(`${id}-value`).textContent = $(id).value;
    }
    $('cluster-results').replaceChildren();
    $('cluster-message').textContent = '';
    clearKScores();
    $('clear-own').hidden = !state.own.length;
}

const similarity = (i, j) => {
    let dot = 0;
    for (let k = 0; k < DIMS; k++) dot += X[i * DIMS + k] * X[j * DIMS + k];
    return dot;
};
const distance = (A, d, i, j) => {
    let sq = 0;
    for (let k = 0; k < d; k++) sq += (A[i * d + k] - A[j * d + k]) ** 2;
    return Math.sqrt(sq);
};

/** Indices of all other points, nearest first. */
function byDistance(A, d, i) {
    const gaps = Float64Array.from({ length: n }, (_, j) => distance(A, d, i, j));
    return items.map((_, j) => j).filter((j) => j !== i).sort((a, b) => gaps[a] - gaps[b]);
}

// ------------------------------------------------------------------ worker

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let request = 0;
const waitingFor = { reduce: 0, cluster: 0, scoreK: 0 };
const send = (type, message) => { waitingFor[type] = ++request; worker.postMessage({ type, id: request, ...message }); };

worker.onerror = () => { $('map-message').textContent = 'The calculations could not be started. Please reload the page. If that does not help, try a current version of Chrome, Edge, Firefox or Safari.'; };
worker.onmessage = ({ data: message }) => {
    if (message.type === 'frame' && message.id === waitingFor.reduce) {
        view.setLayout(message.layout, state.dims);
        showProgress(message.fraction);
    } else if (message.type === 'layout' && message.id === waitingFor.reduce) {
        Object.assign(state, { layout: message.layout, layoutDims: state.dims, scores: message.scores, drawing: false });
        showProgress(null);
        view.setLayout(message.layout, state.dims);
        showScores();
        showPicked();
        showOwnResults();
        if ($('cluster-space').value === 'picture') clearKScores(); // they judged the previous picture
        if (state.clusterLater || state.clusters?.space === 'picture') findClusters();
    } else if (message.type === 'clusters' && message.id === waitingFor.cluster) {
        receiveClusters(message);
    } else if (message.type === 'scoresK' && message.id === waitingFor.scoreK) {
        showKScores(message);
    } else if (message.type === 'error' && message.id === waitingFor[message.job]) {
        if (message.job === 'reduce') { state.drawing = false; showProgress(null); }
        if (message.job === 'scoreK') clearKScores();
        $(message.job === 'reduce' ? 'map-message' : 'cluster-message').textContent = `Something went wrong: ${message.message}`;
    }
};

// ------------------------------------------------------------------ map

const view = new MapView($('map'), $('tip'), {
    describe: (i) => {
        const { title, text } = items[i];
        const words = title ? `${title}: ${text}` : text;
        return words.length > 180 ? `${words.slice(0, 180)}…` : words;
    },
    onPick: pick
});
view.onStopSpin = () => { $('spin').checked = false; };

function showProgress(fraction) {
    $('progress').hidden = fraction === null;
    if (fraction === null) return;
    $('progress').firstChild.value = fraction;
    $('progress').lastChild.textContent = `${NAMES[state.method]} is moving the points…`;
}

function redraw() {
    const { method } = state;
    for (const knob of document.querySelectorAll('.knob[data-for]')) knob.hidden = !knob.dataset.for.includes(method);
    for (const button of document.querySelectorAll('[data-method]')) button.setAttribute('aria-pressed', String(button.dataset.method === method));
    for (const button of document.querySelectorAll('[data-dims]')) button.setAttribute('aria-pressed', String(Number(button.dataset.dims) === state.dims));
    $('start-pca').setAttribute('aria-pressed', String(state.start === 'pca'));
    $('start-random').setAttribute('aria-pressed', String(state.start === 'random'));
    $('spin-label').hidden = state.dims === 2;
    $('about-method').textContent = {
        pca: 'PCA (principal component analysis) looks at the cloud of points from the angle that shows the most spread. It is a shadow of the data: nothing is bent, but everything outside the view is lost. The same data always give the same picture.',
        tsne: 't-SNE moves the points around until each one sits near its closest neighbors. It cares about who is next to whom. Sizes of groups, and gaps between them, mean very little.',
        umap: 'UMAP ties each point to its nearest neighbors, then lets the ties pull and all other points push. Like t-SNE it is good at neighborhoods and usually draws tighter groups. Read the gaps with care here too.'
    }[method];
    if (!n) return;
    view.axes = method === 'pca';
    $('map-message').textContent = '';
    if (method !== 'pca') showProgress(0);
    $('scores').setAttribute('aria-busy', 'true');
    state.drawing = true;
    send('reduce', { method, dims: state.dims, perplexity: +$('perplexity').value, neighbors: +$('neighbors').value, minDist: +$('min-dist').value, start: state.start, seed: state.seed });
}

/** Colors, legend, names and highlighting. */
function paintPoints() {
    const kinds = kindsOf(), { clusters } = state, byCluster = state.colorBy === 'cluster' && clusters !== null;
    const light = isLight(), quiet = light ? '#64748b' : '#94a3b8', own = light ? '#be185d' : '#f472b6';
    const groups = [];
    if (byCluster) {
        const count = Math.max(0, ...clusters.labels);
        for (let c = 1; c <= count; c++) groups.push({ name: String(c), color: clusterColor(c), members: [] });
        const noise = { name: 'no cluster', color: quiet, members: [], unnamed: true };
        clusters.labels.forEach((label, i) => (label ? groups[label - 1] : noise).members.push(i));
        if (noise.members.length) groups.push(noise);
    } else {
        kinds?.forEach(([name, dark, pale]) => groups.push({ name, color: light ? pale : dark, members: [] }));
        items.forEach((item, i) => { if (!item.own) groups[item.kind]?.members.push(i); });
        if (ownShown().length) groups.push({ name: 'Your texts', color: own, members: items.flatMap((item, i) => (item.own ? [i] : [])), unnamed: true });
    }
    const colors = Array(n).fill(light ? '#1f6aa5' : '#5aa5dd');
    groups.forEach((group) => group.members.forEach((i) => { colors[i] = group.color; }));
    view.colors = colors;
    view.stars = new Set(state.collection === 'own' ? [] : items.flatMap((item, i) => (item.own ? [i] : [])));
    view.names = $('show-names').checked ? groups.length > MAX_NAMED ? [] : groups.filter((g) => !g.unnamed).map((g) => ({ text: g.name, members: g.members })) : [];
    if (state.only !== null && !groups[state.only]) state.only = null;
    if (state.only === null) view.faded = null;
    else {
        const kept = new Set(groups[state.only].members);
        view.faded = new Set(items.map((_, i) => i).filter((i) => !kept.has(i)));
    }
    view.draw();

    for (const chip of document.querySelectorAll('[data-color]')) chip.setAttribute('aria-pressed', String(chip.dataset.color === (byCluster ? 'cluster' : 'kind')));
    document.querySelector('[data-color="kind"]').textContent = kinds ? 'kind' : 'nothing';
    $('legend').replaceChildren(...(groups.length > MAX_NAMED ? [el('span', '', `${groups.length} groups are too many to name here. See the list under “Find clusters”.`)] : groups.map((group, g) => {
        const dot = el('span', 'dot');
        dot.style.background = group.color;
        const button = el('button', '', dot, byCluster && !group.unnamed ? `cluster ${group.name}` : group.name);
        button.type = 'button';
        button.title = 'Show only this group';
        button.setAttribute('aria-pressed', String(state.only === g));
        button.addEventListener('click', () => { showOnly(g); $('legend').children[g]?.focus(); });
        return button;
    })));
    for (const [c, card] of [...document.querySelectorAll('.clusters button')].entries()) card.setAttribute('aria-pressed', String(Boolean(byCluster) && state.only === c));
}

function showOnly(group) { state.only = state.only === group ? null : group; paintPoints(); }

/** Neighboring numbers get very different hues; lightness alternates to tell 20 apart. */
function clusterColor(c) {
    const hue = (c * 137.5 + 60) % 360;
    return isLight() ? `hsl(${hue} 70% ${c % 2 ? 32 : 45}%)` : `hsl(${hue} 75% ${c % 2 ? 70 : 55}%)`;
}

function pick(index) {
    state.selected = index;
    showPicked();
}

function showPicked() {
    const box = $('picked'), i = state.selected;
    view.selected = i;
    if (i === null || !state.layout) {
        view.links = [];
        view.draw();
        box.replaceChildren(el('h3', '', 'No point picked'), el('p', '', 'Click a point in the map, or search above, to see its text and its true nearest neighbors.'));
        return;
    }
    const nearest = byDistance(X, DIMS, i).slice(0, state.scores.k); // as many as the scores use
    const inPicture = byDistance(state.layout, state.layoutDims, i);
    view.links = nearest;
    view.draw();
    const item = items[i], unit = isSynthetic() ? 'distance' : 'similarity';
    const kept = nearest.filter((j) => inPicture.indexOf(j) < nearest.length).length;
    const list = el('ul', 'near', el('li', 'head', el('span', '', `Nearest in all ${DIMS} numbers`), el('span', '', unit), el('span', '', 'in picture')));
    nearest.forEach((j, r) => {
        const rank = inPicture.indexOf(j) + 1, button = el('button', '', `${r + 1}. ${nameOf(items[j])}`);
        button.type = 'button';
        button.title = items[j].text;
        button.addEventListener('click', () => pick(j));
        list.append(el('li', '', button,
            el('span', 'number', unit === 'distance' ? distance(X, DIMS, i, j).toFixed(2) : similarity(i, j).toFixed(2)),
            el('span', `rank ${rank <= nearest.length ? 'kept' : 'lost'}`, `#${rank}`)));
    });
    const kind = item.own ? 'your text' : kindsOf()?.[item.kind]?.[0];
    box.replaceChildren(
        el('h3', '', item.title || (kind ? kind[0].toUpperCase() + kind.slice(1) : 'Picked text')),
        ...(item.title && kind ? [el('p', '', kind)] : []),
        el('p', '', item.text.length > 420 ? `${item.text.slice(0, 420)}…` : item.text),
        list,
        el('p', '', `${kept} of its ${nearest.length} true neighbors are also among the ${nearest.length} nearest points in this picture.`));
    list.nextSibling.style.marginTop = '0.75rem';
    if (item.title) {
        const link = el('a', '', 'Search for it on Wikipedia');
        link.href = `https://en.wikipedia.org/wiki/Special:Search?${new URLSearchParams({ search: item.title, go: 'Go' })}`;
        link.target = '_blank';
        link.rel = 'noopener';
        box.append(el('p', '', link));
    }
}

// ------------------------------------------------------------------ scores

const history = [];

function settingsText() {
    const parts = [`${NAMES[state.method]} ${state.dims}D`];
    if (state.method === 'tsne') parts.push(`perplexity ${$('perplexity').value}`);
    if (state.method === 'umap') parts.push(`${$('neighbors').value} neighbors, minimum distance ${(+$('min-dist').value).toFixed(2)}`);
    if (state.method !== 'pca' && state.start === 'random') parts.push(`random start ${state.seed}`);
    return parts.join(', ');
}

const collectionName = () => (state.collection === 'own' ? 'My texts' : COLLECTIONS[state.collection].name) + (ownShown().length && state.collection !== 'own' ? ` + ${state.own.length} of mine` : '');

/** A correlation, which does not exist when all distances are equal. */
const twoDigits = (v) => (Number.isFinite(v) ? v.toFixed(2) : '–');

const scoreCard = (value, title, text) => el('div', 'score', el('b', '', value), el('strong', '', title), el('p', '', text));

function showScores() {
    const s = state.scores, shares = Array.from(s.shares);
    const kept = shares.slice(0, state.dims).reduce((a, b) => a + b, 0);
    const cards = [
        scoreCard(percent(s.kept), 'of nearest neighbors kept', `On average, ${(s.kept * s.k).toFixed(1)} of a point’s ${s.k} true nearest neighbors are still among its ${s.k} nearest in the picture. Shuffled points would keep ${percent(s.chance)}.`),
        scoreCard(twoDigits(s.agreement), 'distance order kept', !Number.isFinite(s.agreement) ? 'There is no order to compare: all of these points are equally far apart.' : `Take ${n * (n - 1) / 2 > MAX_PAIRS ? `${MAX_PAIRS.toLocaleString('en-US')} random` : 'all'} pairs of points and rank them from closest to farthest, in the embeddings and in the picture. This is the correlation between the two rankings: 1 means the same order, 0 means no relation.`)
    ];
    cards.push(state.method === 'pca'
        ? scoreCard(percent(kept), 'of the variance kept', `The spread that these ${state.dims} directions show. The other ${percent(1 - kept)} lies in directions you cannot see.`)
        : scoreCard('–', 'variance kept: does not apply', `${NAMES[state.method]} bends space, so its axes are not directions in the data. Only PCA has a share of variance.`));
    $('scores').replaceChildren(...cards);
    $('scores').removeAttribute('aria-busy');
    const row = { collection: collectionName(), picture: settingsText(), kept: percent(s.kept), agreement: twoDigits(s.agreement) };
    const same = history.findIndex((h) => h.collection === row.collection && h.picture === row.picture);
    if (same >= 0) history.splice(same, 1);
    history.unshift(row);
    history.splice(10);
    $('history').replaceChildren(...history.map((h, i) => el('tr', i ? '' : 'current', ...[h.collection, h.picture, h.kept, h.agreement].map((v) => el('td', '', v)))));
    showVariance(shares);
    showBalls();
}

const svg = (tag, attributes, text) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
};

/** Charts are drawn at the width they have, so that their text stays readable on a phone. */
const chartWidth = (id) => Math.max(260, Math.min(700, $(id).clientWidth || 700));

function showVariance(shares) {
    const count = Math.min(n - 1, DIMS), sums = [];
    shares.slice(0, count).reduce((total, v) => { sums.push(total + v); return total + v; }, 0);
    const need = (part) => sums.findIndex((v) => v >= part - 1e-9) + 1;
    $('variance-text').textContent = `PCA can answer that. For these ${n} points, the best 2 directions hold ${percent(sums[1])} of the variance and the best 3 hold ${percent(sums[Math.min(2, count - 1)])}. Keeping half of it takes ${need(0.5)} direction${need(0.5) === 1 ? '' : 's'}; keeping 90% takes ${need(0.9)}.`;
    const W = chartWidth('variance'), H = 230, left = 46, right = 12, top = 14, bottom = 40;
    const px = (i) => left + (W - left - right) * i / count, py = (v) => top + (H - top - bottom) * (1 - v);
    const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Share of variance kept by the first 1 to ${count} directions` });
    for (const v of [0, 0.5, 1]) {
        chart.append(svg('line', { class: 'grid', x1: left, x2: W - right, y1: py(v), y2: py(v) }), svg('text', { x: left - 6, y: py(v) + 4, 'text-anchor': 'end' }, `${v * 100}%`));
    }
    chart.append(svg('path', { class: 'line', d: `M${px(0)},${py(0)}${sums.map((v, i) => `L${px(i + 1).toFixed(1)},${py(v).toFixed(1)}`).join('')}` }));
    for (const [d, label] of [[Math.min(state.dims, count), `this picture’s ${state.dims}`], [need(0.9), `90%: ${need(0.9)}`]]) {
        const late = px(d) > W * 0.75;
        chart.append(svg('circle', { class: 'mark', cx: px(d), cy: py(sums[d - 1]), r: 5 }),
            svg('text', { class: 'strong', x: px(d) + (late ? -8 : 9), y: py(sums[d - 1]) + (late ? -8 : 15), 'text-anchor': late ? 'end' : 'start' }, label));
    }
    chart.append(svg('text', { x: (left + W) / 2, y: H - 6, 'text-anchor': 'middle' }, 'number of directions kept'));
    for (const i of [1, Math.round(count / 2), count]) chart.append(svg('text', { x: px(i), y: H - 23, 'text-anchor': i === count ? 'end' : 'middle' }, i));
    $('variance').replaceChildren(chart);
}

/** For the three balls the truth is known, so size and distance can be checked directly. */
function showBalls() {
    const box = $('balls');
    box.hidden = state.collection !== 'balls';
    if (box.hidden) return;
    const measure = (A, d) => {
        const centers = [0, 1, 2].map((b) => Array.from({ length: d }, (_, k) => items.reduce((sum, item, i) => sum + (item.kind === b ? A[i * d + k] : 0), 0) / 100));
        const widths = centers.map((center, b) => items.reduce((sum, item, i) => sum + (item.kind === b ? Math.hypot(...center.map((c, k) => A[i * d + k] - c)) : 0), 0) / 100);
        const gap = (a, b) => Math.hypot(...centers[a].map((c, k) => c - centers[b][k]));
        return [widths[1] / widths[0], gap(0, 2) / gap(0, 1)].map((v) => `${v.toFixed(1)} ×`);
    };
    const truth = measure(X, DIMS), picture = measure(state.layout, state.layoutDims);
    const body = el('tbody', '', ...[['Wide ball compared with small ball: width', 0], ['Far ball compared with wide ball: distance from the small ball', 1]]
        .map(([label, i]) => el('tr', '', el('td', '', label), el('td', '', truth[i]), el('td', '', picture[i]))));
    const table = el('table', '', el('thead', '', el('tr', '', el('th', '', 'What we know about the balls'), el('th', '', 'In the data'), el('th', '', 'In this picture'))), body);
    box.replaceChildren(el('h3', '', 'Sizes and distances'), el('div', 'table-wrap', table));
}

// ------------------------------------------------------------------ clusters

const ABOUT_CLUSTER = {
    kmeans: 'k-means places k centers, gives each point to its nearest center, moves the centers to the middle of their points, and repeats. Every point ends up in a cluster, even one that fits nowhere. Pressing the button again starts from other random centers.',
    hierarchical: 'Every point starts alone. The two closest groups (by average distance) are merged again and again until k are left. Small, unusual groups survive this better than in k-means.',
    dbscan: 'DBSCAN grows a cluster wherever enough points lie within reach of each other, and leaves the rest without a cluster. You do not choose the number of clusters, but the reach decides it for you. In 384 dimensions most distances are nearly alike, which makes a good reach hard to find.'
};

function findClusters() {
    if (!n) return;
    const space = $('cluster-space').value, method = $('cluster-method').value;
    state.clusterLater = space === 'picture' && !state.layout;
    if (state.clusterLater) { $('cluster-message').textContent = 'The clusters will appear when the picture is finished.'; return; }
    $('cluster-message').textContent = 'Sorting the points…';
    state.pendingSpace = space;
    send('cluster', {
        method, layout: space === 'picture' ? state.layout : null, dims: state.layoutDims,
        k: +$('k').value, minSamples: +$('min-samples').value, seed: state.clusterSeed,
        eps: $('eps').dataset.touched ? $('eps').value / 100 : null
    });
}

function receiveClusters({ labels, silhouette, original, range, radius }) {
    const first = !state.clusters;
    state.clusters = { labels, silhouette, space: state.pendingSpace };
    if (range) {
        $('eps-value').textContent = radius.toFixed(2);
        if (!$('eps').dataset.touched) $('eps').value = 100 * (radius - range.low) / (range.high - range.low);
    }
    state.colorBy = 'cluster';
    if (first || state.only !== null) state.only = null;
    const count = Math.max(0, ...labels), left = labels.filter((l) => !l).length, kinds = kindsOf();
    const picture = state.clusters.space === 'picture', cards = [];
    $('cluster-message').textContent = count === 0 ? 'No clusters: no point has enough neighbors within reach. Try a longer reach.'
        : `Found ${count} cluster${count === 1 ? '' : 's'}${left ? `; ${left} of ${n} points are in none` : ''}.${state.collection === 'noise' ? ' Remember that these points are random. The method did its job, but there was nothing to find.' : ''}`;
    if (!Number.isNaN(silhouette)) {
        cards.push(scoreCard(silhouette.toFixed(2), 'silhouette score', `${left ? 'For the clustered points only. ' : ''}Near 1: tight groups far from each other. Near 0: groups that run into each other.${picture && !Number.isNaN(original) ? ` This was measured in the picture. Measured in all ${DIMS} numbers, the same clusters score ${original.toFixed(2)}.` : ''}`));
    }
    if (kinds && count) {
        const known = items.flatMap((item, i) => (item.own ? [] : [i]));
        const match = adjustedRandIndex(known.map((i) => labels[i]), known.map((i) => items[i].kind));
        cards.push(scoreCard(match.toFixed(2), 'match with the true kinds', 'The adjusted Rand index. 1: the clusters are exactly the kinds. 0: no better than chance. The method never saw the kinds.'));
    }
    const show = el('button', 'btn btn-secondary', 'Show the clusters on the map');
    show.type = 'button';
    show.addEventListener('click', () => { state.colorBy = 'cluster'; state.only = null; paintPoints(); $('map-box').scrollIntoView({ behavior: 'smooth', block: 'center' }); });

    const words = isSynthetic() ? new Map() : typicalWords(items.map((item) => item.text), labels);
    const list = Array.from({ length: count }, (_, c) => {
        const members = labels.flatMap((label, i) => (label === c + 1 ? [i] : []));
        const dot = el('span', 'dot');
        dot.dataset.cluster = c + 1;
        dot.style.background = clusterColor(c + 1);
        const button = el('button', '', dot, ' ', el('b', '', `Cluster ${c + 1}`), `: ${members.length} point${members.length === 1 ? '' : 's'}`);
        button.type = 'button';
        if (kinds) {
            const tally = new Map();
            for (const i of members) { const kind = items[i].own ? 'yours' : kinds[items[i].kind][0]; tally.set(kind, (tally.get(kind) || 0) + 1); }
            button.append(el('br'), [...tally].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([kind, m]) => `${m} ${kind.toLowerCase()}`).join(', ') + (tally.size > 3 ? ', …' : ''));
        }
        const typical = words.get(c + 1);
        if (typical?.length) button.append(el('br'), `Typical words: ${typical.join(', ')}`);
        else if (!isSynthetic()) button.append(el('br'), members.slice(0, 2).map((i) => nameOf(items[i]).slice(0, 60)).join('; '));
        button.addEventListener('click', () => { state.colorBy = 'cluster'; showOnly(c); });
        return el('li', '', button);
    });
    $('cluster-results').replaceChildren(el('div', 'scores', ...cards), ...(count ? [show] : []), el('ul', 'clusters', ...list));
    paintPoints();
    markChosenK();
}

/** Forget the scores for every k, and any that are still on their way. */
function clearKScores() {
    waitingFor.scoreK = 0;
    $('score-k').disabled = false;
    $('k-chart').replaceChildren();
    $('k-text').textContent = '';
}

function showKScores({ scores, done, last }) {
    $('score-k').disabled = !done;
    const W = chartWidth('k-chart'), H = 200, left = 46, top = 20, bottom = 40, high = Math.max(0.1, ...scores.map((s) => s.silhouette));
    const step = (W - left) / (last - 1), py = (v) => top + (H - top - bottom) * (1 - Math.max(v, 0) / high);
    const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Silhouette score for each number of clusters' });
    chart.append(svg('text', { x: left, y: 12 }, 'silhouette score'), svg('line', { class: 'grid', x1: left, x2: W, y1: py(0), y2: py(0) }));
    for (const { k, silhouette } of scores) {
        const x = left + (k - 2) * step, bar = svg('rect', { class: 'bar', x: x + step * 0.12, width: step * 0.76, y: py(silhouette), height: Math.max(1, py(0) - py(silhouette)), 'data-k': k, tabindex: 0, role: 'button', 'aria-label': `k = ${k}, silhouette ${silhouette.toFixed(3)}. Use this k.` });
        bar.append(svg('title', {}, `k = ${k}: ${silhouette.toFixed(3)}`));
        const choose = () => { $('cluster-method').value = 'kmeans'; $('k').value = chosen.k = k; $('k-value').textContent = k; showClusterKnobs(); findClusters(); };
        bar.addEventListener('click', choose);
        bar.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(); } });
        chart.append(bar);
        if (step > 18 || k % 2 === 0) chart.append(svg('text', { x: x + step / 2, y: H - 23, 'text-anchor': 'middle' }, k));
        if (step > 30) chart.append(svg('text', { x: x + step / 2, y: py(silhouette) - 4, 'text-anchor': 'middle' }, silhouette.toFixed(2)));
    }
    chart.append(svg('text', { x: (left + W) / 2, y: H - 6, 'text-anchor': 'middle' }, W < 500 ? 'number of clusters, k' : 'number of clusters, k (click a bar to use it)'));
    $('k-chart').replaceChildren(chart);
    markChosenK();
    const best = scores.reduce((a, b) => (b.silhouette > a.silhouette ? b : a)), kinds = kindsOf();
    $('k-text').textContent = !done ? `Trying k = ${scores.length + 2}…`
        : `Highest score: k = ${best.k} (${best.silhouette.toFixed(2)}).${kinds ? ` There are ${kinds.length} kinds in this collection.` : ''} ${best.silhouette < 0.1 ? 'All of these scores are low, so no value of k gives cleanly separated groups.' : 'A score can suggest a k, but a useful k also depends on what you want the groups for.'}`;
}

function markChosenK() {
    const chosen = $('cluster-method').value === 'kmeans' && state.clusters ? $('k').value : null;
    for (const bar of document.querySelectorAll('.bar')) bar.classList.toggle('chosen', bar.dataset.k === chosen);
}

function showClusterKnobs() {
    const method = $('cluster-method').value;
    for (const knob of document.querySelectorAll('.knob[data-cluster]')) knob.hidden = !knob.dataset.cluster.includes(method);
    $('about-cluster').textContent = ABOUT_CLUSTER[method];
}

// ------------------------------------------------------------------ collections and the visitor's texts

let choosing = 0;

async function chooseCollection(id) {
    const mine = ++choosing;
    $('collection').value = id;
    $('about-collection').textContent = id === 'own' ? 'Only the texts you added.' : COLLECTIONS[id].about;
    $('map-message').textContent = '';
    if (id !== 'own') {
        try {
            const base = await loadCollection(id);
            if (mine !== choosing) return;
            state.base = base;
        } catch (error) {
            if (mine === choosing) $('map-message').textContent = `This collection could not be loaded: ${error.message} Check your connection, then choose it again.`;
            $('collection').value = state.collection;
            return;
        }
    }
    state.collection = id;
    $('add-own').disabled = isSynthetic();
    $('add-own').title = isSynthetic() ? 'This collection contains numbers, not texts.' : '';
    refresh();
}

function refresh() {
    gather();
    $('own-results').replaceChildren();
    $('find').value = '';
    $('found').replaceChildren();
    paintPoints();
    showPicked();
    redraw();
}

const status = new ModelStatus($('model-status'), { onRetry: () => addOwn(lastAlone) });
let lastAlone = false, adding = false;

const ownLines = () => $('own-text').value.split('\n').map((line) => line.trim()).filter(Boolean);

async function addOwn(alone) {
    if (adding) return;
    lastAlone = alone;
    let lines = [...new Set(ownLines())];
    const notes = [], message = (text) => { $('own-message').textContent = text; };
    if (!lines.length) { message('Write or paste a text first.'); $('own-text').focus(); return; }
    if (alone && lines.length < MIN_ALONE) { message(`A map of only your texts needs at least ${MIN_ALONE} different lines. You have ${lines.length}.`); return; }
    if (lines.length > MAX_OWN) { notes.push(`Only the first ${MAX_OWN} of your ${lines.length} lines were used.`); lines = lines.slice(0, MAX_OWN); }
    if (lines.some((line) => line.length > MAX_CHARACTERS)) { notes.push(`Lines were cut to ${MAX_CHARACTERS} characters.`); lines = lines.map((line) => line.slice(0, MAX_CHARACTERS)); }
    if (lines.some((line) => (line.match(/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/gu) || []).length > line.length / 3)) notes.push('The model learned mostly from English, so texts in other scripts may land in odd places.');
    if (!alone && lines.some((line) => state.own.some((o) => o.text === line))) lines = lines.filter((line) => !state.own.some((o) => o.text === line));
    if (!lines.length) { message('These texts are already on the map.'); return; }

    adding = true;
    for (const id of ['add-own', 'only-own', 'clear-own']) $(id).disabled = true;
    message('');
    try {
        const extractor = await loadPipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { label: 'MiniLM (the sentence model)', status });
        const added = [];
        for (let i = 0; i < lines.length; i += 16) {
            message(`Embedding text ${i + 1} of ${lines.length}…`);
            const batch = lines.slice(i, i + 16), output = await extractor(batch, { pooling: 'mean', normalize: true });
            output.tolist().forEach((vector, j) => added.push({ text: batch[j], vector: Float32Array.from(vector) }));
            output.dispose?.();
        }
        if (added.some((a) => a.vector.some(Number.isNaN))) throw new Error('the model returned invalid numbers');
        if (alone) { choosing++; state.own = added; offerOwn(); state.collection = 'own'; $('collection').value = 'own'; $('about-collection').textContent = 'Only the texts you added.'; }
        else {
            if (isSynthetic()) throw new Error('this collection contains numbers, not texts. Choose another collection first');
            state.own = [...state.own, ...added].slice(-MAX_OWN);
        }
        refresh();
        state.ownFresh = added.map((a) => a.text);
        message(notes.join(' '));
    } catch (error) {
        console.error(error);
        // The status line above already explains a failed download.
        message($('model-status').dataset.state === 'error' ? '' : `Your texts could not be placed: ${error.message}.`);
    } finally {
        adding = false;
        $('only-own').disabled = $('clear-own').disabled = false;
        $('add-own').disabled = isSynthetic();
    }
}

function offerOwn() {
    if (!$('collection').querySelector('[value="own"]')) {
        const option = el('option', '', 'My texts');
        option.value = 'own';
        $('collection').append(option);
    }
}

/** After a text is added: pick it on the map and say where it landed. */
function showOwnResults() {
    if (!state.ownFresh || state.collection === 'own') { state.ownFresh = null; return; }
    const fresh = state.ownFresh, kinds = kindsOf();
    state.ownFresh = null;
    const rows = fresh.slice(0, MAX_LISTED).map((text) => {
        const i = items.findIndex((item) => item.own && item.text === text), near = byDistance(X, DIMS, i).slice(0, 5 + fresh.length);
        const list = el('ul', 'near', ...near.map((j) => {
            const button = el('button', '', nameOf(items[j]) + (kinds && !items[j].own ? ` (${kinds[items[j].kind][0].toLowerCase()})` : ''));
            button.type = 'button';
            button.title = items[j].text;
            button.addEventListener('click', () => { pick(j); $('map-box').scrollIntoView({ block: 'nearest' }); });
            return el('li', '', button, el('span', 'number', similarity(i, j).toFixed(2)));
        }));
        return el('div', 'explanation', el('h3', '', `“${text.length > 90 ? `${text.slice(0, 90)}…` : text}”`), el('p', '', `Closest texts in all ${DIMS} numbers, with cosine similarity (1 is the most alike):`), list,
            ...(similarity(i, near.find((j) => !items[j].own) ?? near[0]) < 0.3 ? [el('p', 'weak', 'Nothing in this collection is much like this text. The methods still have to put it somewhere, so do not read much into its place on the map.')] : []));
    });
    const show = el('button', 'btn btn-secondary', 'Show on the map');
    show.type = 'button';
    show.addEventListener('click', () => $('map-box').scrollIntoView({ behavior: 'smooth', block: 'center' }));
    $('own-results').replaceChildren(show, ...rows, ...(fresh.length > MAX_LISTED ? [el('p', 'small', `Only your first ${MAX_LISTED} texts are listed here. All ${fresh.length} are on the map.`)] : []));
    pick(items.findIndex((item) => item.own && item.text === fresh[0]));
}

function findText() {
    const query = $('find').value.trim().toLowerCase();
    if (!query) { $('found').replaceChildren(); return; }
    const hits = items.flatMap((item, i) => (`${item.title || ''} ${item.text}`.toLowerCase().includes(query) ? [i] : []));
    hits.sort((a, b) => Number((items[b].title || '').toLowerCase().includes(query)) - Number((items[a].title || '').toLowerCase().includes(query)));
    $('found').replaceChildren(
        el('li', '', hits.length ? `${hits.length} text${hits.length === 1 ? '' : 's'}${hits.length > 20 ? ', first 20 shown' : ''}` : 'No text contains that. This box looks for exact letters, not meaning.'),
        ...hits.slice(0, 20).map((i) => {
            const button = el('button', '', nameOf(items[i]).slice(0, 90));
            button.type = 'button';
            button.addEventListener('click', () => pick(i));
            return el('li', '', button);
        }));
}

// ------------------------------------------------------------------ controls

for (const [id, { name, size }] of Object.entries(COLLECTIONS)) {
    const option = el('option', '', `${name} (${size.toLocaleString('en-US')})`);
    option.value = id;
    $('collection').append(option);
}
$('collection').addEventListener('change', (event) => chooseCollection(event.target.value));
for (const button of document.querySelectorAll('[data-method]')) button.addEventListener('click', () => { state.method = button.dataset.method; redraw(); });
for (const button of document.querySelectorAll('[data-dims]')) button.addEventListener('click', () => { state.dims = Number(button.dataset.dims); redraw(); });
for (const [id, format] of [['perplexity', String], ['neighbors', String], ['min-dist', (v) => (+v).toFixed(2)]]) {
    let timer;
    $(id).addEventListener('input', () => {
        $(`${id}-value`).textContent = format($(id).value);
        if (id in chosen) chosen[id] = $(id).value;
        clearTimeout(timer);
        timer = setTimeout(redraw, 200);
    });
}
$('start-pca').addEventListener('click', () => { state.start = 'pca'; state.seed = 1; redraw(); });
$('start-random').addEventListener('click', () => { state.seed = state.start === 'random' ? state.seed + 1 : 1; state.start = 'random'; redraw(); });
$('zoom-in').addEventListener('click', () => view.zoomBy(1.4));
$('zoom-out').addEventListener('click', () => view.zoomBy(1 / 1.4));
$('reset-view').addEventListener('click', () => view.resetView());
$('spin').addEventListener('change', (event) => { view.spin = event.target.checked; });
$('show-names').addEventListener('change', paintPoints);
for (const chip of document.querySelectorAll('[data-color]')) {
    chip.addEventListener('click', () => {
        state.only = null;
        state.colorBy = chip.dataset.color;
        if (state.colorBy === 'cluster' && !state.clusters) findClusters();
        else paintPoints();
    });
}
$('find').addEventListener('input', findText);
$('find-form').addEventListener('submit', (event) => { event.preventDefault(); $('found').querySelector('button')?.click(); });

$('cluster-method').addEventListener('change', () => { showClusterKnobs(); findClusters(); });
$('cluster-space').addEventListener('change', () => { delete $('eps').dataset.touched; clearKScores(); findClusters(); });
for (const id of ['k', 'eps', 'min-samples']) {
    let timer;
    $(id).addEventListener('input', () => {
        if (id === 'eps') $(id).dataset.touched = 'yes';
        else $(`${id}-value`).textContent = $(id).value;
        if (id === 'k') chosen.k = $(id).value;
        clearTimeout(timer);
        timer = setTimeout(findClusters, 200);
    });
}
$('run-clusters').addEventListener('click', () => { if (state.clusters) state.clusterSeed++; findClusters(); });
$('score-k').addEventListener('click', () => {
    if ($('cluster-space').value === 'picture' && state.drawing) { clearKScores(); $('k-text').textContent = 'The picture is still changing. Press again when it is finished.'; return; }
    $('score-k').disabled = true;
    $('k-text').textContent = 'Trying k = 2…';
    send('scoreK', { layout: $('cluster-space').value === 'picture' ? state.layout : null, dims: state.layoutDims });
});

for (const idea of ['The jaguar hunts at night', 'He drives a new Jaguar', 'Jaguar', 'A goalkeeper who played for Brazil', 'This song is about a river', 'I am hungry']) {
    const chip = el('button', 'chip', idea);
    chip.type = 'button';
    chip.addEventListener('click', () => { const box = $('own-text'); if (!ownLines().includes(idea)) box.value = [...ownLines(), idea].join('\n'); });
    $('ideas').append(chip);
}
$('add-own').addEventListener('click', () => addOwn(false));
$('only-own').addEventListener('click', () => addOwn(true));
$('clear-own').addEventListener('click', () => {
    state.own = [];
    $('own-message').textContent = '';
    if (state.collection === 'own') { $('collection').querySelector('[value="own"]').remove(); chooseCollection('things'); } else refresh();
});
$('own-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2e6) { $('own-message').textContent = 'That file is larger than 2 MB. Please choose a smaller text file.'; return; }
    const text = await file.text();
    if (text.includes('\u0000')) { $('own-message').textContent = 'That does not look like a plain text file.'; return; }
    $('own-text').value = text.trim();
    $('own-message').textContent = `${ownLines().length} lines read from ${file.name}. Now add them to the map.`;
});

// Theme, shared with the rest of the site
const showThemeIcon = () => { $('theme-icon').textContent = isLight() ? '\u2600\uFE0F' : '\u{1F319}'; };
$('theme-toggle').addEventListener('click', () => {
    const next = isLight() ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
    showThemeIcon();
    paintPoints();
    for (const dot of document.querySelectorAll('.dot[data-cluster]')) dot.style.background = clusterColor(Number(dot.dataset.cluster));
});
showThemeIcon();

// Links can open a particular picture, for example ?data=noise&method=tsne&perplexity=5&dims=2
const wanted = new URLSearchParams(location.search);
if (NAMES[wanted.get('method')]) state.method = wanted.get('method');
if (['2', '3'].includes(wanted.get('dims'))) state.dims = Number(wanted.get('dims'));
for (const id of ['perplexity', 'neighbors', 'min-dist']) {
    if (wanted.has(id) && Number.isFinite(+wanted.get(id))) { $(id).value = wanted.get(id); if (id in chosen) chosen[id] = $(id).value; $(`${id}-value`).textContent = id === 'min-dist' ? (+$(id).value).toFixed(2) : $(id).value; }
}
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { view.spin = true; $('spin').checked = true; }
showClusterKnobs();
redraw();
chooseCollection(COLLECTIONS[wanted.get('data')] ? wanted.get('data') : 'things');
