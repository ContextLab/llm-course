/** The page's side of worker.js: a neural bot whose model and conversation live in a worker. */
import { MODELS } from './neural-bot.js';

export class RemoteBot {
    /** @param {string} key @param {() => void} [onLost] called if the worker stops after it was ready */
    constructor(key, onLost = () => {}) {
        Object.assign(this, { key, onLost, worker: null, isReady: false, calls: new Map(), count: 0 });
    }

    ask(name, detail, onText) {
        if (!this.worker) return Promise.reject(new Error('The model is not loaded.'));
        return new Promise((resolve, reject) => {
            this.calls.set(++this.count, { resolve, reject, onText });
            this.worker.postMessage({ call: this.count, name, detail });
        });
    }

    /** End the worker, which frees its memory, and fail whatever was waiting for it. */
    end(reason) {
        this.worker?.terminate();
        this.worker = null;
        const wasReady = this.isReady;
        this.isReady = false;
        for (const { reject } of this.calls.values()) reject(new Error(reason));
        this.calls.clear();
        if (wasReady) this.onLost();
    }

    async load(status) {
        const { label } = MODELS[this.key];
        // Passing the page's query keeps ?device=wasm working inside the worker.
        this.worker = new Worker(new URL(`worker.js${location.search}`, import.meta.url), { type: 'module' });
        this.worker.addEventListener('message', ({ data }) => {
            if (data.status) return status[data.status](data.label, data.detail);
            const call = this.calls.get(data.call);
            if (!call) return;
            if ('text' in data) return call.onText?.(data.text);
            this.calls.delete(data.call);
            if ('error' in data) call.reject(new Error(data.error));
            else call.resolve(data.result);
        });
        this.worker.addEventListener('error', event => {
            event.preventDefault();
            this.end(event.message || 'Failed to fetch the model code');
        });
        try {
            const device = await this.ask('load', this.key);
            this.isReady = true;
            status.ready(label, device);
        } catch (error) {
            this.end(error.message);
            status.fail(label, error);
            throw error;
        }
    }

    reply(input, onText) { return this.ask('reply', input, onText); }

    /** Stop writing; what has been written so far is kept. */
    stop() { if (this.worker) this.ask('stop').catch(() => {}); }

    /** Forget the conversation. */
    reset() { if (this.worker) this.ask('reset').catch(() => {}); }
}
