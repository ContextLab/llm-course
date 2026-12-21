#!/usr/bin/env node
/**
 * Tests for the "Inside a transformer" demo (demos/transformer).
 * Run with: npm run test:transformer
 *
 * Uses the demo's own modules and the real GPT-2 file the page downloads (127 MB, fetched once
 * and kept in node_modules/.cache). The network runs in onnxruntime-node instead of the browser.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import ort from 'onnxruntime-node';
import { AutoTokenizer } from '@huggingface/transformers';
import { GPT2, LENS_TOP_K, SWITCHES, TENSORS, appendedBytes, inspectStream, renameSwitched } from '../demos/transformer/js/inspect-graph.js';
import { Trace, dot, softmax, vectorLength, visibleToken } from '../demos/transformer/js/trace.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const modelPath = path.join(root, 'node_modules/.cache/llm-course/gpt2-decoder_model_quantized.onnx');

let passed = 0, failed = 0;
async function test(name, body) {
    try {
        await body();
        passed++;
        console.log(`✓ ${name}`);
    } catch (error) {
        failed++;
        console.log(`✗ ${name}\n  ${error.message}`);
    }
}
const close = (actual, expected, tolerance, what) =>
    assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} is not within ${tolerance} of ${expected}`);

if (!fs.existsSync(modelPath)) {
    console.log('Downloading GPT-2 (127 MB, first run only)…');
    fs.mkdirSync(path.dirname(modelPath), { recursive: true });
    const response = await fetch(`https://huggingface.co/${GPT2.model}/resolve/main/onnx/${GPT2.file}_quantized.onnx`);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(`${modelPath}.part`));
    fs.renameSync(`${modelPath}.part`, modelPath);
}

async function inspect(bytes, chunkSize) {
    const source = new ReadableStream({
        start(controller) {
            for (let i = 0; i < bytes.length; i += chunkSize) controller.enqueue(new Uint8Array(bytes.subarray(i, i + chunkSize)));
            controller.close();
        }
    });
    const chunks = [];
    for await (const chunk of source.pipeThrough(inspectStream())) chunks.push(chunk);
    return Buffer.concat(chunks);
}

const original = fs.readFileSync(modelPath);
const inspected = await inspect(original, 1 << 20);

console.log('\nEditing the model file');
await test('only the switched names change; everything else is appended', () => {
    assert.equal(inspected.length, original.length + appendedBytes().length);
    let changed = 0;
    for (let i = 0; i < original.length; i++) if (original[i] !== inspected[i]) changed++;
    assert.equal(changed, 1 + 12 + 11); // positions, 12 attention layers, 11 feed-forward networks
});
await test('the result does not depend on how the download is split up', async () => {
    assert.ok(inspected.equals(await inspect(original, 70001)));
});
await test('an incomplete list of operations is reported as incomplete', () => {
    assert.equal(renameSwitched(new Uint8Array(original.subarray(0, 100000))), false);
});
await test('a different model is refused, not silently mislabeled', () => {
    const other = Buffer.from(original.subarray(0, 4 << 20));
    for (let at = other.indexOf('/transformer/wpe/Gather_output_0'); at >= 0; at = other.indexOf('/transformer/wpe/Gather_output_0', at)) other[at + 13] = 0x71;
    assert.throws(() => renameSwitched(new Uint8Array(other)), /has changed/);
});
await test('a download that stops early is an error', async () => {
    await assert.rejects(inspect(original.subarray(0, 100000), 5000), /ended early/);
});

const session = await ort.InferenceSession.create(inspected);
const tokenizer = await AutoTokenizer.from_pretrained(GPT2.model);

const baseInputs = (ids) => ({
    input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    attention_mask: new ort.Tensor('int64', new BigInt64Array(ids.length).fill(1n), [1, ids.length])
});
async function run(text, switches = {}) {
    const ids = Array.from(tokenizer.encode(text));
    const inputs = baseInputs(ids);
    for (const name of SWITCHES) inputs[name] = new ort.Tensor('float32', [switches[name] ?? 1], [1]);
    const outputs = await session.run(inputs);
    const trace = new Trace(ids, ids.map((id) => tokenizer.decode([id])), (name) => outputs[name].data);
    return { trace, outputs, ids };
}
const word = (guess) => tokenizer.decode([guess.id]);
const last = (trace) => trace.length - 1;

console.log('\nThe page shows what GPT-2 really computes');
const mary = await run('When Mary and John went to the store, John gave a drink to');
const { trace } = mary;

await test('with everything on, the edited model gives the same scores as the published one', async () => {
    // ONNX Runtime merges operations for speed, and the extra outputs limit which ones it may merge. That
    // shifts 8-bit rounding a little, so compare the two graphs exactly as written.
    const asWritten = { graphOptimizationLevel: 'disabled' };
    const plain = await ort.InferenceSession.create(original, asWritten);
    const edited = await ort.InferenceSession.create(inspected, asWritten);
    const on = Object.fromEntries(SWITCHES.map((name) => [name, new ort.Tensor('float32', [1], [1])]));
    const expected = (await plain.run(baseInputs(mary.ids))).logits.data;
    const actual = (await edited.run({ ...baseInputs(mary.ids), ...on })).logits.data;
    await Promise.all([plain.release(), edited.release()]);
    let worst = 0;
    for (let i = 0; i < expected.length; i++) worst = Math.max(worst, Math.abs(expected[i] - actual[i]));
    assert.ok(worst === 0, `largest difference ${worst}`);
});
await test('the last row of the lens is the real prediction', () => {
    const scores = Array.from(mary.outputs.logits.data.slice(last(trace) * GPT2.vocabulary, (last(trace) + 1) * GPT2.vocabulary));
    const highest = scores.reduce((a, b) => Math.max(a, b));
    const total = scores.reduce((sum, s) => sum + Math.exp(s - highest), 0);
    const ranked = scores.map((s, id) => ({ id, p: Math.exp(s - highest) / total })).sort((a, b) => b.p - a.p);
    trace.guesses(GPT2.layers, last(trace)).forEach((g, i) => {
        assert.equal(g.id, ranked[i].id);
        close(g.probability, ranked[i].p, 1e-4, `guess ${i + 1}`);
    });
});
await test('the rise of a final guess ends at its final probability and matches the grid', () => {
    for (const rank of [0, 1, 2]) {
        const final = trace.guesses(GPT2.layers, last(trace))[rank];
        const rise = trace.rise(last(trace), rank);
        assert.equal(rise.length, GPT2.layers + 1);
        close(rise.at(-1), final.probability, 1e-6, 'final probability');
        rise.forEach((p, state) => {
            const same = trace.guesses(state, last(trace)).find((g) => g.id === final.id);
            if (same) close(same.probability, p, 1e-6, `state ${state}`);
        });
    }
});
await test('token embedding + position embedding = input to block 1', () => {
    for (let token = 0; token < trace.length; token++) {
        const [a, b, sum] = [trace.tokenEmbedding(token), trace.positionEmbedding(token), trace.embedding(token)];
        assert.equal(sum.length, GPT2.width);
        sum.forEach((n, i) => close(n, a[i] + b[i], 1e-5, `column ${i}`));
    }
});
await test('attention worked out from Q and K equals the weights the model used, in all 144 heads', () => {
    for (let layer = 0; layer < GPT2.layers; layer++) {
        for (let head = 0; head < GPT2.heads; head++) {
            for (const from of [0, 5, last(trace)]) {
                const { rows } = trace.workedAttention(layer, head, from);
                const model = trace.attention(layer, head, from);
                rows.forEach((r) => close(r.weight, model[r.token], 1e-3, `block ${layer + 1} head ${head + 1} token ${from}`));
                close(rows.reduce((sum, r) => sum + r.weight, 0), 1, 1e-6, 'sum of weights');
            }
        }
    }
});
await test('tokens never attend to later tokens', () => {
    for (let layer = 0; layer < GPT2.layers; layer++) {
        for (let head = 0; head < GPT2.heads; head++) {
            for (let from = 0; from < last(trace); from++) {
                assert.ok(trace.attention(layer, head, from).slice(from + 1).every((w) => w === 0));
            }
        }
    }
});
await test('incoming + attention + feed-forward = outgoing, in every block', () => {
    for (let layer = 0; layer < GPT2.layers; layer++) {
        const { incoming, attention, feedForward, outgoing } = trace.residual(layer, 3);
        outgoing.forEach((n, i) => close(n, incoming[i] + attention[i] + feedForward[i], 1e-3, `block ${layer + 1} column ${i}`));
    }
});
await test('feed-forward values have passed through GELU: 3,072 of them, none below -0.18', () => {
    const neurons = trace.neurons(4, 2);
    assert.equal(neurons.length, 3072);
    assert.ok(Math.min(...neurons) > -0.18);
    assert.ok(neurons.some((n) => n > 0));
});

console.log('\nThe experiments suggested on the page work');
await test('the same token in two places: same token embedding, different sum', async () => {
    const { trace: t } = await run('He put the key in the lock and opened the');
    const [first, second] = t.words.flatMap((w, i) => (w === ' the' ? [i] : []));
    assert.deepEqual(t.tokenEmbedding(first), t.tokenEmbedding(second));
    assert.notDeepEqual(t.embedding(first), t.embedding(second));
    assert.equal(t.changingColumns(6).length, 6);
});
await test('"The keys to the cabinet" continues with "are", which takes over only in late blocks', async () => {
    const { trace: t } = await run('The keys to the cabinet');
    assert.equal(word(t.guesses(12, last(t))[0]), ' are');
    assert.notEqual(word(t.guesses(6, last(t))[0]), ' are');
    const head = t.strongestHead((l, h) => t.attention(l, h, last(t))[1]);
    assert.deepEqual([head.layer + 1, head.head + 1], [12, 9]);
    assert.ok(head.share > 0.4);
});
await test('"John gave a drink to" continues with "Mary"', () => assert.equal(word(trace.guesses(12, last(trace))[0]), ' Mary'));
await test('the head shown first (block 5, head 12) attends to the previous token', () => {
    assert.ok(trace.headPattern(4, 11).previous > 0.9);
    const best = trace.strongestHead((l, h) => trace.headPattern(l, h).previous);
    assert.deepEqual([best.layer, best.head], [4, 11]);
});
await test('in every example sentence, block 5, head 12 is the strongest previous-token head, as in full-precision GPT-2', async () => {
    // The 8-bit rounding breaks this head for some sentences ("I think the dog saw the cat"): do not offer those as examples.
    const page = fs.readFileSync(path.join(root, 'demos/transformer/js/app.js'), 'utf8');
    const examples = [...page.match(/const EXAMPLES = \[([\s\S]*?)\n\];/)[1].matchAll(/'(.+)'/g)].map((m) => m[1]);
    assert.ok(examples.length >= 5);
    for (const text of examples) {
        const { trace: t } = await run(text);
        const best = t.strongestHead((l, h) => t.headPattern(l, h).previous);
        assert.deepEqual([best.layer, best.head], [4, 11], text);
        assert.ok(best.share > 0.8, `${text}: ${best.share}`);
    }
});
await test('without attention, "Thursday" is lost but "United States" survives', async () => {
    const off = { use_attention: 0 };
    const days = 'Monday, Tuesday, Wednesday,', states = 'She lives in the United';
    assert.equal(word((await run(days)).trace.guesses(12, 5)[0]), ' Thursday');
    assert.ok(!(await run(days, off)).trace.guesses(12, 5).some((g) => word(g) === ' Thursday'));
    for (const switches of [{}, off]) {
        const { trace: t } = await run(states, switches);
        assert.equal(word(t.guesses(12, last(t))[0]), ' States');
    }
});
await test('each switch really removes its part', async () => {
    const text = 'the robots will bring';
    assert.ok((await run(text, { use_positions: 0 })).trace.positionEmbedding(3).every((n) => n === 0));
    const quiet = (await run(text, { use_attention: 0 })).trace;
    const flat = (await run(text, { use_feedforward: 0 })).trace;
    for (let layer = 0; layer < GPT2.layers; layer++) {
        assert.equal(vectorLength(quiet.residual(layer, 3).attention), 0);
        assert.equal(vectorLength(flat.residual(layer, 3).feedForward) === 0, layer > 0, `block ${layer + 1}`);
    }
});

console.log('\nSmall helpers');
await test('softmax adds up to 1, keeps order, and gives masked entries nothing', () => {
    const weights = softmax([1, 3, -Infinity, 2]);
    close(weights.reduce((a, b) => a + b), 1, 1e-12, 'sum');
    assert.equal(weights[2], 0);
    assert.ok(weights[1] > weights[3] && weights[3] > weights[0]);
    close(softmax([1000, 1001])[1], Math.E / (1 + Math.E), 1e-9, 'large scores');
});
await test('dot product and vector length', () => {
    assert.equal(dot([1, 2, 3], [4, 5, 6]), 32);
    assert.equal(vectorLength([3, 4]), 5);
});
await test('invisible characters are made visible', () => {
    assert.equal(visibleToken(' the'), '␣the');
    assert.equal(visibleToken('\n'), '↵');
    assert.equal(visibleToken('\u200e'), '[U+200E]');
    assert.equal(visibleToken('<b>'), '<b>');
});
await test('one-token texts work', async () => {
    const { trace: t } = await run('a');
    assert.equal(t.length, 1);
    assert.equal(t.headPattern(0, 0), null);
    close(t.attention(0, 0, 0)[0], 1, 1e-6, 'only choice');
    assert.equal(t.guesses(12, 0).length, LENS_TOP_K);
    assert.equal(t.changingColumns(6).length, 6);
});

console.log(`\n${passed} passed, ${failed} failed`);
await session.release();
process.exitCode = failed ? 1 : 0;
