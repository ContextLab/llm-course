/** Scaled dot-product attention on small lists of numbers, one visible step at a time. Also runs in Node. */
import { dot, softmax } from '../../transformer/js/trace.js';

export { dot, softmax };

/** The example from Lecture 15, with numbers small enough to work out by hand. */
export const EXAMPLE = {
    tokens: ['the', 'robots', 'will', 'bring'],
    columns: ['noun', 'verb', 'helper', 'article'],
    Q: [[2, 0, 0, 0], [0, 3, 0, 1], [1, 2, 0, 0], [3, 0, 1, 0]],
    K: [[0, 0, 0, 2], [2, 0, 0, 0], [0, 0, 2, 0], [0, 2, 0, 0]],
    V: [[1, 0, 0, 0], [0, 4, 0, 2], [0, 0, 2, 0], [1, 1, 0, 3]]
};

/**
 * Every step of attention for one asking token.
 * @param {{Q: number[][], K: number[][], V: number[][]}} numbers one row per token
 * @param {number} from the asking token
 * @param {{scale: boolean, mask: boolean}} options
 */
export function workOut({ Q, K, V }, from, { scale = true, mask = true } = {}) {
    const H = Q[0].length;
    const products = K.map((key) => dot(Q[from], key));
    const scores = products.map((p) => (scale ? p / Math.sqrt(H) : p));
    const hidden = K.map((_, to) => mask && to > from);
    const masked = scores.map((s, to) => (hidden[to] ? -Infinity : s));
    const weights = softmax(masked);
    const powers = masked.map(Math.exp);
    const output = V[0].map((_, column) => V.reduce((sum, value, to) => sum + weights[to] * value[column], 0));
    return { products, scores, hidden, powers, total: powers.reduce((a, b) => a + b, 0), weights, output };
}

/** A repeatable source of random numbers with mean 0 and standard deviation 1. */
export function gaussians(seed) {
    let state = seed >>> 0;
    const uniform = () => { // mulberry32
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
}

/**
 * Attention from one random query to `tokens` random keys with H numbers each, many times over.
 * @returns average size of the scores and average largest weight, with and without dividing by √H,
 *   and the weights of the first draw
 */
export function scalingExperiment(H, { tokens = 8, draws = 200, seed = 1 } = {}) {
    const next = gaussians(seed + H * 7919);
    const vector = () => Array.from({ length: H }, next);
    let squares = 0, plain = 0, scaled = 0, first = null;
    for (let i = 0; i < draws; i++) {
        const query = vector();
        const scores = Array.from({ length: tokens }, () => dot(query, vector()));
        const raw = softmax(scores), divided = softmax(scores.map((s) => s / Math.sqrt(H)));
        first ??= { raw, divided };
        squares += scores.reduce((sum, s) => sum + s * s, 0);
        plain += Math.max(...raw) / draws;
        scaled += Math.max(...divided) / draws;
    }
    return { H, size: Math.sqrt(squares / (draws * tokens)), plain, scaled, first };
}
