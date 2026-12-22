/**
 * The course's own ONNX file of GPT-2 small, and the names of the values it reports.
 *
 * Usual files return only the final scores. This one is built by ../scripts/build_gpt2.py from the
 * original weights. It also returns values from the middle of the network and a "logit lens" (the
 * model's own last step applied after every block), and it has three on/off inputs. The names below
 * must match that script.
 */

/** `model` is the Hugging Face repository; its file is onnx/`file`_quantized.onnx. */
export const GPT2 = { model: 'contextlab/gpt2-small-onnx-inspect', file: 'model', layers: 12, heads: 12, width: 768, headWidth: 64, hidden: 3072, vocabulary: 50257, parameters: 124439808 };
export const LENS_TOP_K = 10;
/** Inputs that multiply a part's output: 1 = on, 0 = off. use_feedforward leaves block 1 alone (the script says why). */
export const SWITCHES = ['use_positions', 'use_attention', 'use_feedforward'];

const T = '/transformer';
const block = (i) => `${T}/h.${i}`;

/** Where each value lives in the graph. */
export const TENSORS = {
    tokenEmbedding: `${T}/wte/Gather_output_0`,
    positionEmbedding: `${T}/wpe/Gather_output_0`,
    embedding: `${T}/Add_output_0`,
    query: (i) => `${block(i)}/attn/Transpose_output_0`,
    key: (i) => `present.${i}.key`,
    value: (i) => `present.${i}.value`,
    attention: (i) => `${block(i)}/attn/Softmax_output_0`,
    attentionUpdate: (i) => `${block(i)}/attn/c_proj/Reshape_1_output_0`,
    neurons: (i) => `${block(i)}/mlp/act/Mul_3_output_0`,
    feedForwardUpdate: (i) => `${block(i)}/mlp/c_proj/Reshape_1_output_0`,
    blockOutput: (i) => `${block(i)}/Add_1_output_0`,
    lensProbabilities: 'lens_probabilities',
    lensTokens: 'lens_tokens',
    lensFinal: 'lens_final_probabilities'
};
