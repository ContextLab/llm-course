/**
 * Read BERT's token vectors at every layer.
 *
 * The published ONNX file returns only the scores for guessing hidden words. ONNX is a
 * protocol-buffer format, and readers merge a message that comes in two pieces, so bytes added to
 * the end of the file can ask for more results without touching the network itself. We stack the 13
 * sets of vectors (the input embeddings, then the output of each of the 12 layers) into one result.
 */
import { BERT, averageRows } from './methods.js';

export const STATES = 'all_states';
const STATE_NAMES = ['/bert/embeddings/LayerNorm/Add_1_output_0',
    ...Array.from({ length: BERT.layers }, (_, i) => `/bert/encoder/layer.${i}/output/LayerNorm/Add_1_output_0`)];

/** The original file. If it ever changes size, the names above may no longer fit. */
export const FILE = 'onnx/model_q4f16.onnx';

const encoder = new TextEncoder();
function varint(n) {
    const bytes = [];
    while (n > 127) { bytes.push((n % 128) | 128); n = Math.floor(n / 128); }
    return [...bytes, n];
}
const integer = (field, n) => [...varint(field * 8), ...varint(n)];
function chunk(field, content) {
    const bytes = typeof content === 'string' ? encoder.encode(content) : content;
    return [...varint(field * 8 + 2), ...varint(bytes.length), ...bytes];
}
const node = (op, inputs, output, attribute, value) => chunk(1, [
    ...inputs.flatMap((name) => chunk(1, name)), ...chunk(2, output), ...chunk(3, `inspect_${output}`), ...chunk(4, op),
    ...chunk(5, [...chunk(1, attribute), ...integer(3, value), ...integer(20, 2)])
]);
const FLOAT = 1;

/** The bytes to add: stack the 13 states, turn them into ordinary floats, and list them as a result. */
export const EXTRA_BYTES = new Uint8Array(chunk(7, [
    ...node('Concat', STATE_NAMES, 'all_states_half', 'axis', 0),
    ...node('Cast', ['all_states_half'], STATES, 'to', FLOAT),
    ...chunk(12, [...chunk(1, STATES), ...chunk(2, chunk(1, integer(1, FLOAT)))])
]));

/** A stream that adds the extra bytes at the end. */
export const inspectStream = () => new TransformStream({ flush: (controller) => controller.enqueue(EXTRA_BYTES) });

/** BERT has positions for 512 tokens, two of which are its own markers. */
export const MAX_TOKENS = 512;

/** Whether the text has characters that the tokenizer does not know, such as most emoji. */
export const hasUnknown = (tokenizer, text) => tokenizer.tokenize(text).includes('[UNK]');

/** Runs sentences through BERT, one at a time. */
export class Bert {
    /** @param {{tokenizer: object, model: object, lib: object}} parts from Transformers.js */
    constructor(parts) { Object.assign(this, parts); }

    /** @returns {Promise<{tokens: string[], states: Float32Array}>} states: layer after layer, token after token, 768 numbers each */
    async read(text) {
        const inputs = await this.tokenizer(text, { truncation: true, max_length: MAX_TOKENS });
        const ids = Array.from(inputs.input_ids.data, Number);
        const outputs = await this.model.forward(inputs);
        const states = outputs[STATES]?.data;
        if (states?.length !== (BERT.layers + 1) * ids.length * BERT.width) throw new Error('This page could not read the layers of the BERT file.');
        if (!Number.isFinite(states[0]) || !Number.isFinite(states.at(-1))) throw new Error('BERT returned numbers that make no sense on this device.');
        const result = { ids, tokens: ids.map((id) => this.tokenizer.decode([id])), states: Float32Array.from(states) };
        for (const tensor of Object.values(outputs)) tensor.dispose?.();
        return result;
    }

    /** One vector for the sentence: the average over its tokens at the last layer, as in the Sentence-BERT paper. */
    async sentence(text) {
        const { tokens, states } = await this.read(text);
        const n = tokens.length;
        return averageRows(states, BERT.width, Array.from({ length: n }, (_, t) => BERT.layers * n + t));
    }

    /**
     * The vector of one word at every layer. A word that BERT splits into pieces gets the average of its pieces.
     * @returns {Promise<Float32Array[]|null>} 13 vectors, or null when the word is not in the sentence
     */
    async word(text, word) {
        const { ids, states } = await this.read(text);
        const pieces = Array.from(this.tokenizer.encode(word, { add_special_tokens: false }), Number);
        const at = ids.findIndex((_, t) => pieces.length && pieces.every((id, k) => ids[t + k] === id)
            && !this.tokenizer.convert_ids_to_tokens?.([ids[t + pieces.length]])?.[0]?.startsWith('##'));
        if (at < 0) return null;
        return Array.from({ length: BERT.layers + 1 }, (_, layer) =>
            averageRows(states, BERT.width, pieces.map((_, k) => layer * ids.length + at + k)));
    }
}
