/**
 * The four ways of turning a sentence into numbers. No browser features are used here, so that the
 * page, the script that prepares the stored vectors and the tests all run the same code.
 */
import { words } from './text.js';

export const METHODS = [
    { id: 'tfidf', name: 'Word counts (TF-IDF)', short: 'TF-IDF', color: 'orange' },
    { id: 'glove', name: 'Average of GloVe word vectors', short: 'GloVe average', color: 'violet', length: 300, megabytes: 9 },
    { id: 'bert', name: 'Average of BERT token vectors', short: 'BERT average', color: 'blue', length: 768, megabytes: 97 },
    { id: 'minilm', name: 'MiniLM sentence vector', short: 'MiniLM', color: 'green', length: 384, megabytes: { webgpu: 46, wasm: 23 } }
];
export const methodById = Object.fromEntries(METHODS.map((m) => [m.id, m]));

export const BERT = { id: 'Xenova/bert-base-uncased', dtype: 'q4f16', layers: 12, width: 768 };
export const MINILM = { id: 'Xenova/all-MiniLM-L6-v2' };

export function cosine(a, b) {
    let dot = 0, aa = 0, bb = 0;
    for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
    return aa && bb ? dot / Math.sqrt(aa * bb) : 0;
}

/* ---- word counts ---- */

/** Weights words by how rare they are in a collection of articles. */
export class TfIdf {
    /** @param {{documents: number, words: Object<string, number>}} counts how many articles contain each word */
    constructor({ documents, words: counts }) {
        this.documents = documents;
        this.counts = new Map(Object.entries(counts));
    }

    /** Inverse document frequency, smoothed as in scikit-learn. Unseen words get the highest weight. */
    idf(word) { return Math.log((1 + this.documents) / (1 + (this.counts.get(word) ?? 0))) + 1; }

    /** @returns {Map<string, number>} one number per different word; every other word in the language is 0 */
    vector(text) {
        const vector = new Map();
        for (const word of words(text)) vector.set(word, (vector.get(word) ?? 0) + this.idf(word));
        return vector;
    }

    similarity(a, b) {
        const [x, y] = [this.vector(a), this.vector(b)];
        const all = [...new Set([...x.keys(), ...y.keys()])];
        return cosine(all.map((w) => x.get(w) ?? 0), all.map((w) => y.get(w) ?? 0));
    }
}

/* ---- averages ---- */

/** Average the vectors of the words GloVe knows. `glove` is an EmbeddingModel from the analogies demo. */
export function averageGlove(glove, text) {
    const known = [], missing = [];
    for (const word of words(text)) (glove.hasWord(word) ? known : missing).push(word);
    if (!known.length) return { vector: null, known, missing };
    const vector = new Float32Array(glove.dimensions);
    for (const word of known) {
        const row = glove.indexOf(word) * glove.dimensions;
        for (let j = 0; j < vector.length; j++) vector[j] += glove.data[row + j] / known.length;
    }
    return { vector, known, missing };
}

/** Average some rows of a table stored as one long list. */
export function averageRows(table, width, rows) {
    const vector = new Float32Array(width);
    for (const row of rows) for (let j = 0; j < width; j++) vector[j] += table[row * width + j] / rows.length;
    return vector;
}

/* ---- numbers small enough to store ---- */

/** Round to whole numbers from -127 to 127. The scale is lost, which cosine similarity ignores. */
export function toBytes(vector) {
    let most = 0;
    for (const v of vector) most = Math.max(most, Math.abs(v));
    return Int8Array.from(vector, (v) => Math.round((v * 127) / most));
}
