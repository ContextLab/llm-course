/**
 * Run the real models on a visitor's own sentence. At most one model is in memory at a time.
 *
 * BERT and MiniLM: the published file is stored unchanged in the browser's cache, where the course's other
 * demos can use it too. A few bytes that list the attention weights as outputs are added on the way in.
 */
import { getTransformers, loadModel, unloadModel } from '../../shared/js/model-loader.js';
import { loadGpt2 } from '../../transformer/js/gpt2.js';
import { GPT2, TENSORS } from '../../transformer/js/inspect-graph.js';
import { appendStream, attentionNames, outputBytes } from './graph.js';
import { AttentionMaps } from './maps.js';
import { MAX_TOKENS, MODELS } from './specs.js';

const own = Object.values(MODELS).filter((spec) => spec.file).map((spec) => ({
    matches: (url) => String(url).includes(`${spec.id}/`) && String(url).includes(`/${spec.file}`),
    bytes: outputBytes(attentionNames(spec), spec.type)
}));
const extraFor = (url) => own.find((entry) => entry.matches(url))?.bytes;

function resized(body, response, change) {
    const headers = new Headers(response.headers);
    const size = Number(headers.get('content-length'));
    if (size) headers.set('content-length', String(size + change));
    return new Response(body, { status: 200, headers });
}
const extended = (response, bytes) => resized(response.body.pipeThrough(appendStream(bytes)), response, bytes.length);

const defaultCache = (env) => ({
    match: async (key) => (await caches.open(env.cacheKey)).match(key),
    put: async (key, response) => (await caches.open(env.cacheKey)).put(key, response),
    delete: async (key) => (await caches.open(env.cacheKey)).delete(key)
});

let ourCache = null;

/** Add the extra outputs to downloads and to cached files. Safe to call before every load. */
async function install(env) {
    if (!env.attentionInstalled) {
        env.attentionInstalled = true;
        const download = env.fetch;
        env.fetch = async (url, options) => {
            const response = await download(url, options);
            const bytes = extraFor(url);
            const partial = new Headers(options?.headers).has('range');
            return bytes && !partial && response.status === 200 ? extended(response, bytes) : response;
        };
        try {
            await caches.open(env.cacheKey);
        } catch { // blocked, as in some private windows: run without a cache
            env.useBrowserCache = false;
            env.useWasmCache = false;
        }
    }
    // The transformer demo's GPT-2 loader installs its own cache, so ours may need to go around it again.
    if (!env.useBrowserCache || (ourCache && env.customCache === ourCache)) return;
    const inner = env.customCache ?? defaultCache(env);
    env.useCustomCache = true;
    env.customCache = ourCache = {
        async match(key) {
            const response = await inner.match(key);
            const bytes = response && extraFor(key);
            return bytes ? extended(response, bytes) : response;
        },
        async put(key, response) {
            const bytes = extraFor(key);
            if (!bytes) return inner.put(key, response);
            const file = await response.blob();
            return inner.put(key, resized(file.slice(0, file.size - bytes.length), response, -bytes.length));
        },
        delete: (key) => inner.delete(key)
    };
}

/** Whether this browser already has the model's file, so that running it needs no big download. */
export async function isDownloaded(spec) {
    const file = spec.file ?? `${GPT2.file}_quantized.onnx`;
    try {
        for (const name of await caches.keys()) {
            const keys = await (await caches.open(name)).keys();
            if (keys.some(({ url }) => url.includes(`${spec.id}/`) && url.includes(`/${file}`))) return true;
        }
    } catch { /* no cache: nothing is stored */ }
    return false;
}

async function open(spec, status) {
    if (spec.key === 'gpt2') {
        const gpt2 = await loadGpt2(status);
        return {
            tokenize: gpt2.tokenize, word: gpt2.word,
            async weights(ids) {
                const trace = await gpt2.run(ids);
                return Array.from({ length: spec.layers }, (_, i) => trace.read(TENSORS.attention(i)));
            }
        };
    }
    status.start(spec.name);
    let lib;
    try {
        lib = await getTransformers();
    } catch (error) {
        status.fail(spec.name, new Error('the Transformers.js library did not download. Check your connection.'));
        throw error;
    }
    await install(lib.env);
    const { tokenizer, model } = await loadModel(spec.className, spec.id, { label: spec.name, status, dtype: spec.dtype, device: spec.device });
    const names = attentionNames(spec);
    return {
        tokenize: (text) => Array.from(tokenizer.encode(text)),
        word: (id) => tokenizer.decode([id]),
        async weights(ids) {
            const tensor = (values) => new lib.Tensor('int64', BigInt64Array.from(values, BigInt), [1, ids.length]);
            const inputs = { input_ids: tensor(ids), attention_mask: tensor(ids.map(() => 1)), token_type_ids: tensor(ids.map(() => 0)) };
            let output = {};
            try {
                output = await model.forward(inputs);
                return names.map((name) => {
                    if (!output[name]) throw new Error(`${spec.name} did not report its attention weights.`);
                    return numbers(output[name].data);
                });
            } finally {
                for (const t of [...Object.values(inputs), ...Object.values(output)]) t?.dispose?.();
            }
        }
    };
}

/** A copy as ordinary numbers; browsers without Float16Array hand 16-bit floats over as raw bits. */
export function numbers(data) {
    if (!(data instanceof Uint16Array)) return Float32Array.from(data);
    return Float32Array.from(data, (bits) => {
        const sign = bits >> 15 ? -1 : 1, exponent = (bits >> 10) & 31, fraction = bits & 1023;
        return sign * (exponent ? (1 + fraction / 1024) * 2 ** (exponent - 15) : fraction * 2 ** -24);
    });
}

let current = null; // { key, network }
export const loadedKey = () => current?.key ?? null;

/**
 * Run one model on one text, loading it first (and letting go of the previous one) if needed.
 * Throws a TooLong error, with a message for the page, when the text has too many tokens.
 */
export async function runLive(spec, text, status) {
    if (current?.key !== spec.key) {
        if (current) {
            const { id } = MODELS[current.key];
            current = null;
            await unloadModel(id);
        }
        current = { key: spec.key, network: await open(spec, status) };
    }
    const { network } = current;
    const ids = network.tokenize(text);
    if (ids.length > MAX_TOKENS) throw new TooLong(`${spec.name} splits this text into ${ids.length} tokens, and the pictures have room for ${MAX_TOKENS}. Please shorten it.`);
    const layers = await network.weights(ids);
    const data = new Float32Array(layers.reduce((n, layer) => n + layer.length, 0));
    layers.reduce((start, layer) => { data.set(layer, start); return start + layer.length; }, 0);
    if (!data.every(Number.isFinite)) throw new Error(`${spec.name} returned numbers that make no sense on this device. Add ?device=wasm to the address to use the CPU.`);
    return new AttentionMaps(spec, ids.map(network.word), data);
}

export class TooLong extends Error {}
