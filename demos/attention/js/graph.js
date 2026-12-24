/**
 * Make a published ONNX model report its attention weights.
 *
 * The files on Hugging Face return only the final result, so asking them for "attentions" gives
 * nothing. The weights are computed inside, though: each layer has one softmax, and its result has
 * a name. ONNX is a protocol-buffer format, in which a message may arrive in two pieces, so a few
 * bytes added to the end of the file are enough to list those results as extra outputs. No weight
 * and no operation changes.
 *
 * (GPT-2 needs none of this: the file it shares with the transformer demo already reports them.)
 */

const encoder = new TextEncoder();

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

/** Element types as ONNX numbers them. */
export const FLOAT32 = 1, FLOAT16 = 10;

/** Name of each layer's softmax result. `prefix` is what the exporter put before "layer.0". */
export const attentionNames = ({ layers, prefix, suffix = '/attention/self/Softmax_output_0' }) =>
    Array.from({ length: layers }, (_, i) => `${prefix}${i}${suffix}`);

/** The bytes to add to the end of the file so that the named values become outputs. */
export function outputBytes(names, type = FLOAT32) {
    const outputs = names.flatMap((name) => chunk(12, [...chunk(1, name), ...chunk(2, chunk(1, integer(1, type)))]));
    return new Uint8Array(chunk(7, outputs));
}

/** Pass a download through unchanged, then add `bytes`. */
export function appendStream(bytes) {
    return new TransformStream({ flush(controller) { controller.enqueue(bytes); } });
}
