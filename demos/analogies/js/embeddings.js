/**
 * Word vectors: lookup, arithmetic, nearest words and analogies.
 *
 * Every vector is scaled to length 1 when the model is set up, so the cosine
 * similarity of two words is just the dot product of their rows.
 */

/** How a typed word is looked up: no case, no outer spaces, "computer programmer" -> "computer_programmer". */
export function toKey(word) {
    return String(word).normalize('NFC').trim().toLowerCase().replace(/\s+/g, '_');
}

/** How a stored word is shown: "computer_programmer" -> "computer programmer". */
export const toDisplay = (word) => word.replace(/_/g, ' ');

export class EmbeddingModel {
    /**
     * @param {Object<string, number[]>|{words: string[], data: ArrayLike<number>}} embeddings
     *   either {word: vector, ...} or a word list plus one flat array holding a row per word
     */
    constructor(embeddings) {
        if (Array.isArray(embeddings.words) && ArrayBuffer.isView(embeddings.data)) {
            this.words = embeddings.words;
            this.data = embeddings.data;
            this.dimensions = this.data.length / this.words.length;
        } else {
            this.words = Object.keys(embeddings);
            this.data = Object.values(embeddings).flat();
            this.dimensions = this.words.length ? this.data.length / this.words.length : 0;
        }
        if (!Number.isInteger(this.dimensions)) throw new Error('The word list and the vectors do not match.');
        this.vocabularySize = this.words.length;
        this.index = new Map();
        this.words.forEach((word, i) => { if (!this.index.has(toKey(word))) this.index.set(toKey(word), i); });
    }

    async initialize() {
        const { data, dimensions: d, vocabularySize: n } = this;
        this.normalizedVectors = new Float32Array(n * d);
        for (let i = 0; i < n; i++) {
            let sum = 0;
            for (let j = i * d; j < (i + 1) * d; j++) sum += data[j] * data[j];
            const scale = sum ? 1 / Math.sqrt(sum) : 0;
            for (let j = i * d; j < (i + 1) * d; j++) this.normalizedVectors[j] = data[j] * scale;
        }
        return true;
    }

    /** Position of a word in the frequency-ordered list, or -1. */
    indexOf(word) { return this.index.get(toKey(word)) ?? -1; }

    hasWord(word) { return this.indexOf(word) >= 0; }

    /** The stored vector, or null. */
    getVector(word) {
        const i = this.indexOf(word);
        return i < 0 ? null : Array.from(this.data.slice(i * this.dimensions, (i + 1) * this.dimensions));
    }

    /** The vector scaled to length 1, or null. */
    getUnitVector(word) {
        const i = this.indexOf(word);
        return i < 0 ? null : Array.from(this.normalizedVectors.subarray(i * this.dimensions, (i + 1) * this.dimensions));
    }

    // Vector arithmetic ----------------------------------------------------

    vectorAdd(v1, v2) { return v1.map((x, i) => x + v2[i]); }
    vectorSubtract(v1, v2) { return v1.map((x, i) => x - v2[i]); }
    dotProduct(v1, v2) { return v1.reduce((sum, x, i) => sum + x * v2[i], 0); }
    vectorMagnitude(v) { return Math.sqrt(this.dotProduct(v, v)); }

    normalize(v) {
        const magnitude = this.vectorMagnitude(v);
        return magnitude === 0 ? v : v.map((x) => x / magnitude);
    }

    cosineSimilarity(v1, v2) {
        const magnitudes = this.vectorMagnitude(v1) * this.vectorMagnitude(v2);
        return magnitudes === 0 ? 0 : this.dotProduct(v1, v2) / magnitudes;
    }

    computeMean(vectors) {
        return vectors[0].map((_, j) => vectors.reduce((sum, v) => sum + v[j], 0) / vectors.length);
    }

    // Search ---------------------------------------------------------------

