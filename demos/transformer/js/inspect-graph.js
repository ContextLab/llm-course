/**
 * Make GPT-2 show its work.
 *
 * The published ONNX file of GPT-2 returns only the final scores. ONNX is a protocol-buffer
 * format, so without touching any weights we can
 *   1. list values from the middle of the network as extra outputs,
 *   2. add a "logit lens": the model's own last step (final layer norm, then the output
 *      matrix) applied to the token vectors after every block, and
 *   3. add three on/off inputs: position embeddings, attention, feed-forward.
 *
 * Everything new is appended to the end of the file (a protocol buffer may contain a message in
 * two pieces, and readers merge them). Switches need one more trick: the value being switched is
 * renamed where it is produced, to a name of the same length, and an appended multiplication
 * recreates it under its old name. So the file can be edited while it is still downloading.
 */

export const GPT2 = { model: 'Xenova/gpt2', file: 'decoder_model', layers: 12, heads: 12, width: 768, headWidth: 64, hidden: 3072, vocabulary: 50257, parameters: 124439808 };
export const LENS_TOP_K = 10;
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

const layerIndexes = Array.from({ length: GPT2.layers }, (_, i) => i);

/** Values multiplied by a switch: name in the graph -> switch input. */
const switched = new Map([
    [TENSORS.positionEmbedding, 'use_positions'],
    ...layerIndexes.map((i) => [TENSORS.attentionUpdate(i), 'use_attention']),
    // Block 1's feed-forward network stays on: in GPT-2 it finishes the job of the embeddings, and
    // without it every later block receives input unlike anything it was trained on.
    ...layerIndexes.slice(1).map((i) => [TENSORS.feedForwardUpdate(i), 'use_feedforward'])
]);
const renamed = (name) => name.slice(0, -1) + 'X';

/* ---- protocol buffers: just enough to write and read ONNX ---- */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function varint(n) {
    const bytes = [];
    while (n > 127) { bytes.push((n % 128) | 128); n = Math.floor(n / 128); }
    bytes.push(n);
    return bytes;
}
const integer = (field, n) => [...varint(field * 8), ...varint(n)];
function chunk(field, content) {
    const bytes = typeof content === 'string' ? encoder.encode(content) : content;
    return [...varint(field * 8 + 2), ...varint(bytes.length), ...bytes];
}

const FLOAT = 1, INT64 = 7;
const node = (op, inputs, outputs, attributes = {}) => chunk(1, [
    ...inputs.flatMap((name) => chunk(1, name)),
    ...outputs.flatMap((name) => chunk(2, name)),
    ...chunk(3, `inspect_${outputs[0]}`),
    ...chunk(4, op),
    ...Object.entries(attributes).flatMap(([name, value]) => chunk(5, [
        ...chunk(1, name),
        ...(Array.isArray(value)
            ? [...value.flatMap((v) => integer(8, v)), ...integer(20, 7)]
            : [...integer(3, value), ...integer(20, 2)])
    ]))
]);
const int64Constant = (name, values) => chunk(5, [
    ...integer(1, values.length), ...integer(2, INT64), ...values.flatMap((v) => integer(7, v)), ...chunk(8, name)
]);
const declare = (field, name, type, shape) => chunk(field, [
    ...chunk(1, name),
    ...chunk(2, chunk(1, [
        ...integer(1, type),
        ...(shape ? chunk(2, shape.flatMap((n) => chunk(1, integer(1, n)))) : [])
    ]))
]);

