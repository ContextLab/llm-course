/** The page's side of worker.js: load a model there, ask it for probabilities, and end it. */
import { loadTokenizer } from '../../shared/js/model-loader.js';
import { MaskedLM } from './masked-lm.js';

const CLOSED = 'The model was closed.';

class ModelWorker {
    constructor(status) {
        this.calls = new Map();
        this.count = 0;
        // Passing the page's query keeps ?device=wasm working inside the worker.
        this.worker = new Worker(new URL(`worker.js${location.search}`, import.meta.url), { type: 'module' });
        this.worker.addEventListener('message', ({ data }) => {
            if (data.status) return status[data.status](data.label, data.detail);
            const { resolve, reject } = this.calls.get(data.call);
            this.calls.delete(data.call);
            if ('error' in data) reject(new Error(data.error));
            else resolve(data.result);
        });
        this.worker.addEventListener('error', (event) => {
            event.preventDefault();
            this.end(event.message || 'Failed to fetch the model code');
        });
    }

    ask(name, detail) {
        if (this.ended) return Promise.reject(new Error(this.ended));
        return new Promise((resolve, reject) => {
            this.calls.set(++this.count, { resolve, reject });
            this.worker.postMessage({ call: this.count, name, detail });
        });
    }

    end(reason = CLOSED) {
        this.ended ??= reason;
        this.worker.terminate();
        for (const { reject } of this.calls.values()) reject(new Error(this.ended));
        this.calls.clear();
    }
}

/** Load a model in a worker. `onStop(error)` is called if it fails later, for instance when the graphics card resets. */
export async function openModel(spec, { status, device, onStop }) {
    const worker = new ModelWorker(status);
    try {
        const used = await worker.ask('load', { spec, device });
        const tokenizer = await loadTokenizer(spec.id);
        const run = (ids, positions) => worker.ask('predict', { ids, positions }).catch((error) => {
            if (worker.ended !== CLOSED) onStop?.(error);
            throw error;
        });
        const lm = new MaskedLM({ tokenizer, run }, spec);
        lm.device = used;
        lm.close = () => worker.end(CLOSED);
        return lm;
    } catch (error) {
        worker.end();
        throw error;
    }
}
