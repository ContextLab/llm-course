/**
 * Shared model loader for the course demos.
 *
 * Every demo that runs a neural network in the browser should load it through
 * this module, so that all demos pin one Transformers.js version, pick the GPU
 * when there is one, fall back to the CPU when there isn't, show real download
 * progress, and never leave a visitor looking at a silent spinner.
 *
 *   import { loadPipeline, ModelStatus } from '../../shared/js/model-loader.js';
 *
 *   const status = new ModelStatus(document.getElementById('model-status'));
 *   const extractor = await loadPipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
 *       label: 'MiniLM sentence embeddings', status
 *   });
 */

export const TRANSFORMERS_VERSION = '4.3.2';
const TRANSFORMERS_URL = `https://cdn.jsdelivr.net/npm/@huggingface/transformers@${TRANSFORMERS_VERSION}`;

/** Default precision per device: 8-bit is fastest on the CPU, 16-bit floats suit the GPU. */
export const DEFAULT_DTYPE = { webgpu: 'fp16', wasm: 'q8' };

/** Classroom wifi drops large downloads; files that already finished are cached and not fetched again. */
const MAX_DOWNLOAD_ATTEMPTS = 3;
/** The engine that runs models failed to download. It keeps that failure until the page is reloaded. */
const needsReload = (error) => /no available backend/i.test(String(error?.message || error));

const isNetworkError = (error) => /network error|failed to fetch|load failed|error loading dynamically imported|ERR_NETWORK/i.test(String(error?.message || error));

let libraryPromise = null;
let devicePromise = null;
const loaded = new Map(); // key -> Promise<model or pipeline>

/** Browsers may remember a failed import, so each retry uses a slightly different address. */
async function importWithRetry() {
    for (let attemptNumber = 1; ; attemptNumber++) {
        try {
            return await import(attemptNumber === 1 ? TRANSFORMERS_URL : `${TRANSFORMERS_URL}?retry=${attemptNumber}`);
        } catch (error) {
            if (attemptNumber === MAX_DOWNLOAD_ATTEMPTS) throw error;
            await new Promise((resolve) => setTimeout(resolve, 1500 * attemptNumber));
        }
    }
}

/** Import Transformers.js once and configure it for a static site. */
export function getTransformers() {
    if (!libraryPromise) {
        libraryPromise = importWithRetry().then((lib) => {
            // Models live on the Hugging Face Hub. Without this the library first asks
            // our own web server for every file and fills the console with 404s.
            lib.env.allowLocalModels = false;
            return lib;
        }).catch((error) => {
            libraryPromise = null; // allow a retry after a dropped connection
            throw error;
        });
    }
    return libraryPromise;
}

/** 'webgpu' when a GPU with 16-bit float support is usable, otherwise 'wasm' (CPU). */
export function detectDevice() {
    if (!devicePromise) {
        devicePromise = (async () => {
            const forced = new URLSearchParams(location.search).get('device');
            if (forced === 'wasm' || forced === 'webgpu') return forced;
            try {
                const adapter = navigator.gpu && await navigator.gpu.requestAdapter();
                return adapter && adapter.features.has('shader-f16') ? 'webgpu' : 'wasm';
            } catch {
                return 'wasm';
            }
        })();
    }
    return devicePromise;
}

/** Combine per-file progress events into one {loaded, total} in bytes. */
function progressTracker(onProgress) {
    const files = new Map();
    return (event) => {
        if (!event.file || (event.status !== 'progress' && event.status !== 'done')) return;
        const previous = files.get(event.file) || { loaded: 0, total: 0 };
        files.set(event.file, event.status === 'done'
            ? { loaded: previous.total, total: previous.total }
            : { loaded: event.loaded || 0, total: event.total || 0 });
        let bytes = 0, total = 0;
        for (const f of files.values()) { bytes += f.loaded; total += f.total; }
        onProgress({ loaded: bytes, total });
    };
}

async function load(key, label, status, dtype, device, create) {
    if (loaded.has(key)) {
        const existing = await loaded.get(key);
        status?.ready(label, existing.device);
        return existing.value;
    }
    const attempt = (async () => {
        status?.start(label);
        const lib = await getTransformers();
        const preferred = device || await detectDevice();
        const devices = preferred === 'webgpu' ? ['webgpu', 'wasm'] : [preferred];
        let lastError;
        for (const d of devices) {
            for (let attemptNumber = 1; attemptNumber <= MAX_DOWNLOAD_ATTEMPTS; attemptNumber++) {
                try {
                    const value = await create(lib, {
                        device: d,
                        dtype: typeof dtype === 'object' ? dtype[d] : dtype,
                        progress_callback: progressTracker((p) => status?.progress(label, p))
                    });
                    return { value, device: d };
                } catch (error) {
                    console.warn(`[model-loader] ${key} failed on ${d} (attempt ${attemptNumber}):`, error);
                    lastError = error;
                    if (!isNetworkError(error)) break; // this device can't run it: try the next one
                    if (attemptNumber === MAX_DOWNLOAD_ATTEMPTS) throw error; // another device won't fix the network
                    status?.retrying(label);
                    await new Promise((resolve) => setTimeout(resolve, 1500 * attemptNumber));
                }
            }
        }
        throw lastError;
    })();
    loaded.set(key, attempt);
    try {
        const result = await attempt;
        status?.ready(label, result.device);
        return result.value;
    } catch (error) {
        loaded.delete(key); // so that trying again really tries again
        status?.fail(label, error);
        throw error;
    }
}

