/** The stored vectors: made ahead of time by scripts/build.mjs with the same models the page can download. */
import { BERT, cosine, METHODS, TfIdf } from './methods.js';
import { SENSES } from './examples.js';
import { mean, quantile } from './stats.js';

const STORED = METHODS.filter((m) => m.length);
const ROW = STORED.reduce((s, m) => s + m.length, 0);

export class Store {
    /** @param {{counts: object, index: object, bytes: Int8Array}} files */
    constructor({ counts, index, bytes }) {
        Object.assign(this, { ratings: index.ratings, pairs: index.pairs, probes: index.probes, missing: index.missing, texts: index.texts, bytes });
        if (bytes.length !== index.texts.length * ROW) throw new Error('the stored vectors are incomplete');
        this.place = new Map(index.texts.map((text, i) => [text, i]));
        this.tfidf = new TfIdf(counts);
        this.random = {};
    }

    /** The stored vector of a sentence, or null. */
    vector(method, text) {
        const row = this.place.get(text);
        if (row === undefined) return null;
        let start = row * ROW;
        for (const m of STORED) {
            if (m.id === method) return this.bytes.subarray(start, start + m.length);
            start += m.length;
        }
        return null;
    }

    similarity(method, a, b) {
        return method === 'tfidf' ? this.tfidf.similarity(a, b) : cosine(this.vector(method, a), this.vector(method, b));
    }

    /** Scores of a method for every rated pair. */
    scores(method) {
        return (this.scored ??= {})[method] ??= this.pairs.map(([i, j]) => this.similarity(method, this.texts[i], this.texts[j]));
    }

    /** What two captions picked at random score: 2,000 pairs, sorted, with the middle 90%. */
    chance(method) {
        return this.random[method] ??= (() => {
            const { pairs, texts } = this, n = pairs.length, sorted = [];
            for (let step = 1; sorted.length < 2000; step++) {
                for (let i = 0; i < n && sorted.length < 2000; i++) {
                    const a = texts[pairs[i][0]], b = texts[pairs[(i + step * 37) % n][1]];
                    if (a !== b) sorted.push(this.similarity(method, a, b));
                }
            }
            sorted.sort((x, y) => x - y);
            return { sorted, low: quantile(sorted, 0.05), middle: quantile(sorted, 0.5), high: quantile(sorted, 0.95) };
        })();
    }
}

/** BERT's vectors for the words in SENSES, at all 13 layers. */
export class WordStore {
    constructor(bytes) {
        this.words = new Map();
        const size = BERT.width * (BERT.layers + 1);
        let at = 0;
        for (const { word, groups } of SENSES) {
            const uses = groups.flatMap((group, g) => group.sentences.map((text) => {
                const block = bytes.subarray(at, at += size);
                return { text, group: g, name: group.name, layers: Array.from({ length: BERT.layers + 1 }, (_, l) => block.subarray(l * BERT.width, (l + 1) * BERT.width)) };
            }));
            this.words.set(word, uses);
        }
        if (at !== bytes.length) throw new Error('the stored word vectors are incomplete');
    }

    /** Similarity of every pair of uses at one layer. */
    matrix(word, layer) {
        const uses = this.words.get(word);
        return uses.map((a) => uses.map((b) => cosine(a.layers[layer], b.layers[layer])));
    }

    /** Average similarity between uses with the same meaning and with different meanings, at each layer. */
    curves(word) {
        const uses = this.words.get(word), same = [], different = [];
        for (let layer = 0; layer <= BERT.layers; layer++) {
            const m = this.matrix(word, layer), s = [], d = [];
            uses.forEach((a, i) => uses.forEach((b, j) => { if (i < j) (a.group === b.group ? s : d).push(m[i][j]); }));
            same.push(mean(s));
            different.push(mean(d));
        }
        return { same, different };
    }

    /** For each use, the most similar other use. */
    nearest(word, layer) {
        return this.matrix(word, layer).map((row, i) => row.reduce((best, v, j) => (j !== i && (best < 0 || v > row[best]) ? j : best), -1));
    }
}
