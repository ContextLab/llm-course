/**
 * How the page turns a model's scores (logits) into a choice of token.
 *
 * The order of the steps is the one Hugging Face Transformers uses: repetition penalty, temperature,
 * softmax, top-k, top-p. Everything here is plain arithmetic, tested in tests/test-gpt-sampling.mjs.
 */

/** Settings that change nothing: the model's own probabilities. topK 0 and topP 1 mean "off". */
export const NEUTRAL = Object.freeze({ temperature: 1, topK: 0, topP: 1, penalty: 1 });

/** Make tokens that already appear in the text less likely (Keskar et al., 2019). */
export function penalize(logits, seen, penalty) {
    if (penalty === 1) return logits;
    const result = Float32Array.from(logits);
    for (const id of new Set(seen)) {
        if (id < result.length) result[id] = logits[id] > 0 ? logits[id] / penalty : logits[id] * penalty;
    }
    return result;
}

function indexOfHighest(values) {
    let best = 0;
    for (let i = 1; i < values.length; i++) if (values[i] > values[best]) best = i;
    return best;
}

/** Probabilities from logits. A temperature of 0 puts everything on the highest one. */
export function softmax(logits, temperature = 1) {
    const result = new Float64Array(logits.length);
    const best = indexOfHighest(logits);
    if (temperature === 0) {
        result[best] = 1;
        return result;
    }
    let total = 0;
    for (let i = 0; i < logits.length; i++) total += result[i] = Math.exp((logits[i] - logits[best]) / temperature);
    for (let i = 0; i < result.length; i++) result[i] /= total;
    return result;
}

/** IDs of the `count` highest values, highest first; ties go to the lower ID. Much faster than ranking them all. */
export function highest(values, count) {
    const best = [];
    for (let i = 0; i < values.length; i++) {
        if (best.length === count && !(values[i] > values[best[count - 1]])) continue;
        const at = best.findIndex((id) => values[i] > values[id]);
        best.splice(at < 0 ? best.length : at, 0, i);
        best.length = Math.min(best.length, count);
    }
    return best;
}

const ID_SPAN = 2 ** 20;

/**
 * Token IDs from most to least likely; ties go to the lower ID.
 * Each probability's 32-bit pattern (which sorts like the number itself) is packed with its ID into one
 * number, because sorting plain numbers is several times faster than sorting with a comparison function.
 */
export function rank(probabilities) {
    const patterns = new Uint32Array(Float32Array.from(probabilities).buffer);
    const packed = Float64Array.from(patterns, (bits, id) => bits * ID_SPAN + (ID_SPAN - 1 - id));
    packed.sort().reverse();
    return Uint32Array.from(packed, (n) => ID_SPAN - 1 - (n % ID_SPAN));
}

/**
 * Apply the settings to one set of logits.
 * @param {ArrayLike<number>} logits one score per token in the vocabulary
 * @param {{temperature: number, topK: number, topP: number, penalty: number}} settings
 * @param {number[]} seen IDs of the tokens already in the text, for the repetition penalty
 * @returns {{before: Float64Array, after: Float64Array, order: Uint32Array, afterTopK: number, kept: number}}
 *   `before` and `after` are probabilities by token ID; the first `kept` tokens in `order` can be picked
 */
export function applySettings(logits, { temperature, topK, topP, penalty }, seen = []) {
    const before = softmax(logits);
    const after = softmax(penalize(logits, seen, penalty), temperature);
    const order = rank(after);

    const afterTopK = temperature === 0 ? 1 : topK > 0 ? Math.min(topK, order.length) : order.length;
    let mass = 0;
    for (let i = 0; i < afterTopK; i++) mass += after[order[i]];

    let kept = afterTopK, keptMass = mass;
    if (topP < 1) {
        kept = 0;
        keptMass = 0;
        while (kept < afterTopK && keptMass < topP * mass) keptMass += after[order[kept++]];
        kept = Math.max(kept, 1);
        keptMass ||= after[order[0]];
    }
    for (let i = 0; i < order.length; i++) after[order[i]] = i < kept ? after[order[i]] / keptMass : 0;
    return { before, after, order, afterTopK, kept };
}

/** A repeatable random number from 0 up to 1 that depends only on the seed and the draw's number. */
export function random(seed, draw) {
    let a = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(draw + 1, 0xc2b2ae35)) >>> 0;
    for (const factor of [0x7feb352d, 0x846ca68b]) a = Math.imul(a ^ (a >>> 15), factor);
    return ((a ^ (a >>> 16)) >>> 0) / 2 ** 32;
}

/**
 * Lay the kept tokens end to end from 0 to 1, each as wide as its probability, and return the one under `point`.
 * @returns {{id: number, from: number, to: number}} the token and the stretch it covers
 */
export function pick({ after, order, kept }, point) {
    let from = 0;
    for (let i = 0; i < kept; i++) {
        const to = from + after[order[i]];
        if (point < to || i === kept - 1) return { id: order[i], from, to };
        from = to;
    }
    throw new Error('There is no token to pick.');
}

/** How many equally likely tokens would be this uncertain: e to the entropy. */
export function effectiveChoices(probabilities) {
    let entropy = 0;
    for (const p of probabilities) if (p > 0) entropy -= p * Math.log(p);
    return Math.exp(entropy);
}

/** Cross-entropy loss of one token: 0 when the model was certain of it, large when it was a surprise. */
export const loss = (probability) => -Math.log(probability);

/** e to the average loss. */
export const perplexity = (losses) => Math.exp(losses.reduce((sum, l) => sum + l, 0) / losses.length);

/** For each token, whether it belongs to a run of `length` tokens that already occurred earlier. */
export function repeated(ids, length = 4) {
    const marks = ids.map(() => false);
    const runs = new Set();
    for (let start = 0; start + length <= ids.length; start++) {
        const run = ids.slice(start, start + length).join();
        if (runs.has(run)) marks.fill(true, start, start + length);
        runs.add(run);
    }
    return marks;
}
