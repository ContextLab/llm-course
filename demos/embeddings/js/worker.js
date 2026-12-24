/**
 * Runs the slow calculations off the main thread. Messages in:
 *   {type: 'data', X, n, d}                         new collection
 *   {type: 'reduce', id, method, dims, ...settings} make a layout; frames are posted as it moves
 *   {type: 'cluster', id, method, layout, dims, ...}
 *   {type: 'scoreK', id, layout, dims}
 * A newer request of the same type cancels the older one. A new collection cancels everything.
 */
import { distanceMatrix, nearestNeighbors, pca, tsne, umap, seededRandom } from './dimension-reducer.js';
import { ClusteringEngine } from './clustering.js';
import { neighborsKept, distanceAgreement } from './measures.js';

let data = null;
const latest = {};

/** Let waiting messages in (a zero timeout would cost 4 ms each time). */
const channel = new MessageChannel();
const waiting = [];
channel.port1.onmessage = () => waiting.shift()();
const pause = () => new Promise((resolve) => { waiting.push(resolve); channel.port2.postMessage(0); });

const distances = () => (data.D ||= distanceMatrix(data.X, data.n, data.d));
/** The size of neighborhood used to judge a layout: ten, or fewer in a very small collection. */
const neighborhood = (n) => Math.max(2, Math.min(10, Math.floor(n / 6)));

async function reduce({ id, method, dims, perplexity, neighbors, minDist, start, seed }) {
    const { X, n, d } = data;
    const mine = () => latest.reduce === id;
    data.pca ||= pca(X, n, d, 3);
    const { shares } = data.pca;
    const flat = new Float64Array(n * dims);
    for (let i = 0; i < n; i++) for (let c = 0; c < dims; c++) flat[i * dims + c] = data.pca.layout[i * 3 + c];

    let layout = flat, extra = {};
    if (method !== 'pca') {
        let last = performance.now();
        const onFrame = async (Y, fraction) => {
            const now = performance.now();
            if (now - last < 33) return true;
            last = now;
            postMessage({ type: 'frame', id, layout: Float32Array.from(Y), fraction });
            await pause();
            return mine();
        };
        const from = start === 'pca' ? flat : null;
        const result = method === 'tsne'
            ? await tsne(distances(), n, dims, { perplexity, start: from, seed, onFrame })
            : await umap(distances(), n, dims, { neighbors, minDist, start: from, seed, onFrame });
        if (!result) return;
        layout = result.layout;
        if (method === 'tsne') extra = { divergence: result.divergence };
    }
    if (!mine()) return;
    const E = distanceMatrix(layout, n, dims), D = distances(), k = neighborhood(n);
    postMessage({
        type: 'layout', id, layout: Float32Array.from(layout),
        scores: { k, kept: neighborsKept(D, E, n, k), chance: k / (n - 1), agreement: distanceAgreement(D, E, n), shares, ...extra }
    });
}

/** Rows and distances for clustering, either of the original vectors or of the picture. */
function space(layout, dims) {
    const { n } = data, X = layout || data.X, d = layout ? dims : data.d;
    const D = layout ? distanceMatrix(layout, n, dims) : distances();
    return { rows: Array.from({ length: n }, (_, i) => X.subarray(i * d, i * d + d)), D, between: (i, j) => D[i * n + j] };
}

async function cluster({ id, method, layout, dims, k, eps, minSamples, seed }) {
    const { n } = data, { rows, D, between } = space(layout, dims);
    const engine = new ClusteringEngine(seededRandom(seed));
    let labels, range = null, radius = null;
    if (method === 'kmeans') labels = (await engine.kmeans(rows, Math.min(k, n), 100, n > 1000 ? 5 : 10)).map((c) => c + 1);
    else if (method === 'hierarchical') labels = (await engine.hierarchicalClustering(rows, Math.min(k, n), 'average', between)).map((c) => c + 1);
    else {
        // Offer distances that matter here: from a very close pair up to an ordinary one.
        const sample = Float32Array.from({ length: 20000 }, (_, s) => {
            const i = Math.floor(engine.random() * n), j = (i + 1 + Math.floor(engine.random() * (n - 1))) % n;
            return D[i * n + j];
        }).sort();
        const reach = Math.min(minSamples - 1, n - 1), near = nearestNeighbors(D, n, reach);
        const kth = Float32Array.from({ length: n }, (_, i) => D[i * n + near[i * reach + reach - 1]]).sort();
        range = { low: Math.min(kth[0], sample[100]), high: sample[12000], suggested: kth[Math.floor(n * 0.6)] };
        radius = eps === null ? range.suggested : range.low + (range.high - range.low) * eps;
        labels = await engine.dbscan(rows, radius, minSamples, between);
    }
    if (latest.cluster !== id) return;
    const inside = labels.flatMap((label, i) => (label > 0 ? [i] : []));
    const silhouette = engine.computeSilhouetteScore(inside, inside.map((i) => labels[i]), (a, b) => D[inside[a] * n + inside[b]]);
    // The same clusters judged by the original distances, to show what the picture exaggerates.
    const full = distances();
    const original = layout ? engine.computeSilhouetteScore(inside, inside.map((i) => labels[i]), (a, b) => full[inside[a] * n + inside[b]]) : silhouette;
    postMessage({ type: 'clusters', id, labels, silhouette, original, range, radius });
}

async function scoreK({ id, layout, dims }) {
    const { rows, between } = space(layout, dims);
    const scores = [];
    const last = Math.min(20, data.n - 1);
    for (let k = 2; k <= last; k++) {
        const engine = new ClusteringEngine(seededRandom(k));
        const labels = await engine.kmeans(rows, k, 100, data.n > 1000 ? 2 : 5);
        await pause();
        if (latest.scoreK !== id) return;
        scores.push({ k, silhouette: engine.computeSilhouetteScore(rows, labels, between) });
        postMessage({ type: 'scoresK', id, scores, done: k === last, last });
    }
}

const jobs = { reduce, cluster, scoreK };

onmessage = async ({ data: message }) => {
    if (message.type === 'data') {
        data = { X: message.X, n: message.n, d: message.d };
        for (const job of Object.keys(jobs)) latest[job] = null;
        return;
    }
    latest[message.type] = message.id;
    await pause(); // when several requests wait in line, only the last one should do any work
    if (latest[message.type] !== message.id) return;
    try {
        await jobs[message.type](message);
    } catch (error) {
        console.error(error);
        postMessage({ type: 'error', id: message.id, job: message.type, message: error.message });
    }
};