/**
 * Load a Transformers.js pipeline (cached: a second call returns the same one).
 * @param {string} task e.g. 'feature-extraction', 'text-generation', 'fill-mask'
 * @param {string} model Hugging Face model id with ONNX weights
 * @param {{label?: string, status?: ModelStatus, dtype?: string|{webgpu: string, wasm: string}, device?: string}} options
 */
export function loadPipeline(task, model, { label = model, status, dtype = DEFAULT_DTYPE, device } = {}) {
    return load(`${task}:${model}:${JSON.stringify(dtype)}:${device || ''}`, label, status, dtype, device,
        (lib, options) => lib.pipeline(task, model, options));
}

/**
 * Load a tokenizer and a model class directly, for demos that need raw logits or attentions.
 * @returns {Promise<{tokenizer: object, model: object, lib: object}>}
 */
export function loadModel(className, model, { label = model, status, dtype = DEFAULT_DTYPE, device, options = {} } = {}) {
    return load(`${className}:${model}:${JSON.stringify(dtype)}:${device || ''}`, label, status, dtype, device,
        async (lib, loadOptions) => {
            const [tokenizer, net] = await Promise.all([
                lib.AutoTokenizer.from_pretrained(model),
                lib[className].from_pretrained(model, { ...options, ...loadOptions })
            ]);
            return { tokenizer, model: net, lib };
        });
}

/** Load only a tokenizer (small and quick; no neural network involved). */
export async function loadTokenizer(model) {
    const lib = await getTransformers();
    return lib.AutoTokenizer.from_pretrained(model);
}

/** Release every loaded model whose key contains `model`, freeing its memory. */
export async function unloadModel(model) {
    for (const [key, promise] of [...loaded]) {
        if (!key.includes(`:${model}:`)) continue;
        loaded.delete(key);
        const { value } = await promise.catch(() => ({}));
        await (value?.model?.dispose?.() ?? value?.dispose?.());
    }
}

const megabytes = (bytes) => (bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0);

/** A small status line with a progress bar; styled by .model-status in demo-styles.css. */
export class ModelStatus {
    /**
     * @param {HTMLElement} element empty container to render into
     * @param {{onRetry?: () => void}} options onRetry adds a "Try again" button after a failure
     */
    constructor(element, { onRetry } = {}) {
        this.element = element;
        this.onRetry = onRetry;
        element.classList.add('model-status');
        element.setAttribute('role', 'status');
        element.setAttribute('aria-live', 'polite');
    }

    render(state, text, fraction = null) {
        this.element.dataset.state = state;
        this.element.replaceChildren();
        const line = document.createElement('div');
        line.className = 'model-status-text';
        line.textContent = text;
        this.element.append(line);
        if (fraction !== null) {
            const bar = document.createElement('progress');
            bar.max = 1;
            bar.value = fraction;
            this.element.append(bar);
        }
    }

    start(label) { this.render('loading', `Getting ${label} ready…`); }

    progress(label, { loaded: bytes, total }) {
        if (!total) return;
        if (bytes >= total) this.render('loading', `Starting ${label}…`);
        else this.render('loading', `Downloading ${label}: ${megabytes(bytes)} of ${megabytes(total)} MB (only needed once)`, bytes / total);
    }

    retrying(label) { this.render('loading', `The connection dropped while downloading ${label}. Trying again…`); }

    ready(label, device) {
        this.render('ready', `${label} is ready, running on your ${device === 'webgpu' ? 'GPU' : 'CPU'}.`);
    }

    fail(label, error) {
        const reload = needsReload(error);
        this.render('error', reload
            ? `${label} could not be started, probably because a download was interrupted. Check your internet connection, then reload the page.`
            : isNetworkError(error) ? `${label} could not be downloaded. Check your internet connection, then try again.`
            : `${label} could not be started: ${error?.message || error}`);
        if (this.onRetry || reload) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'btn btn-secondary';
            button.textContent = reload ? 'Reload the page' : 'Try again';
            button.addEventListener('click', reload ? () => location.reload() : this.onRetry);
            this.element.append(button);
        }
    }
}
