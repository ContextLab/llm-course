/**
 * Runs the neural networks away from the page, so that typing and scrolling never stall.
 * Messages in:  {id, type: 'embed', texts} | {id, type: 'answer', model, question, passages, instruction} | {type: 'cancel', id}
 * Messages out: {status: [method, ...args]} for ModelStatus, {id, progress}, {id, result} or {id, error}.
 */
import { loadPipeline, unloadModel } from '../../shared/js/model-loader.js';
import { fitPrompt } from './prompt.js';
import { EMBEDDER, GENERATORS } from './presets.js';

const forward = (target) => Object.fromEntries(['start', 'progress', 'retrying', 'ready'].map((method) =>
    [method, (...args) => postMessage({ target, status: [method, ...args] })])
    .concat([['fail', (label, error) => postMessage({ target, status: ['fail', label, String(error?.message || error)] })]]));
const statuses = { embedder: forward('embedder'), generator: forward('generator') };

const MAX_NEW_TOKENS = 80;
const cancelled = new Set();
const nextMessage = () => new Promise((resolve) => setTimeout(resolve)); // lets a 'cancel' message in

// The 8-bit CPU version everywhere: it made the stored vectors, so the scores are directly comparable.
const getEmbedder = () => loadPipeline('feature-extraction', EMBEDDER,
    { label: 'MiniLM', status: statuses.embedder, dtype: 'q8', device: 'wasm' });

async function embed(id, { texts }) {
    const extractor = await getEmbedder();
    const limit = 512;
    const vectors = [];
    let tooLong = 0;
    for (const text of texts) {
        if (cancelled.has(id)) break;
        if (text.length > limit && extractor.tokenizer(text, { truncation: false }).input_ids.dims.at(-1) > limit) tooLong++;
        const output = await extractor(text, { pooling: 'mean', normalize: true });
        vectors.push(Float32Array.from(output.data));
        output.dispose?.();
        if (vectors.length % 5 === 0) {
            postMessage({ id, progress: vectors.length });
            await nextMessage();
        }
    }
    return { vectors, tooLong, cancelled: cancelled.has(id) };
}

let currentGenerator = null;

async function answer(id, { model, question, passages, instruction }) {
    const choice = GENERATORS[model];
    if (currentGenerator && currentGenerator !== model) await unloadModel(GENERATORS[currentGenerator].id); // only one large model at a time
    currentGenerator = model;
    const generator = await loadPipeline(choice.task, choice.id,
        { label: choice.name, status: statuses.generator, dtype: choice.dtype, device: choice.device });
    const wrap = (text) => choice.chat
        ? generator.tokenizer.apply_chat_template([{ role: 'user', content: text }], { tokenize: false, add_generation_prompt: true, enable_thinking: false })
        : text;
    const count = (text) => generator.tokenizer(wrap(text)).input_ids.dims.at(-1);
    const fitted = fitPrompt(question, passages, instruction, choice.contextTokens, count);
    const prompt = wrap(fitted.prompt);
    const started = performance.now();
    const [output] = await generator(prompt, {
        max_new_tokens: MAX_NEW_TOKENS, do_sample: false, ...(choice.chat && { return_full_text: false })
    });
    const milliseconds = performance.now() - started;
    const written = output.generated_text.trim();
    const length = generator.tokenizer(written, { add_special_tokens: false }).input_ids.dims.at(-1);
    return { ...fitted, prompt, answer: written, milliseconds, cutOff: length >= MAX_NEW_TOKENS - 2 && !/[.!?]$/.test(written) };
}

let queue = Promise.resolve(); // one job at a time

onmessage = ({ data }) => {
    if (data.type === 'cancel') {
        cancelled.add(data.id);
        return;
    }
    queue = queue.then(async () => {
        try {
            postMessage({ id: data.id, result: await (data.type === 'embed' ? embed : answer)(data.id, data) });
        } catch (error) {
            postMessage({ id: data.id, error: String(error?.message || error) });
        }
        cancelled.delete(data.id);
    });
};
