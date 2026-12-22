/** Download GPT-2 once, then run it on short texts. */
import { getTransformers, loadModel } from '../../shared/js/model-loader.js';
import { GPT2, SWITCHES } from './inspect-graph.js';
import { Trace } from './trace.js';

export const DOWNLOAD_MB = 133;
const LABEL = 'GPT-2 (small)';

/** @param {import('../../shared/js/model-loader.js').ModelStatus} status */
export async function loadGpt2(status) {
    status.start(LABEL);
    let lib;
    try {
        lib = await getTransformers();
    } catch (error) {
        status.fail(LABEL, new Error('the Transformers.js library did not download. Check your connection.'));
        throw error;
    }
    // Short texts take less than a second on the CPU, so a missing or odd GPU never matters. ?device=webgpu uses the GPU.
    const device = new URLSearchParams(location.search).get('device') === 'webgpu' ? 'webgpu' : 'wasm';
    const { tokenizer, model } = await loadModel('GPT2LMHeadModel', GPT2.model, {
        label: LABEL, status, device, dtype: 'q8', options: { model_file_name: GPT2.file }
    });
    const word = (id) => tokenizer.decode([id]);

    return {
        word,
        tokenize: (text) => Array.from(tokenizer.encode(text)),
        /**
         * @param {number[]} ids
         * @param {{use_positions?: number, use_attention?: number, use_feedforward?: number}} switches 0 turns a part off
         */
        async run(ids, switches = {}) {
            const inputs = {
                input_ids: new lib.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length])
            };
            for (const name of SWITCHES) inputs[name] = new lib.Tensor('float32', [switches[name] ?? 1], [1]);
            const outputs = await model.forward(inputs);
            const values = new Map();
            for (const [name, { ort_tensor: tensor }] of Object.entries(outputs)) {
                if (name === 'logits') continue; // the lens keeps what the page needs
                values.set(name, await tensor.getData(true)); // on a GPU, keys and values stay there until asked for
            }
            return new Trace(ids, ids.map(word), (name) => {
                if (!values.has(name)) throw new Error(`GPT-2 did not report ${name}.`);
                return values.get(name);
            });
        }
    };
}
