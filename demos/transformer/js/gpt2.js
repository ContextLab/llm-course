/** Download GPT-2 once, then run it on short texts. */
import { getTransformers, loadModel } from '../../shared/js/model-loader.js';
import { GPT2, SWITCHES, appendedBytes, inspectStream } from './inspect-graph.js';
import { Trace } from './trace.js';

export const DOWNLOAD_MB = 129;
const LABEL = 'GPT-2 (small)';
/** The edited file is cached under its own address, so other pages never receive it. Change the tag when the edit changes. */
const CACHE_TAG = '?inspect=1';
const isGpt2File = (url) => String(url).includes(`${GPT2.model}/`) && String(url).includes(`${GPT2.file}_quantized.onnx`);

/** Have Transformers.js pass the GPT-2 file through inspectStream() while it downloads. */
async function installInspector(env) {
    if (env.inspectorInstalled) return;
    env.inspectorInstalled = true;

    const download = env.fetch;
    env.fetch = async (url, options) => {
        const response = await download(url, options);
        const partial = new Headers(options?.headers).has('range');
        if (!isGpt2File(url) || partial || response.status !== 200) return response;
        const headers = new Headers(response.headers);
        const size = Number(headers.get('content-length'));
        if (size) headers.set('content-length', String(size + appendedBytes().length));
        return new Response(response.body.pipeThrough(inspectStream()), { status: 200, headers });
    };

    try {
        await caches.open(env.cacheKey);
    } catch { // missing or blocked, as in some private windows: run without a cache
        env.useBrowserCache = false;
        env.useWasmCache = false;
        return;
    }
    const address = (key) => (isGpt2File(key) ? key + CACHE_TAG : key);
    env.useCustomCache = true;
    env.customCache = {
        match: async (key) => (await caches.open(env.cacheKey)).match(address(key)),
        put: async (key, response) => (await caches.open(env.cacheKey)).put(address(key), response),
        delete: async (key) => (await caches.open(env.cacheKey)).delete(address(key))
    };
}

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
    await installInspector(lib.env);
    // The 8-bit weights are half the size of the 16-bit ones, and are made for the CPU. Short texts run in well under a second there.
    const { tokenizer, model } = await loadModel('GPT2LMHeadModel', GPT2.model, {
        label: LABEL, status, device: 'wasm', dtype: 'q8', options: { model_file_name: GPT2.file }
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
                input_ids: new lib.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
                attention_mask: new lib.Tensor('int64', new BigInt64Array(ids.length).fill(1n), [1, ids.length])
            };
            for (const name of SWITCHES) inputs[name] = new lib.Tensor('float32', [switches[name] ?? 1], [1]);
            const outputs = await model.forward(inputs);
            const values = new Map(Object.entries(outputs).map(([name, tensor]) => [name, tensor.data]));
            values.delete('logits'); // the lens keeps what the page needs
            return new Trace(ids, ids.map(word), (name) => {
                if (!values.has(name)) throw new Error(`GPT-2 did not report ${name}.`);
                return values.get(name);
            });
        }
    };
}
