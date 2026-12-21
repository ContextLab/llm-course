/**
 * A masked language model: hide some words, get a probability for every entry in the
 * vocabulary at each hidden spot. Works with the tokenizer and model from
 * shared/js/model-loader.js in the page, and with onnxruntime-node in the tests.
 */

/**
 * Why 4-bit weights (q4f16)? They are the small files closest to the 16-bit originals. Over 40 varied
 * sentences, the probability of the 16-bit file's top answer moves by this many points on average:
 * BERT 4 in 4-bit against 14 in 8-bit; ModernBERT 9 against 21. The same top answer comes out in
 * 35 of 40 against 34 (BERT), and 38 against 28 (ModernBERT).
 * ModernBERT gives every word the same score on WebGPU at this precision, so it always uses the CPU.
 * `reserved` entries are markers such as [MASK] and [unused7], never words.
 */
export const MODELS = {
    bert: { key: 'bert', name: 'BERT', year: 2018, id: 'Xenova/bert-base-uncased', dtype: 'q4f16', megabytes: 97, vocabulary: 30522, reserved: [[0, 998]] },
    modern: { key: 'modern', name: 'ModernBERT', year: 2024, id: 'answerdotai/ModernBERT-base', dtype: 'q4f16', device: 'wasm', megabytes: 142, vocabulary: 50368, reserved: [[0, 1], [50254, 50367]] }
};

export function softmax(logits) {
    let max = -Infinity;
    for (const x of logits) if (x > max) max = x;
    const p = new Float32Array(logits.length);
    let sum = 0;
    for (let i = 0; i < p.length; i++) sum += p[i] = Math.exp(logits[i] - max);
    if (!(sum > 0 && Number.isFinite(sum))) throw new Error('The model returned numbers that make no sense on this device.');
    for (let i = 0; i < p.length; i++) p[i] /= sum;
    return p;
}

/** BERT has no position beyond 512, and the page never needs more from ModernBERT. */
export const MAX_TOKENS = 512;

/** One forward pass: token ids in, one list of probabilities out for each requested position. */
export async function runModel({ model, lib }, ids, positions) {
    const tensor = (values) => new lib.Tensor('int64', BigInt64Array.from(values, BigInt), [1, values.length]);
    const names = model.sessions?.model?.inputNames ?? ['input_ids', 'attention_mask', 'token_type_ids'];
    const inputs = { input_ids: tensor(ids), attention_mask: tensor(ids.map(() => 1)) };
    if (names.includes('token_type_ids')) inputs.token_type_ids = tensor(ids.map(() => 0));
    let output = {};
    try {
        output = await model(inputs);
        const size = output.logits.dims[2], data = output.logits.data;
        return positions.map((p) => softmax(data.subarray(p * size, (p + 1) * size)));
    } finally {
        for (const t of [...Object.values(inputs), ...Object.values(output)]) t?.dispose?.();
    }
}

export class MaskedLM {
    /** `run(ids, positions)` does the arithmetic: in a worker on the page, directly in the tests. */
    constructor({ tokenizer, model, lib, run = (ids, positions) => runModel({ model, lib }, ids, positions) }, spec) {
        Object.assign(this, { tokenizer, model, run, spec });
        this.pieces = new Map();
        const [first, last] = [...tokenizer('').input_ids.data].map(Number);
        this.first = first; // [CLS]
        this.last = last;   // [SEP]
        this.mask = Number(tokenizer.mask_token_id);
        this.unknown = Number(tokenizer.unk_token_id);
        this.queue = Promise.resolve();
    }

    /** Vocabulary entries for one word. ModernBERT's entries include the space before a word; BERT ignores spaces. */
    wordPieces(text, space = false) {
        const key = (space ? ' ' : '') + text;
        if (!this.pieces.has(key)) {
            const { input_ids: ids } = this.tokenizer(key, { add_special_tokens: false });
            this.pieces.set(key, [...ids.data].map(Number));
        }
        return this.pieces.get(key);
    }

    /**
     * Turn words into model input, with every piece of each hidden word replaced by [MASK].
     * spans[i] is where word i sits; originals[i] holds its real pieces.
     */
    encode(words, hidden = new Set()) {
        const ids = [this.first], spans = [], originals = [];
        words.forEach((word, i) => {
            const pieces = word.blank ? [this.mask] : this.wordPieces(word.text, word.space);
            spans.push([ids.length, ids.length + pieces.length]);
            originals.push(pieces);
            ids.push(...(hidden.has(i) ? pieces.map(() => this.mask) : pieces));
        });
        ids.push(this.last);
        return { ids, spans, originals };
    }

    /** Run the model once; returns one probability list per requested position. Calls wait their turn. */
    predict(ids, positions) {
        if (ids.length > MAX_TOKENS) return Promise.reject(new Error(`This text is ${ids.length} vocabulary pieces long, and the limit here is ${MAX_TOKENS}.`));
        const result = this.queue.then(() => this.run(ids, positions));
        this.queue = result.catch(() => {});
        return result;
    }

    isReserved(id) {
        return this.spec.reserved.some(([from, to]) => id >= from && id <= to);
    }

    /** How to write one vocabulary entry on the page. */
    label(id) {
        const text = this.tokenizer.decode([id], { clean_up_tokenization_spaces: false });
        if (text.startsWith('##')) return `…${text.slice(2)}`;
        return text.trim() || (/\n/.test(text) ? '(line break)' : '(space)');
    }

    /** The k likeliest answers. ModernBERT lists "range" and " range" separately; they are added together. */
    top(probabilities, k = 5) {
        const ids = Array.from(probabilities.keys()).sort((a, b) => probabilities[b] - probabilities[a]).slice(0, 4 * k);
        const answers = new Map();
        for (const id of ids) {
            const word = this.label(id);
            const known = answers.get(word);
            if (known) known.probability += probabilities[id];
            else answers.set(word, { word, id, probability: probabilities[id] });
        }
        return [...answers.values()].sort((a, b) => b.probability - a.probability).slice(0, k);
    }

    /** The entries that spell this word on their own, or [] when the vocabulary has none. */
    wholeWord(text) {
        const ids = [this.wordPieces(text), this.wordPieces(text, true)]
            .filter((p) => p.length === 1 && p[0] !== this.unknown).map((p) => p[0]);
        return [...new Set(ids)];
    }

    /** Probability and place of a word in the full list, or null if it is not a single entry. */
    score(probabilities, text) {
        const ids = this.wholeWord(text);
        return ids.length ? scoreIds(probabilities, ids) : null;
    }
}

export function scoreIds(probabilities, ids) {
    const best = Math.max(...ids.map((id) => probabilities[id]));
    let rank = 1;
    for (const p of probabilities) if (p > best) rank++;
    return { probability: ids.reduce((sum, id) => sum + probabilities[id], 0), rank };
}
