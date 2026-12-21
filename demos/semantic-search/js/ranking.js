/** Search by meaning, combining two rankings, and measuring how good a ranking is. */

export const DIMS = 384;
export const cosine = (a, b) => { // both vectors have length 1, so the dot product is the cosine
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
};

/** Scale a vector to length 1. */
export function unit(values) {
    let sum = 0;
    for (const x of values) sum += x * x;
    const length = Math.sqrt(sum) || 1;
    return Float32Array.from(values, (x) => x / length);
}

/** Split the bytes of ../topic-modeling/data/embeddings.bin into one unit vector per document. */
export function unpackVectors(buffer, count) {
    const bytes = new Int8Array(buffer, 0, count * DIMS);
    return Array.from({ length: count }, (_, i) => unit(bytes.subarray(i * DIMS, (i + 1) * DIMS)));
}

/** The cosine similarity of a query to every document, best first. Documents without a vector are left out. */
export function rankByMeaning(queryVector, vectors) {
    const ranking = [];
    vectors.forEach((vector, index) => { if (vector) ranking.push({ index, score: cosine(queryVector, vector) }); });
    return ranking.sort((a, b) => b.score - a.score || a.index - b.index);
}

export const RRF_K = 60;
export const RRF_DEPTH = 100;

/**
 * Reciprocal rank fusion (Cormack, Clarke and Buettcher, 2009): a document gets 1 / (60 + rank)
 * from every ranking that has it in its top 100. Scores are never compared, only ranks.
 */
export function fuse(rankings, { k = RRF_K, depth = RRF_DEPTH } = {}) {
    const fused = new Map();
    rankings.forEach((ranking, which) => ranking.slice(0, depth).forEach(({ index }, i) => {
        const entry = fused.get(index) || { index, score: 0, ranks: rankings.map(() => null) };
        entry.score += 1 / (k + i + 1);
        entry.ranks[which] = i + 1;
        fused.set(index, entry);
    }));
    return [...fused.values()].sort((a, b) => b.score - a.score || a.index - b.index);
}

/** Share of the first k places that hold a relevant document. Empty places count as misses. */
export const precisionAtK = (indices, relevant, k) => indices.slice(0, k).filter((i) => relevant.has(i)).length / k;

/** 1 / rank of the first relevant document, or 0 when there is none among the first `depth`. */
export function reciprocalRank(indices, relevant, depth = 10) {
    const place = indices.slice(0, depth).findIndex((i) => relevant.has(i));
    return place < 0 ? 0 : 1 / (place + 1);
}
