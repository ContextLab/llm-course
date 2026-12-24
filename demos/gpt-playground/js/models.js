/**
 * The models this page can run. `start` is the marker both training sets put in front of every document.
 *
 * The files are the course's own, built by ../scripts/build_models.py from the original weights. The usual 4-bit and
 * 8-bit files are off by 10 percentage points on many probabilities: the 4-bit SmolLM2 gave " and" 38% after
 * "Monday, Tuesday, Wednesday,", where the full model gives it 4%. These are off by about 1, and the CPU and the GPU agree.
 */
export const BASE = {
    key: 'base', id: 'contextlab/smollm2-135m-onnx-8bit', name: 'SmolLM2', about: 'SmolLM2, 135 million parameters, 2024',
    dtype: 'q8', megabytes: 146, start: 0
};
export const GPT2 = {
    key: 'gpt2', id: 'contextlab/gpt2-small-onnx-8bit', name: 'GPT-2', about: 'GPT-2 small, 124 million parameters, 2019',
    dtype: 'q8', megabytes: 132, start: 50256
};
/** Its chat format ends each turn with token 2, <|im_end|>. */
export const INSTRUCT = {
    key: 'instruct', id: 'contextlab/smollm2-135m-instruct-onnx-8bit', name: 'SmolLM2 Instruct', about: 'SmolLM2 Instruct, the same network after instruction tuning',
    dtype: 'q8', megabytes: 146, end: 2
};
export const WRITERS = [BASE, GPT2];

/** Longest text the page sends to a model, in tokens. */
export const MAX_TOKENS = 400;
