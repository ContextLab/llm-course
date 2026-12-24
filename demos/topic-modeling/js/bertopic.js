/**
 * The BERTopic recipe (Grootendorst, 2022): embed each document with a sentence encoder,
 * squeeze the embeddings to a few dimensions (UMAP), group nearby documents (HDBSCAN),
 * then describe each group by the words that set it apart (class-based TF-IDF).
 * The embeddings come from the page; the other three steps are here.
 */

import { UMAP } from './vendor/umap-js.js';
import { seededRandom } from './text.js';

const squaredDistance = (a, b) => {
    let sum = 0;
    for (let i = 0; i < a.length; i++) { const x = a[i] - b[i]; sum += x * x; }
    return sum;
};

/** Scale every row to length 1, in place. */
export function normalizeRows(rows) {
    for (const row of rows) {
        let length = 0;
        for (const x of row) length += x * x;
        length = Math.sqrt(length) || 1;
        for (let i = 0; i < row.length; i++) row[i] /= length;
    }
    return rows;
}

/** Each row's k nearest rows (itself first) by cosine distance; rows must have length 1. */
export function nearestNeighbors(rows, k, onProgress) {
    const n = rows.length, dims = rows[0].length;
    const flat = new Float32Array(n * dims);
    rows.forEach((row, i) => flat.set(row, i * dims));
    const knnIndices = [], knnDistances = [];
    const similarity = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const a = i * dims;
        for (let j = 0; j < n; j++) {
            const b = j * dims;
            let dot = 0;
            for (let c = 0; c < dims; c++) dot += flat[a + c] * flat[b + c];
            similarity[j] = dot;
        }
        similarity[i] = Infinity;
        const best = []; // indices, most similar first
        for (let j = 0; j < n; j++) {
            if (best.length === k && similarity[j] <= similarity[best[k - 1]]) continue;
            let at = best.length;
            while (at > 0 && similarity[best[at - 1]] < similarity[j]) at--;
            best.splice(at, 0, j);
            if (best.length > k) best.pop();
        }
        knnIndices.push(best);
        knnDistances.push(best.map((j) => (j === i ? 0 : Math.max(0, 1 - similarity[j]))));
        if (onProgress && i % 100 === 0) onProgress(i / n);
    }
    return { knnIndices, knnDistances };
}

/** UMAP with BERTopic's settings (15 neighbors, min_dist 0). Returns one point per row. */
export async function umapProject(rows, neighbors, { dims, seed = 1, onProgress } = {}) {
    const umap = new UMAP({
        nComponents: dims, nNeighbors: neighbors.knnIndices[0].length, minDist: 0,
        nEpochs: rows.length > 500 ? 300 : 500, random: seededRandom(seed)
    });
    umap.setPrecomputedKNN(neighbors.knnIndices, neighbors.knnDistances);
    const epochs = umap.initializeFit(rows);
    for (let epoch = 0; epoch < epochs; epoch++) {
        umap.step();
        if (epoch % 20 === 0) await onProgress?.(epoch / epochs);
    }
    return umap.getEmbedding();
}

/**
 * HDBSCAN (Campello, Moulavi & Sander, 2013). Finds dense groups, however many there are, and
 * leaves points in sparse regions out. selection 'leaf' keeps the finest groups that are big
 * enough; 'eom' ("excess of mass", the library's default) prefers groups that persist longest.
 * @returns {Int32Array} a cluster number per point, -1 for points in no cluster
 */
