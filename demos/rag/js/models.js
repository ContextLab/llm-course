/** The page's side of worker.js: promises for jobs, and model status messages shown in the page. */

export class Models {
    /** @param {{embedder: ModelStatus, generator: ModelStatus}} statuses */
    constructor(statuses) {
        this.statuses = statuses;
        this.jobs = new Map();
        this.nextId = 1;
    }

    /** The worker (and with it any model code) starts only when it is first needed. */
    start() {
        this.worker = new Worker(new URL(`./worker.js${location.search}`, import.meta.url), { type: 'module' });
        this.worker.onmessage = ({ data }) => {
            if (data.status) {
                const [method, ...args] = data.status;
                this.statuses[data.target][method](...args);
                return;
            }
            const job = this.jobs.get(data.id);
            if (!job) return;
            if ('progress' in data) return job.onProgress?.(data.progress);
            this.jobs.delete(data.id);
            if ('error' in data) job.reject(new Error(data.error));
            else job.resolve(data.result);
        };
        this.worker.onerror = (event) => {
            event.preventDefault();
            const error = new Error(event.message || 'The model code could not be loaded. Check your connection.');
            this.worker.terminate();
            this.worker = null;
            for (const job of this.jobs.values()) job.reject(error);
            this.jobs.clear();
        };
    }

    run(message, onProgress) {
        if (!this.worker) this.start();
        const id = this.nextId++;
        const promise = new Promise((resolve, reject) => this.jobs.set(id, { resolve, reject, onProgress }));
        this.worker.postMessage({ ...message, id });
        return Object.assign(promise, { cancel: () => this.worker?.postMessage({ type: 'cancel', id }) });
    }

    /** @returns {Promise<{vectors: Float32Array[], tooLong: number, cancelled: boolean}>} */
    embed(texts, onProgress) { return this.run({ type: 'embed', texts }, onProgress); }

    answer(options) { return this.run({ type: 'answer', ...options }); }
}
