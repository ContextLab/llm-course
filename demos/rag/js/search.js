/** Finding chunks: by meaning (embeddings and cosine similarity), by keyword (BM25), or both. */

/** Cosine similarity: 1 for the same direction, 0 for unrelated, 0 if either vector is empty of information. */
export function cosineSimilarity(a, b) {
    if (a.length !== b.length) throw new Error('Vectors must have same length');
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    return normA && normB ? dot / Math.sqrt(normA * normB) : 0;
}

/** Best first; equal scores keep document order. */
const ranked = (results) => results.sort((a, b) => b.score - a.score || a.chunk.id - b.chunk.id);

/** Compare the question's vector with every chunk's vector. */
export function searchByMeaning(chunks, vectors, queryVector) {
    return ranked(chunks.map((chunk, i) => ({ chunk, score: cosineSimilarity(vectors[i], queryVector) })));
}

// Very common English words match almost everything and say nothing about the topic.
const STOPWORDS = new Set(('a an and are as at be been being but by can could did do does doing for from had has have how i if in into is it its '
    + 'may me might must my of on or our shall should so than that the their them then there these they this those to us was we were '
    + 'what when where which who whom whose why will with would you your').split(' '));

/** Lower-case words. "E-417" and "don't" stay whole. There is no stemming: "cut" and "cutting" are different words. */
export function terms(text) {
    return Array.from(text.toLowerCase().replace(/’/g, "'").matchAll(/[\p{L}\p{N}]+(?:[-'.][\p{L}\p{N}]+)*/gu), (match) => match[0])
        .filter((term) => !STOPWORDS.has(term));
}

/** BM25 with the usual constants. Rare words count for more, repeats count for less and less, long chunks are marked down. */
export class KeywordIndex {
    constructor(chunks, { k1 = 1.2, b = 0.75 } = {}) {
        this.chunks = chunks;
        this.k1 = k1;
        this.b = b;
        this.documentFrequency = new Map();
        this.entries = chunks.map((chunk) => {
            const counts = new Map();
            const words = terms(chunk.text);
            for (const word of words) counts.set(word, (counts.get(word) || 0) + 1);
            for (const word of counts.keys()) this.documentFrequency.set(word, (this.documentFrequency.get(word) || 0) + 1);
            return { counts, length: words.length };
        });
        this.averageLength = this.entries.reduce((sum, entry) => sum + entry.length, 0) / (chunks.length || 1);
    }

    idf(term) {
        const n = this.documentFrequency.get(term) || 0;
        return Math.log(1 + (this.chunks.length - n + 0.5) / (n + 0.5));
    }

    /** Only chunks that share a word with the question. `parts` shows how much each word added. */
    search(query) {
        const queryTerms = [...new Set(terms(query))];
        const results = [];
        this.entries.forEach(({ counts, length }, i) => {
            const parts = [];
            for (const term of queryTerms) {
                const tf = counts.get(term);
                if (!tf) continue;
                parts.push({ term, score: this.idf(term) * tf * (this.k1 + 1) / (tf + this.k1 * (1 - this.b + this.b * length / this.averageLength)) });
            }
            if (parts.length) results.push({ chunk: this.chunks[i], score: parts.reduce((sum, part) => sum + part.score, 0), parts });
        });
        return ranked(results);
    }
}

/**
 * Reciprocal rank fusion: a chunk earns 1 / (60 + rank) from each list it appears in.
 * Ranks are used because cosine similarities and BM25 scores are on different scales.
 */
export function fuse(lists, depth = 20) {
    const scores = new Map();
    for (const list of lists) {
        list.slice(0, depth).forEach(({ chunk }, i) => {
            const entry = scores.get(chunk.id) || { chunk, score: 0 };
            entry.score += 1 / (60 + i + 1);
            scores.set(chunk.id, entry);
        });
    }
    return ranked([...scores.values()]);
}

/** A short key for a text, so that a stored vector can never be used for a different text (53-bit cyrb53 hash). */
export function textKey(text) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ code, 2654435761);
        h2 = Math.imul(h2 ^ code, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export const DIMENSIONS = 384;

/** Read a file made by data/build-vectors.mjs: one signed byte per number, plus the key of each text. */
export function unpackVectors(keys, buffer) {
    const bytes = new Int8Array(buffer);
    if (bytes.length !== keys.length * DIMENSIONS) throw new Error('The stored vectors do not match their list of texts.');
    return new Map(keys.map((key, i) => [key, bytes.subarray(i * DIMENSIONS, (i + 1) * DIMENSIONS)]));
}
