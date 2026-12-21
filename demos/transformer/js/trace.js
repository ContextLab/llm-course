/**
 * One forward pass through GPT-2, and the arithmetic the page shows about it.
 * Nothing here touches the page, so the tests run this same code in Node.
 *
 * Blocks and heads are counted from 0 in this file and from 1 on the page.
 */
import { GPT2, LENS_TOP_K, TENSORS } from './inspect-graph.js';

const { layers, heads, width, headWidth, hidden } = GPT2;

/** More words than this make the pictures unreadable. */
export const MAX_TOKENS = 20;

export function dot(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
}

export const vectorLength = (v) => Math.sqrt(dot(v, v));

/** Softmax that ignores entries equal to -Infinity. */
export function softmax(scores) {
    const highest = Math.max(...scores);
    const powers = scores.map((s) => Math.exp(s - highest));
    const total = powers.reduce((a, b) => a + b, 0);
    return powers.map((p) => p / total);
}

/** Make a token readable: spaces and line breaks become visible marks. */
export function visibleToken(text) {
    return text.replace(/\n/g, '↵').replace(/\t/g, '⇥').replace(/^ +/, (s) => '␣'.repeat(s.length))
        .replace(/[\p{Cc}\p{Cf}]/gu, (c) => `[U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}]`) || '∅';
}

export class Trace {
    /**
     * @param {number[]} ids token ids
     * @param {string[]} words the text of each token
     * @param {(name: string) => ArrayLike<number|bigint>} read returns the values of a named output
     */
    constructor(ids, words, read) {
        this.ids = ids;
        this.words = words;
        this.length = ids.length;
        this.read = read;
    }

    /** Row `row` of a table whose rows have `size` numbers. */
    row(name, row, size) {
        return Array.from(this.read(name).slice(row * size, (row + 1) * size));
    }

    tokenEmbedding(token) { return this.row(TENSORS.tokenEmbedding, token, width); }
    positionEmbedding(token) { return this.row(TENSORS.positionEmbedding, token, width); }
    embedding(token) { return this.row(TENSORS.embedding, token, width); }

    /** The columns whose position embedding varies most over this text, in order. */
    changingColumns(count) {
        const rows = this.ids.map((_, token) => this.positionEmbedding(token));
        const spread = rows[0].map((n, column) => {
            const values = rows.map((row) => row[column]);
            return this.length > 1 ? Math.max(...values) - Math.min(...values) : Math.abs(n);
        });
        return spread.map((_, column) => column).sort((a, b) => spread[b] - spread[a]).slice(0, count).sort((a, b) => a - b);
    }

    query(layer, head, token) { return this.row(TENSORS.query(layer), head * this.length + token, headWidth); }
    key(layer, head, token) { return this.row(TENSORS.key(layer), head * this.length + token, headWidth); }
    value(layer, head, token) { return this.row(TENSORS.value(layer), head * this.length + token, headWidth); }

    /** How much `from` draws on each token (the model's own softmax output). */
    attention(layer, head, from) { return this.row(TENSORS.attention(layer), head * this.length + from, this.length); }

    /** Attention for one token and head, worked out step by step from Q, K and V. */
    workedAttention(layer, head, from) {
        const query = this.query(layer, head, from);
        const rows = this.ids.map((_, token) => {
            const key = this.key(layer, head, token);
            const product = dot(query, key);
            return { token, key, value: this.value(layer, head, token), product, score: product / Math.sqrt(headWidth), hidden: token > from };
        });
        const weights = softmax(rows.map((r) => (r.hidden ? -Infinity : r.score)));
        const result = new Array(headWidth).fill(0);
        rows.forEach((r, i) => {
            r.weight = weights[i];
            for (let d = 0; d < headWidth; d++) result[d] += r.weight * r.value[d];
        });
        return { query, rows, result };
    }

    /** Average share of a head's attention that goes to the token itself, the one before, and the first one. */
    headPattern(layer, head) {
        const pattern = { self: 0, previous: 0, first: 0 };
        const counted = this.length - 2; // from the third token on, these three are different tokens
        if (counted < 1) return null;
        for (let from = 2; from < this.length; from++) {
            const weights = this.attention(layer, head, from);
            pattern.self += weights[from] / counted;
            pattern.previous += weights[from - 1] / counted;
            pattern.first += weights[0] / counted;
        }
        return pattern;
    }

    /** The head, out of all 144, for which `measure(layer, head)` is highest. */
    strongestHead(measure) {
        let best = { layer: 0, head: 0, share: -Infinity };
        for (let layer = 0; layer < layers; layer++) {
            for (let head = 0; head < heads; head++) {
                const share = measure(layer, head);
                if (share > best.share) best = { layer, head, share };
            }
        }
        return best;
    }

    /** The 3,072 feed-forward values for one token. */
    neurons(layer, token) { return this.row(TENSORS.neurons(layer), token, hidden); }

    /** One block as sums: what came in, what each half added, what goes out. */
    residual(layer, token) {
        const incoming = layer ? this.row(TENSORS.blockOutput(layer - 1), token, width) : this.embedding(token);
        return {
            incoming,
            attention: this.row(TENSORS.attentionUpdate(layer), token, width),
            feedForward: this.row(TENSORS.feedForwardUpdate(layer), token, width),
            outgoing: this.row(TENSORS.blockOutput(layer), token, width)
        };
    }

    /**
     * Best next-token guesses if GPT-2 stopped early.
     * @param {number} state 0 = embeddings only, 1-12 = after that many blocks (12 is the real prediction)
     */
    guesses(state, token) {
        const start = (state * this.length + token) * LENS_TOP_K;
        const probabilities = this.read(TENSORS.lensProbabilities);
        const ids = this.read(TENSORS.lensTokens);
        return Array.from({ length: LENS_TOP_K }, (_, i) => ({ id: Number(ids[start + i]), probability: probabilities[start + i] }));
    }

    /** For the final guess ranked `rank`, its probability at each of the 13 states. */
    rise(token, rank) {
        const values = this.read(TENSORS.lensFinal);
        return Array.from({ length: layers + 1 }, (_, state) => values[(state * this.length + token) * LENS_TOP_K + rank]);
    }
}