    /** Cosine similarity of a vector to every word, in word order. */
    similarities(target) {
        const { normalizedVectors: rows, dimensions: d, vocabularySize: n } = this;
        const t = Float32Array.from(this.normalize(Array.from(target)));
        const out = new Float32Array(n);
        const even = d - d % 4;
        for (let i = 0, p = 0; i < n; i++, p += d) {
            // Four running sums at once run faster than one.
            let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
            for (let j = 0; j < even; j += 4) {
                s0 += rows[p + j] * t[j];
                s1 += rows[p + j + 1] * t[j + 1];
                s2 += rows[p + j + 2] * t[j + 2];
                s3 += rows[p + j + 3] * t[j + 3];
            }
            for (let j = even; j < d; j++) s0 += rows[p + j] * t[j];
            out[i] = s0 + s1 + s2 + s3;
        }
        return out;
    }

    /** The k words nearest to a vector, best first. */
    findNearestNeighbors(target, k, excludeWords = new Set()) {
        const skip = new Set([...excludeWords].map((w) => this.indexOf(w)));
        const scores = this.similarities(target);
        const best = [];
        for (let i = 0; i < scores.length && k > 0; i++) {
            if (skip.has(i) || (best.length === k && scores[i] <= best[k - 1].similarity)) continue;
            let at = best.length;
            while (at > 0 && best[at - 1].similarity < scores[i]) at--;
            best.splice(at, 0, { word: this.words[i], similarity: scores[i] });
            if (best.length > k) best.pop();
        }
        return best;
    }

    /** Words nearest to a word (not counting itself), or null if it is unknown. */
    findSimilar(word, k = 10) {
        const vector = this.getUnitVector(word);
        return vector && this.findNearestNeighbors(vector, k, new Set([word]));
    }

    /**
     * A - B + C = ? ("B is to A as C is to ?"), using unit-length vectors.
     * `predictions` leaves out the three input words; `everything` does not.
     * Returns null if any word is unknown.
     */
    solveAnalogy(wordA, wordB, wordC, topK = 10) {
        const [vecA, vecB, vecC] = [wordA, wordB, wordC].map((w) => this.getUnitVector(w));
        if (!vecA || !vecB || !vecC) return null;
        const diff = this.vectorSubtract(vecA, vecB);
        const result = this.vectorAdd(diff, vecC);
        const inputs = new Set([wordA, wordB, wordC].map((w) => this.indexOf(w)));
        const everything = this.findNearestNeighbors(result, topK + inputs.size)
            .map((p) => ({ ...p, isInput: inputs.has(this.indexOf(p.word)) }));
        return {
            predictions: everything.filter((p) => !p.isInput).slice(0, topK),
            everything: everything.slice(0, topK),
            resultVector: result,
            intermediateVectors: { vecA, vecB, vecC, diff, result }
        };
    }

    /**
     * How much closer a word is to `left` than to `right`: sim(word, left) - sim(word, right).
     * Positive means closer to `left`.
     */
    leaning(word, left, right) {
        const [w, l, r] = [word, left, right].map((x) => this.getUnitVector(x));
        return w && l && r ? this.dotProduct(w, l) - this.dotProduct(w, r) : null;
    }

    /** The range that holds the middle `share` of all words' leanings. */
    leaningRange(left, right, share = 0.9) {
        const a = this.similarities(this.getUnitVector(left));
        const b = this.similarities(this.getUnitVector(right));
        const all = a.map((x, i) => x - b[i]).sort();
        const at = (q) => all[Math.round(q * (all.length - 1))];
        return [at((1 - share) / 2), at((1 + share) / 2)];
    }

    getRandomWords(count) {
        const picked = new Set();
        while (picked.size < Math.min(count, this.vocabularySize)) {
            picked.add(this.words[Math.floor(Math.random() * this.vocabularySize)]);
        }
        return [...picked];
    }

    /** Known words spelled most like this one (common words first when tied). */
    suggest(word, count = 3) {
        const key = toKey(word);
        if (key.length < 3 || key.length > 30) return [];
        const limit = key.length < 6 ? 1 : 2;
        const found = [];
        this.words.forEach((candidate, rank) => {
            const other = toKey(candidate);
            if (Math.abs(other.length - key.length) > limit) return;
            const distance = editDistance(key, other);
            if (distance <= limit) found.push({ candidate, distance, rank });
        });
        return found.sort((a, b) => a.distance - b.distance || a.rank - b.rank).slice(0, count).map((f) => f.candidate);
    }
}

function editDistance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) {
            next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        row = next;
    }
    return row[b.length];
}
