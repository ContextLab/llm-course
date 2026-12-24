/** Runs a loaded language model. It keeps the model's work on earlier tokens (the "KV cache") to go faster. */
import { highest, softmax } from './sampling.js';

const extendsRow = (row, start) => row.length > start.length && start.every((id, i) => id === row[i]);

export class Network {
    /** @param {{model: object, lib: object}} parts from loadModel() in the shared model loader */
    constructor({ model, lib }) {
        this.model = model;
        this.lib = lib;
        this.rows = null; // the texts that `past` describes
        this.past = null;
    }

    integers(rows) {
        return new this.lib.Tensor('int64', BigInt64Array.from(rows.flat(), BigInt), [rows.length, rows[0].length]);
    }

    forget() {
        for (const tensor of Object.values(this.past ?? {})) if (tensor.location === 'gpu-buffer') tensor.dispose();
        this.rows = this.past = null;
    }

    /**
     * Scores for the token that follows each text.
     * @param {number[][]} rows token IDs; all texts must have the same length
     * @returns {Promise<Float32Array[]>} one array of logits per text
     */
    async next(rows) {
        const known = this.past && rows.length === this.rows.length && rows.every((row, i) => extendsRow(row, this.rows[i]));
        if (!known) this.forget();
        const from = known ? this.rows[0].length : 0;
        const inputs = { input_ids: this.integers(rows.map((row) => row.slice(from))), attention_mask: this.integers(rows.map((row) => row.map(() => 1))) };
        if (known) inputs.past_key_values = this.past;
        const { logits, ...rest } = await this.model(inputs);

        const past = Object.fromEntries(Object.entries(rest).filter(([name]) => name.startsWith('present')).map(([name, tensor]) => [name.replace('present', 'past_key_values'), tensor]));
        this.forget();
        this.past = this.lib.DynamicCache ? new this.lib.DynamicCache(past) : past;
        this.rows = rows.map((row) => [...row]);

        const [count, length, size] = logits.dims;
        return Array.from({ length: count }, (_, i) => Float32Array.from(logits.data.subarray(((i + 1) * length - 1) * size, (i + 1) * length * size)));
    }

    /** Some graphics cards run a model without an error but return blanks. False if that happens here. */
    async works() {
        const [scores] = await this.next([[1, 2, 3, 4]]);
        this.forget();
        return Number.isFinite(scores[0]) && scores.some((score) => score !== scores[0]);
    }

    /**
     * How well the model predicted each token of a text, given the tokens before it.
     * @param {number} from index of the first token to judge (at least 1)
     * @returns {Promise<{id: number, probability: number, expected: {id: number, probability: number}[]}[]>}
     */
    async judge(ids, from) {
        this.forget();
        const { logits, ...rest } = await this.model({ input_ids: this.integers([ids]), attention_mask: this.integers([ids.map(() => 1)]) });
        for (const tensor of Object.values(rest)) if (tensor.location === 'gpu-buffer') tensor.dispose();
        const size = logits.dims[2];
        return ids.slice(from).map((id, i) => {
            const at = from + i - 1;
            const probabilities = softmax(logits.data.subarray(at * size, (at + 1) * size));
            const expected = highest(probabilities, 3).map((best) => ({ id: best, probability: probabilities[best] }));
            return { id, probability: probabilities[id], expected };
        });
    }
}
