/** Computes vectors for new sentences: GloVe in the page, BERT and MiniLM in worker.js. */
import { ModelStatus } from '../../shared/js/model-loader.js';
import { loadVectors } from '../../analogies/js/vectors.js';
import { averageGlove, methodById } from './methods.js';
import { TRIPLES } from './examples.js';

const NAMES = { glove: 'GloVe', bert: 'BERT', minilm: 'MiniLM' };

export class Live {
    /** @param {{store: import('./store.js').Store, element: (id: string) => HTMLElement, onChange: () => void}} options */
    constructor({ store, element, onChange }) {
        Object.assign(this, { store, onChange, state: { glove: 'off', bert: 'off', minilm: 'off' }, vectors: new Map(), times: { bert: [], minilm: [] }, calls: new Map(), count: 0 });
        this.status = Object.fromEntries(Object.keys(NAMES).map((id) => [id, new ModelStatus(element(id), { onRetry: () => this.load(id) })]));
    }

    ready(id) { return id === 'tfidf' || this.state[id] === 'ready'; }

    ask(name, detail) {
        this.worker ??= this.startWorker();
        return new Promise((resolve, reject) => {
            this.calls.set(++this.count, { resolve, reject });
            this.worker.postMessage({ call: this.count, name, detail });
        });
    }

    startWorker() {
        // Passing the page's query keeps ?device=wasm working inside the worker.
        const worker = new Worker(new URL(`worker.js${location.search}`, import.meta.url), { type: 'module' });
        worker.addEventListener('message', ({ data }) => {
            if (data.status) return this.status[data.model][data.status](data.label, data.detail);
            const { resolve, reject } = this.calls.get(data.call);
            this.calls.delete(data.call);
            if ('error' in data) reject(new Error(data.error));
            else resolve(data.result);
        });
        worker.addEventListener('error', (event) => {
            event.preventDefault();
            worker.terminate();
            this.worker = null;
            for (const id of ['bert', 'minilm']) {
                if (this.state[id] === 'ready') { this.state[id] = 'off'; this.status[id].fail(NAMES[id], new Error('it stopped. Try again.')); }
            }
            for (const { reject } of this.calls.values()) reject(new Error(event.message || 'Failed to fetch the model code'));
            this.calls.clear();
            this.onChange();
        });
        return worker;
    }

    /** Loads once, however often it is asked. @returns {Promise<boolean>} whether it worked */
    load(id) {
        if (this.state[id] === 'ready') return Promise.resolve(true);
        return (this.loading ??= {})[id] ??= (async () => {
            this.state[id] = 'loading';
            this.onChange();
            try {
                if (id === 'glove') {
                    this.status.glove.start(NAMES.glove);
                    this.glove = await loadVectors('glove', (p) => this.status.glove.progress(NAMES.glove, p));
                    this.status.glove.render('ready', `GloVe is ready: a table of ${this.glove.vocabularySize.toLocaleString('en-US')} words, looked up in this page.`);
                } else {
                    const check = { text: TRIPLES[0].start, vector: this.store.vector(id, TRIPLES[0].start) };
                    this.status[id].ready(NAMES[id], await this.ask('load', { model: id, check }));
                }
                this.state[id] = 'ready';
            } catch (error) {
                console.error(error);
                this.state[id] = 'off';
                this.status[id].fail(NAMES[id], /memory|alloc|aborted|^\d+$/i.test(error.message)
                    ? new Error('there was not enough free memory. Close other tabs and try again.') : error);
            }
            delete this.loading[id];
            this.onChange();
            return this.ready(id);
        })();
    }

    /**
     * A sentence's vector: the stored one, one computed before, or a new one.
     * @returns {Promise<{vector: ArrayLike<number>|null, missing?: string[]}|null>} null when the method is not loaded
     */
    async vector(id, text) {
        const stored = this.store.vector(id, text);
        if (stored) return { vector: stored, missing: id === 'glove' ? this.store.missing[text] : undefined };
        if (!this.ready(id)) return null;
        if (id === 'glove') return averageGlove(this.glove, text);
        const key = `${id} ${text}`;
        if (!this.vectors.has(key)) {
            if (this.vectors.size > 300) this.vectors.clear();
            const result = this.ask('sentence', { model: id, text }).then((r) => { this.times[id].push(r.milliseconds); return r; });
            result.catch(() => this.vectors.delete(key));
            this.vectors.set(key, result);
        }
        return this.vectors.get(key);
    }

    word(text, word) { return this.ask('word', { text, word }); }

    /** Typical time for one sentence so far, in milliseconds, or null. */
    speed(id) {
        const times = this.times[id].slice(-15).sort((a, b) => a - b);
        return times.length ? times[Math.floor(times.length / 2)] : null;
    }
}

/** Download size in MB; MiniLM comes in a smaller version for computers without a usable graphics card. */
export function size(id, device) {
    const { megabytes } = methodById[id];
    return typeof megabytes === 'number' ? megabytes : megabytes[device];
}
