/** The three models. Heads and layers count from 0 in code and from 1 on the page. */
import { GPT2 } from '../../transformer/js/inspect-graph.js';
import { FLOAT16, FLOAT32 } from './graph.js';

export const MODELS = {
    minilm: {
        key: 'minilm', name: 'MiniLM', id: 'Xenova/all-MiniLM-L6-v2', year: 2021, layers: 6, heads: 12, causal: false, megabytes: 24,
        about: 'A small network that turns sentences into vectors for search. It looks both ways.',
        className: 'AutoModel', dtype: 'q8', device: 'wasm', file: 'model_quantized.onnx', prefix: '/encoder/layer.', type: FLOAT32
    },
    bert: {
        key: 'bert', name: 'BERT', id: 'Xenova/bert-base-uncased', year: 2018, layers: 12, heads: 12, causal: false, megabytes: 97,
        about: 'Trained to fill in hidden words. It reads the whole sentence at once and looks both ways.',
        className: 'AutoModelForMaskedLM', dtype: 'q4f16', file: 'model_q4f16.onnx', prefix: '/bert/encoder/layer.', type: FLOAT16
    },
    gpt2: {
        key: 'gpt2', name: 'GPT-2', id: GPT2.model, year: 2019, layers: 12, heads: 12, causal: true, megabytes: 133,
        about: 'Trained to guess the next word. Every token looks only at itself and what came before.',
        prefix: '/transformer/h.', suffix: '/attn/Softmax_output_0', type: FLOAT32
    }
};

/** More tokens than this make the pictures unreadable. */
export const MAX_TOKENS = 24;
