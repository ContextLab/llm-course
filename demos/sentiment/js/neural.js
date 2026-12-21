/**
 * DistilBERT fine-tuned on SST-2 (single sentences from movie reviews, labeled positive or negative).
 * It has two outputs only, so it can never answer "neutral".
 */
import { loadModel } from '../../shared/js/model-loader.js';

export const MODEL = 'Xenova/distilbert-base-uncased-finetuned-sst-2-english';
export const LABEL = 'DistilBERT';
const MAX_TOKENS = 512;
const MAX_WORDS = 40;  // leave out single words up to this length...
const MAX_PIECES = 24; // ...and sentences beyond it

export class NeuralSentiment {
    /** @param {{tokenizer: Function, model: Function}} loaded from loadModel() */
    constructor({ tokenizer, model }) {
        this.tokenizer = tokenizer;
        this.model = model;
        const labels = Object.entries(model.config.id2label);
        this.positive = Number(labels.find(([, name]) => name === 'POSITIVE')[0]);
        this.queue = Promise.resolve(); // one text at a time: the runtime does not allow overlapping runs
    }

    static async load(status) {
        // Both files are about 70 MB. 4-bit weights are the small choice for the GPU, 8-bit for the CPU.
        return new NeuralSentiment(await loadModel('AutoModelForSequenceClassification', MODEL,
            { label: LABEL, status, dtype: { webgpu: 'q4f16', wasm: 'q8' } }));
    }

    /** Log-odds of "positive"; one text per run, so that padding cannot change the numbers. */
    logOdds(text) {
        const run = this.queue.then(async () => {
            const inputs = this.tokenizer(text, { truncation: true, max_length: MAX_TOKENS });
            const output = await this.model(inputs);
            const logits = output.logits.tolist ? output.logits.tolist()[0] : [...output.logits.data];
            const tokens = inputs.input_ids.dims[1];
            for (const tensor of [...Object.values(inputs), output.logits]) tensor.dispose?.();
            return { logOdds: Number(logits[this.positive]) - Number(logits[1 - this.positive]), tokens };
        });
        this.queue = run.catch(() => {});
        return run;
    }

    async analyze(text) {
        const { logOdds, tokens } = await this.logOdds(text);
        return { score: probability(logOdds), logOdds, label: logOdds >= 0 ? 'positive' : 'negative', truncated: tokens >= MAX_TOKENS };
    }

    /**
     * Which pieces mattered? Leave each one out, run the network again and see how the answer moves.
     * @param {() => boolean} cancelled checked between runs
     * @returns {Promise<{unit: 'word'|'sentence'|'part', parts: object[]}|null>} null if cancelled
     */
    async leaveOut(text, whole, cancelled = () => false) {
        const { unit, pieces } = splitPieces(text);
        const parts = [];
        for (let i = 0; i < pieces.length; i++) {
            await new Promise((resolve) => setTimeout(resolve)); // let the page breathe
            if (cancelled()) return null;
            const rest = pieces.filter((_, j) => j !== i).join(' ');
            if (!rest) { parts.push({ text: pieces[i], score: 0 }); continue; }
            const { logOdds } = await this.logOdds(rest);
            parts.push({ text: pieces[i], score: whole.logOdds - logOdds, without: probability(logOdds) });
        }
        return cancelled() ? null : { unit, parts };
    }
}

export const probability = (logOdds) => 1 / (1 + Math.exp(-logOdds));

export function splitPieces(text) {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length <= MAX_WORDS) return { unit: 'word', pieces: words };
    const sentences = text.split(/(?<=[.!?]["')\]]*)\s+/).filter(Boolean);
    const unit = sentences.length > 2 ? 'sentence' : 'part';
    const items = unit === 'sentence' ? sentences : words;
    const size = Math.ceil(items.length / MAX_PIECES);
    const pieces = [];
    for (let i = 0; i < items.length; i += size) pieces.push(items.slice(i, i + size).join(' '));
    return { unit: unit === 'sentence' && size === 1 ? 'sentence' : 'part', pieces };
}
