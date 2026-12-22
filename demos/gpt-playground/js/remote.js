/** The page's side of worker.js: load a model there, ask it questions, and close it to free its memory. */
import { loadTokenizer } from '../../shared/js/model-loader.js';

export class LanguageModel {
    /**
     * @param {object} spec from models.js
     * @param {object} status a ModelStatus
     * @param {(cancel: () => void) => void} onStart receives a function that abandons the download
     */
    static async open(spec, status, onStart) {
        const model = new LanguageModel(spec, status);
        onStart(() => model.close('Stopped'));
        try {
            [model.device, model.tokenizer] = await Promise.all([model.ask('load', spec), loadTokenizer(spec.id)]);
            return model;
        } catch (error) {
            model.close();
            throw error;
        }
    }

    constructor(spec, status) {
        this.spec = spec;
        this.calls = new Map();
        this.count = 0;
        // Passing on the page's query keeps ?device=wasm working inside the worker.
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
            this.close(event.message || 'Failed to fetch the model code');
        });
    }

    ask(name, detail) {
        if (this.closed) return Promise.reject(new Error(this.closed));
        return new Promise((resolve, reject) => {
            this.calls.set(++this.count, { resolve, reject });
            this.worker.postMessage({ call: this.count, name, detail });
        });
    }

    close(reason = 'The model was closed.') {
        this.closed ??= reason;
        this.worker.terminate();
        for (const { reject } of this.calls.values()) reject(new Error(this.closed));
        this.calls.clear();
    }

    /** Token IDs of a text, with the start marker in front if the model expects one. */
    encode(text) {
        const ids = Array.from(this.tokenizer.encode(text), Number);
        return this.spec.start === undefined ? ids : [this.spec.start, ...ids];
    }

    /** Token IDs of a question in the model's chat format, ready for it to answer. */
    encodeChat(question) {
        const text = this.tokenizer.apply_chat_template([{ role: 'user', content: question }], { tokenize: false, add_generation_prompt: true });
        return { text, ids: Array.from(this.tokenizer.encode(text), Number) };
    }

    word(id) { return this.decode([id]); }
    decode(ids) { return ids.length === 0 ? '' : this.tokenizer.decode(ids, { clean_up_tokenization_spaces: false }); }
    /** Both kinds of model mark the end of a text with a special token. */
    isEnd(id) { return id === (this.spec.end ?? this.spec.start) || id === this.spec.start; }

    next(rows) { return this.ask('next', rows); }
    judge(ids, from) { return this.ask('judge', { ids, from }); }
}