/** The bytes added to the end of the model file. */
export function appendedBytes() {
    const graph = [];
    for (const name of SWITCHES) graph.push(...declare(11, name, FLOAT, [1]));
    for (const [name, input] of switched) graph.push(...node('Mul', [renamed(name), input], [name]));

    // Logit lens: stack the 13 states (embedding, then each block's output), then finish as GPT-2 does.
    const states = [TENSORS.embedding, ...layerIndexes.map(TENSORS.blockOutput)];
    graph.push(
        ...int64Constant('lens_k', [LENS_TOP_K]),
        ...int64Constant('lens_repeat', [states.length, 1, 1]),
        ...int64Constant('lens_last', [states.length - 1]),
        ...node('Concat', states, ['lens_states'], { axis: 0 }),
        ...node('ReduceMean', ['lens_states'], ['lens_mean'], { axes: [2], keepdims: 1 }),
        ...node('Sub', ['lens_states', 'lens_mean'], ['lens_centered']),
        ...node('Mul', ['lens_centered', 'lens_centered'], ['lens_squared']),
        ...node('ReduceMean', ['lens_squared'], ['lens_variance'], { axes: [2], keepdims: 1 }),
        ...node('Add', ['lens_variance', `${T}/ln_f/Constant_1_output_0`], ['lens_variance_safe']),
        ...node('Sqrt', ['lens_variance_safe'], ['lens_deviation']),
        ...node('Div', ['lens_centered', 'lens_deviation'], ['lens_normalized']),
        ...node('Mul', ['lens_normalized', 'transformer.ln_f.weight'], ['lens_scaled']),
        ...node('Add', ['lens_scaled', 'transformer.ln_f.bias'], ['lens_shifted']),
        ...node('MatMul', ['lens_shifted', 'transformer.wte.weight_transposed'], ['lens_scores']),
        ...node('Softmax', ['lens_scores'], ['lens_softmax'], { axis: 2 }),
        ...node('TopK', ['lens_softmax', 'lens_k'], [TENSORS.lensProbabilities, TENSORS.lensTokens], { axis: 2 }),
        // How likely each state already finds the tokens that the last state ranks highest.
        ...node('Gather', [TENSORS.lensTokens, 'lens_last'], ['lens_final_tokens'], { axis: 0 }),
        ...node('Tile', ['lens_final_tokens', 'lens_repeat'], ['lens_final_everywhere']),
        ...node('GatherElements', ['lens_softmax', 'lens_final_everywhere'], [TENSORS.lensFinal], { axis: 2 }),
        ...declare(12, TENSORS.lensProbabilities, FLOAT),
        ...declare(12, TENSORS.lensTokens, INT64),
        ...declare(12, TENSORS.lensFinal, FLOAT),
        ...[TENSORS.tokenEmbedding, TENSORS.positionEmbedding, TENSORS.embedding].flatMap((name) => declare(12, name, FLOAT)),
        ...layerIndexes.flatMap((i) => [
            TENSORS.query, TENSORS.attention, TENSORS.attentionUpdate, TENSORS.neurons, TENSORS.feedForwardUpdate, TENSORS.blockOutput
        ].flatMap((name) => declare(12, name(i), FLOAT)))
    );
    return new Uint8Array(chunk(7, graph));
}

/** Read one protobuf field at `offset`; null when the buffer ends before the field does. */
function readField(bytes, offset) {
    let position = offset;
    const read = () => {
        let value = 0, scale = 1;
        for (;;) {
            if (position >= bytes.length) return null;
            const byte = bytes[position++];
            value += (byte & 127) * scale;
            if (byte < 128) return value;
            scale *= 128;
        }
    };
    const tag = read();
    if (tag === null) return null;
    const type = tag % 8;
    const length = type === 0 ? 0 : type === 2 ? read() : type === 5 ? 4 : 8;
    if (length === null || (type === 0 && read() === null)) return null;
    return { field: Math.floor(tag / 8), type, start: position, end: position + length };
}

/**
 * Rename the switched values where they are produced, in place.
 * @returns {boolean} false when `head` does not yet contain the whole list of operations
 */
export function renameSwitched(head) {
    let offset = 0;
    for (;;) { // the fields before the graph: version, producer
        const field = readField(head, offset);
        if (!field) return false;
        if (field.field === 7) { offset = field.start; break; }
        if (field.end > head.length) return false;
        offset = field.end;
    }
    const found = [];
    for (;;) {
        const operation = readField(head, offset);
        if (!operation) return false;
        if (operation.field !== 1) break; // operations come first; weights follow
        if (operation.end > head.length) return false;
        for (let inner = operation.start; inner < operation.end;) {
            const part = readField(head, inner);
            if (part.field === 2 && switched.has(decoder.decode(head.subarray(part.start, part.end)))) found.push(part.end - 1);
            inner = part.end;
        }
        offset = operation.end;
    }
    if (found.length !== switched.size) {
        throw new Error('The GPT-2 file on Hugging Face has changed, so this page cannot read its inner values.');
    }
    for (const last of found) head[last] = 'X'.charCodeAt(0);
    return true;
}

/** A stream that turns the published GPT-2 file into one that reports its inner values. */
export function inspectStream() {
    let head = new Uint8Array(0);
    let done = false;
    return new TransformStream({
        transform(bytes, controller) {
            if (done) return controller.enqueue(bytes);
            const joined = new Uint8Array(head.length + bytes.length);
            joined.set(head);
            joined.set(bytes, head.length);
            head = joined;
            if (renameSwitched(head)) {
                done = true;
                controller.enqueue(head);
                head = null;
            }
        },
        flush(controller) {
            if (!done) throw new Error('The GPT-2 download ended early.');
            controller.enqueue(appendedBytes());
        }
    });
}
