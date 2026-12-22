/**
 * Runs BERT and MiniLM away from the page, so typing and scrolling stay smooth while they compute.
 * Messages in: {call, name, detail}; out: {call, result} or {call, error}, and {model, status, label, detail} for progress.
 */
import { detectDevice, getTransformers, loadModel, loadPipeline, unloadModel } from '../../shared/js/model-loader.js';
import { BERT, cosine, MINILM } from './methods.js';
import { Bert, EXTRA_BYTES, FILE, hasUnknown, inspectStream } from './inspect-bert.js';

const isBert = (key) => String(key?.url ?? key).includes(`${BERT.id}/`) && String(key?.url ?? key).includes(FILE);

/** The same file with the extra bytes at the end. */
function extended(response) {
    const headers = new Headers(response.headers);
    const size = Number(headers.get('content-length'));
    if (size) headers.set('content-length', String(size + EXTRA_BYTES.length));
    return new Response(response.body.pipeThrough(inspectStream()), { status: 200, headers });
}

/**
 * Let Transformers.js see the extended BERT file. The browser keeps the original, so this page and
 * the masked language model page share one download.
 */
async function installInspector(env) {
    const download = env.fetch;
    env.fetch = async (url, options) => {
        const response = await download(url, options);
        return isBert(url) && response.status === 200 && !new Headers(options?.headers).has('range') ? extended(response) : response;
    };
    let cache;
    try {
        cache = await caches.open(env.cacheKey);
    } catch { // missing or blocked, as in some private windows: run without saving files
        env.useBrowserCache = false;
        env.useWasmCache = false;
        return;
    }
    env.useCustomCache = true;
    env.customCache = {
        async match(key) {
            const found = await cache.match(key);
            return found && isBert(key) ? extended(found) : found;
        },
        async put(key, response) {
            if (!isBert(key)) return cache.put(key, response);
            const original = (await response.blob()).slice(0, -EXTRA_BYTES.length);
            return cache.put(key, new Response(original, { headers: { 'content-length': String(original.size), 'content-type': 'application/octet-stream' } }));
        },
        delete: (key) => cache.delete(key)
    };
}

/** Stands in for a status line, which lives in the page. */
function relay(model) {
    const status = { ready: () => {}, fail: () => {} };
    for (const name of ['start', 'progress', 'retrying']) status[name] = (label, detail) => postMessage({ model, status: name, label, detail });
    return status;
}

let ready = null;
const prepare = () => (ready ??= getTransformers().then((lib) => installInspector(lib.env)).catch((error) => { ready = null; throw error; }));

const running = {};
const starters = {
    async bert(device) {
        const bert = new Bert(await loadModel('AutoModelForMaskedLM', BERT.id, { label: 'BERT', dtype: BERT.dtype, device, status: relay('bert') }));
        return { unknown: (text) => hasUnknown(bert.tokenizer, text), sentence: (text) => bert.sentence(text), word: (text, word) => bert.word(text, word) };
    },
    async minilm(device) {
        const extract = await loadPipeline('feature-extraction', MINILM.id, { label: 'MiniLM', device, status: relay('minilm') });
        return {
            unknown: (text) => hasUnknown(extract.tokenizer, text),
            async sentence(text) {
                const output = await extract(text, { pooling: 'mean', normalize: true });
                const vector = Float32Array.from(output.data);
                output.dispose?.();
                return vector;
            }
        };
    }
};

const jobs = {
    /** Start a model and check it against a stored vector. A graphics card that gives wrong numbers is replaced by the CPU. */
    async load({ model, check }) {
        relay(model).start(model === 'bert' ? 'BERT' : 'MiniLM');
        await prepare();
        const attempt = async (device) => {
            const engine = await starters[model](device);
            const agreement = cosine(await engine.sentence(check.text), check.vector);
            if (!(agreement > 0.95)) throw new Error(`The answers do not match the reference (${agreement}).`);
            running[model] = engine;
            return device;
        };
        const device = await detectDevice();
        try {
            return await attempt(device);
        } catch (error) {
            if (device === 'wasm' || /network|fetch|load failed/i.test(error.message)) throw error;
            console.warn('The graphics card gave no usable answer; using the processor instead.', error);
            await unloadModel(model === 'bert' ? BERT.id : MINILM.id);
            return attempt('wasm');
        }
    },
    async sentence({ model, text }) {
        const start = performance.now();
        const vector = await running[model].sentence(text);
        return { vector, milliseconds: performance.now() - start, unknown: running[model].unknown(text) };
    },
    word: ({ text, word }) => running.bert.word(text, word)
};

/** One job at a time: the graphics card runs one model call after another anyway. */
let queue = Promise.resolve();
addEventListener('message', ({ data: { call, name, detail } }) => {
    queue = queue.then(async () => {
        try {
            postMessage({ call, result: await jobs[name](detail) });
        } catch (error) {
            console.warn(error);
            postMessage({ call, error: String(error?.message ?? error) });
        }
    });
});
