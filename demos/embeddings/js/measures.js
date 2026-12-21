/**
 * How faithful is a picture? Compare distances among the original vectors with
 * distances in the reduced layout.
 */
import { nearestNeighbors, seededRandom } from './dimension-reducer.js';

/** Average share of each point's k nearest neighbors that are still among its k nearest in the layout. */
export function neighborsKept(D, E, n, k) {
    const before = nearestNeighbors(D, n, k), after = nearestNeighbors(E, n, k);
    let kept = 0;
    for (let i = 0; i < n; i++) {
        const originals = new Set(before.subarray(i * k, i * k + k));
        for (let r = 0; r < k; r++) if (originals.has(after[i * k + r])) kept++;
    }
    return kept / (n * k);
}

/** Ranks from 1, with ties sharing their average rank. */
export function ranks(values) {
    const order = Uint32Array.from(values, (_, i) => i).sort((a, b) => values[a] - values[b]);
    const out = new Float64Array(values.length);
    for (let i = 0; i < order.length;) {
        let j = i;
        while (j + 1 < order.length && values[order[j + 1]] === values[order[i]]) j++;
        for (let k = i; k <= j; k++) out[order[k]] = (i + j) / 2 + 1;
        i = j + 1;
    }
    return out;
}

/** Spearman rank correlation. */
export function rankCorrelation(x, y) {
    const a = ranks(x), b = ranks(y), mean = (x.length + 1) / 2;
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < a.length; i++) {
        const p = a[i] - mean, q = b[i] - mean;
        ab += p * q; aa += p * p; bb += q * q;
    }
    return ab / Math.sqrt(aa * bb);
}

export const MAX_PAIRS = 200000;

/** Rank correlation between all pairwise distances (a random 200,000 of them when there are more). */
export function distanceAgreement(D, E, n) {
    const pairs = n * (n - 1) / 2;
    const x = new Float64Array(Math.min(pairs, MAX_PAIRS)), y = new Float64Array(x.length);
    if (pairs <= MAX_PAIRS) {
        let at = 0;
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++, at++) { x[at] = D[i * n + j]; y[at] = E[i * n + j]; }
    } else {
        const random = seededRandom(7);
        for (let at = 0; at < x.length;) {
            const i = Math.floor(random() * n), j = Math.floor(random() * n);
            if (i === j) continue;
            x[at] = D[i * n + j]; y[at] = E[i * n + j]; at++;
        }
    }
    return rankCorrelation(x, y);
}

/**
 * Adjusted Rand index: how well two groupings agree, corrected for chance
 * (0 = what chance gives, 1 = the same groups).
 */
export function adjustedRandIndex(a, b) {
    const cells = new Map(), rows = new Map(), columns = new Map();
    const add = (map, key) => map.set(key, (map.get(key) || 0) + 1);
    a.forEach((label, i) => { add(cells, `${label}\u0000${b[i]}`); add(rows, label); add(columns, b[i]); });
    const pairs = (map) => [...map.values()].reduce((sum, c) => sum + c * (c - 1) / 2, 0);
    const together = pairs(cells), inA = pairs(rows), inB = pairs(columns);
    const expected = inA * inB / (a.length * (a.length - 1) / 2), most = (inA + inB) / 2;
    return most === expected ? 1 : (together - expected) / (most - expected);
}
