/** Measures used to compare topics and runs, and to place topics on a map. */

import { symmetricEigen } from './lsa.js';

/** exp(entropy): how many equally likely options would be this uncertain. 1 = all on one, n = spread over n. */
export function effectiveNumber(p) {
    let entropy = 0;
    for (const x of p) if (x > 0) entropy -= x * Math.log(x);
    return Math.exp(entropy);
}

/** Jensen-Shannon distance between two distributions: 0 = identical, 1 = nothing in common. */
export function jensenShannon(p, q) {
    let sum = 0;
    for (let i = 0; i < p.length; i++) {
        const m = (p[i] + q[i]) / 2;
        if (p[i] > 0) sum += p[i] * Math.log2(p[i] / m) / 2;
        if (q[i] > 0) sum += q[i] * Math.log2(q[i] / m) / 2;
    }
    return Math.sqrt(Math.max(0, sum));
}

/** Classical multidimensional scaling: 2D points whose distances match a distance matrix as well as possible. */
export function classicalMDS(distances) {
    const n = distances.length;
    if (n < 3) return distances.map((_, i) => [i ? distances[0][i] : 0, 0]);
    const squared = distances.map((row) => row.map((x) => x * x));
    const rowMean = squared.map((row) => row.reduce((a, b) => a + b, 0) / n);
    const mean = rowMean.reduce((a, b) => a + b, 0) / n;
    const centered = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) centered[i * n + j] = -(squared[i][j] - rowMean[i] - rowMean[j] + mean) / 2;
    const { values, vectors } = symmetricEigen(centered, n);
    const axis = (c) => Array.from(vectors[c], (x) => x * Math.sqrt(Math.max(0, values[c])));
    const x = axis(0), y = axis(1);
    return x.map((_, i) => [x[i], y[i]]);
}

/**
 * Topic coherence: how much more often than chance a topic's top words share a document.
 * Mean normalized pointwise mutual information (NPMI) over word pairs: 1 = always together,
 * 0 = as often as chance, -1 = never together.
 */
export class Coherence {
    constructor({ numDocs, docStart, wordIds, words }) {
        this.numDocs = numDocs;
        this.docsOf = Array.from(words, () => []);
        for (let d = 0; d < numDocs; d++) {
            for (const w of new Set(wordIds.subarray(docStart[d], docStart[d + 1]))) this.docsOf[w].push(d);
        }
        this.cache = new Map();
    }

    pair(a, b) {
        if (a > b) [a, b] = [b, a];
        const key = a * this.docsOf.length + b;
        if (!this.cache.has(key)) {
            const A = this.docsOf[a], B = this.docsOf[b];
            let both = 0;
            for (let i = 0, j = 0; i < A.length && j < B.length;) {
                if (A[i] === B[j]) { both++; i++; j++; } else if (A[i] < B[j]) i++; else j++;
            }
            const p = both / this.numDocs;
            this.cache.set(key, both === 0 ? -1 : both === this.numDocs ? 1
                : Math.log(p / ((A.length / this.numDocs) * (B.length / this.numDocs))) / -Math.log(p));
        }
        return this.cache.get(key);
    }

    /** @param {number[]} topWords word ids, best first */
    of(topWords) {
        let sum = 0, pairs = 0;
        for (let i = 0; i < topWords.length; i++) for (let j = 0; j < i; j++) { sum += this.pair(topWords[i], topWords[j]); pairs++; }
        return pairs ? sum / pairs : NaN;
    }
}