export function hdbscan(points, { minClusterSize = 10, minSamples = minClusterSize, selection = 'eom' } = {}) {
    const n = points.length;
    const labels = new Int32Array(n).fill(-1);
    if (n < 2 * minClusterSize) return labels;

    // Core distance: how far to the minSamples-th nearest point (counting the point itself).
    const core = new Float64Array(n);
    const row = new Float64Array(n);
    const nth = Math.min(minSamples, n) - 1;
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) row[j] = squaredDistance(points[i], points[j]);
        core[i] = Math.sqrt(Float64Array.from(row).sort()[nth]);
    }

    // Minimum spanning tree over mutual reachability distances (Prim's algorithm).
    const edges = [];
    const best = new Float64Array(n).fill(Infinity);
    const from = new Int32Array(n);
    const done = new Uint8Array(n);
    for (let current = 0, step = 1; step < n; step++) {
        done[current] = 1;
        let next = -1;
        for (let j = 0; j < n; j++) {
            if (done[j]) continue;
            const reach = Math.max(core[current], core[j], Math.sqrt(squaredDistance(points[current], points[j])));
            if (reach < best[j]) { best[j] = reach; from[j] = current; }
            if (next < 0 || best[j] < best[next]) next = j;
        }
        edges.push([from[next], next, best[next]]);
        current = next;
    }
    edges.sort((a, b) => a[2] - b[2]);

    // Single-linkage tree: node n + i joins two nodes at distance edges[i][2].
    const total = 2 * n - 1;
    const parent = Int32Array.from({ length: total }, (_, i) => i);
    const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const left = new Int32Array(total), right = new Int32Array(total), size = new Int32Array(total).fill(1, 0, n);
    const height = new Float64Array(total);
    edges.forEach(([a, b, distance], i) => {
        const node = n + i;
        left[node] = find(a); right[node] = find(b);
        parent[left[node]] = node; parent[right[node]] = node;
        size[node] = size[left[node]] + size[right[node]];
        height[node] = distance;
    });
    const pointsUnder = (node) => {
        const out = [], stack = [node];
        while (stack.length) {
            const x = stack.pop();
            if (x < n) out.push(x); else stack.push(left[x], right[x]);
        }
        return out;
    };

    // Condense: walking down from the root, a split counts only if both sides are big enough.
    const clusters = [{ birth: 0, parent: -1, children: [], stability: 0, points: [] }];
    const stack = [[total - 1, 0]];
    while (stack.length) {
        const [node, id] = stack.pop();
        const lambda = height[node] > 0 ? 1 / height[node] : 1e12;
        const cluster = clusters[id];
        const sides = [left[node], right[node]];
        const big = sides.filter((side) => size[side] >= minClusterSize);
        if (big.length === 2) {
            for (const side of sides) {
                cluster.stability += (lambda - cluster.birth) * size[side];
                cluster.children.push(clusters.length);
                stack.push([side, clusters.length]);
                clusters.push({ birth: lambda, parent: id, children: [], stability: 0, points: [] });
            }
        } else {
            for (const side of sides) {
                if (big.includes(side)) { stack.push([side, id]); continue; }
                cluster.stability += (lambda - cluster.birth) * size[side];
                cluster.points.push(...pointsUnder(side));
            }
        }
    }

    // Leaf: keep clusters that never split. Excess of mass: keep a cluster if it is more stable
    // than the best choice among its descendants. The root never counts.
    const chosen = new Array(clusters.length).fill(false);
    for (let id = clusters.length - 1; id > 0; id--) {
        const cluster = clusters[id];
        const below = cluster.children.reduce((sum, child) => sum + clusters[child].stability, 0);
        if (cluster.children.length && (selection === 'leaf' || below > cluster.stability)) cluster.stability = below;
        else chosen[id] = true;
    }
    let count = 0;
    const assign = (id, label) => {
        if (label < 0 && chosen[id]) label = count++;
        if (label >= 0) for (const p of clusters[id].points) labels[p] = label;
        for (const child of clusters[id].children) assign(child, label);
    };
    assign(0, -1);
    return labels;
}

/** Renumber clusters so that 0 is the largest, as BERTopic does. */
export function sortBySize(labels) {
    const sizes = new Map();
    for (const label of labels) if (label >= 0) sizes.set(label, (sizes.get(label) || 0) + 1);
    const order = [...sizes.keys()].sort((a, b) => sizes.get(b) - sizes.get(a) || a - b);
    const rank = new Map(order.map((label, i) => [label, i]));
    return { labels: Int32Array.from(labels, (x) => (x < 0 ? -1 : rank.get(x))), sizes: order.map((x) => sizes.get(x)) };
}

/**
 * Class-based TF-IDF: treat each group as one long document. A word scores high when it is a big
 * share of the group's words and rare across all groups:  tf(word, group) * log(1 + A / f(word)),
 * with A the average number of words per group and f the word's count over all groups.
 * @returns {Float64Array[]} one score per vocabulary word, for each group
 */
export function classTfidf(corpus, labels, numGroups) {
    const V = corpus.words.length;
    const counts = Array.from({ length: numGroups }, () => new Float64Array(V));
    const totals = new Float64Array(numGroups);
    const overall = new Float64Array(V);
    for (let d = 0; d < corpus.numDocs; d++) {
        const group = labels[d];
        if (group < 0) continue;
        for (let i = corpus.docStart[d]; i < corpus.docStart[d + 1]; i++) {
            counts[group][corpus.wordIds[i]]++;
            overall[corpus.wordIds[i]]++;
            totals[group]++;
        }
    }
    const average = totals.reduce((a, b) => a + b, 0) / numGroups;
    counts.forEach((row, g) => {
        for (let w = 0; w < V; w++) row[w] = row[w] ? (row[w] / totals[g]) * Math.log(1 + average / overall[w]) : 0;
    });
    return counts;
}
