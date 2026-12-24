/**
 * The two neural chatbots. Both run in the browser and write one token at a time.
 * The page runs this inside worker.js.
 * Each reply comes with a trace: the exact text the model read, and for every token
 * the candidates it was choosing between, with their probabilities after the penalties
 * in `generation`, which are what decide the choice.
 */

import { loadModel } from '../../shared/js/model-loader.js';

export const MODELS = {
    blenderbot: {
        id: 'Xenova/blenderbot_small-90M', className: 'AutoModelForSeq2SeqLM', label: 'BlenderBot Small',
        device: 'wasm', dtype: 'q8', megabytes: { webgpu: 118, wasm: 118 }, // small enough for the CPU; the 16-bit GPU version is 232 MB
        reads: 3, // messages, one per line; with more, its replies soon go in circles
        prompt: messages => messages.map(message => message.content.replace(/\s+/g, ' ')).join('\n'),
        generation: { max_new_tokens: 60, no_repeat_ngram_size: 3, repetition_penalty: 1.2 },
        maxTokens: 128
    },
    smollm: {
        id: 'HuggingFaceTB/SmolLM2-135M-Instruct', className: 'AutoModelForCausalLM', label: 'SmolLM2 135M',
        dtype: { webgpu: 'q4f16', wasm: 'q8' }, megabytes: { webgpu: 118, wasm: 137 },
        prompt: (messages, tokenizer) => tokenizer.apply_chat_template(messages, { tokenize: false, add_generation_prompt: true }),
        generation: { max_new_tokens: 100, repetition_penalty: 1.1 },
        maxTokens: 500
    }
};

const TOP = 5;

/** The most probable tokens for one step. */
function candidates(logits) {
    let max = -Infinity;
    for (const x of logits) if (x > max) max = x;
    let sum = 0;
    const best = []; // [logit, id], highest first
    for (let id = 0; id < logits.length; id++) {
        const x = logits[id];
        sum += Math.exp(x - max);
        if (best.length < TOP || x > best[best.length - 1][0]) {
            const at = best.findIndex(([value]) => x > value);
            best.splice(at < 0 ? best.length : at, 0, [x, id]);
            if (best.length > TOP) best.pop();
        }
    }
    return best.map(([x, id]) => ({ id, probability: Math.exp(x - max) / sum }));
}

export class NeuralBot {
    constructor(key) {
        this.config = MODELS[key];
        this.net = null;
        this.reset();
    }

    reset() {
        this.messages = [];
        this.stopping?.interrupt();
    }

    /** @returns {Promise<string>} the device in use: 'webgpu' or 'wasm' */
    async load(status) {
        const { id, className, label, device, dtype } = this.config;
        let used = null;
        const net = await loadModel(className, id, { label, device, dtype, status: { ...status, ready: (_, d) => { used = d; } } });
        // On the CPU the model never lets go of its thread. Without a pause between
        // tokens, the worker could not hear a click on Stop or Start over.
        const { model } = net;
        const forward = model.forward;
        model.forward = async (...args) => {
            await new Promise(resolve => setTimeout(resolve));
            return forward.apply(model, args);
        };
        // Reading the prompt is one long step that cannot be stopped: keep it short on the CPU.
        this.maxTokens = Math.min(this.config.maxTokens, used === 'wasm' ? 250 : Infinity);
        this.net = net;
        return used;
    }

    /** Stop writing; what has been written so far is kept. */
    stop() { this.stopping?.interrupt(); }

    /**
     * @param {string} input
     * @param {(textSoFar: string) => void} [onText] called as the reply grows
     */
    async reply(input, onText) {
        const { tokenizer, model, lib } = this.net;
        const conversation = this.messages;
        let messages = [...conversation, { role: 'user', content: input }].slice(-(this.config.reads ?? Infinity));
        const encode = () => {
            const prompt = this.config.prompt(messages, tokenizer);
            return { prompt, inputs: tokenizer(prompt, { add_special_tokens: this.config.className === 'AutoModelForSeq2SeqLM' }) };
        };
        let { prompt, inputs } = encode();
        let forgotten = 0;
        // Too long for the model: forget the oldest exchange first, then cut the message itself.
        while (inputs.input_ids.dims[1] > this.maxTokens) {
            if (messages.length > 2) { messages = messages.slice(2); forgotten += 2; }
            else messages = [{ role: 'user', content: messages[messages.length - 1].content.slice(0, Math.floor(messages[messages.length - 1].content.length * 0.7)) }];
            ({ prompt, inputs } = encode());
        }

        const steps = [];
        class Recorder extends lib.LogitsProcessor {
            _call(inputIds, logits) {
                steps.push(candidates(logits.data));
                return logits;
            }
        }
        const recorders = new lib.LogitsProcessorList();
        recorders.push(new Recorder());
        this.stopping = new lib.InterruptableStoppingCriteria();
        const promptTokens = inputs.input_ids.dims[1];
        const isDecoderOnly = this.config.className === 'AutoModelForCausalLM';
        const started = performance.now();
        let soFar = '';
        const output = await model.generate({
            ...inputs, ...this.config.generation, do_sample: false,
            logits_processor: recorders, stopping_criteria: this.stopping,
            streamer: onText && new lib.TextStreamer(tokenizer, {
                skip_prompt: isDecoderOnly, skip_special_tokens: true, callback_function: text => onText(soFar += text)
            })
        });
        const seconds = (performance.now() - started) / 1000;
        const ids = [...output.data].map(Number).slice(isDecoderOnly ? promptTokens : 1);
        output.dispose?.();
        for (const tensor of Object.values(inputs)) tensor.dispose?.();

        const text = id => tokenizer.decode([id], { skip_special_tokens: false, clean_up_tokenization_spaces: false });
        const tokens = ids.map((id, i) => ({
            id, text: text(id), probability: steps[i]?.find(c => c.id === id)?.probability ?? 0,
            candidates: (steps[i] || []).map(c => ({ ...c, text: text(c.id) }))
        }));
        const response = tokenizer.decode(ids, { skip_special_tokens: true }).trim() || '(The model wrote nothing.)';
        const end = tokens.length > 0 && Number(tokens[tokens.length - 1].id) === this.endToken();
        if (this.messages === conversation) this.messages = [...conversation, { role: 'user', content: input }, { role: 'assistant', content: response }];
        return {
            input, prompt, promptTokens, forgotten, tokens, response, seconds,
            finished: end ? 'end' : this.stopping.interrupted ? 'stopped' : 'limit'
        };
    }

    endToken() {
        const id = this.net.model.generation_config?.eos_token_id ?? this.net.model.config.eos_token_id;
        return Number(Array.isArray(id) ? id[0] : id);
    }
}
