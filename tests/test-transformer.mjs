#!/usr/bin/env node
/**
 * Tests for the "Inside a transformer" demo (demos/transformer).
 * Run with: npm run test:transformer
 *
 * Uses the demo's own modules and the real GPT-2 file the page downloads (131 MB, fetched once
 * and kept in node_modules/.cache). The network runs in onnxruntime-node instead of the browser.
 * transformer-reference.json holds values of full-precision GPT-2, computed without ONNX by
 * demos/transformer/scripts/check_gpt2.py.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import ort from 'onnxruntime-node';
import { AutoTokenizer } from '@huggingface/transformers';
import { GPT2, LENS_TOP_K, SWITCHES, TENSORS } from '../demos/transformer/js/inspect-graph.js';
import { Trace, dot, softmax, vectorLength, visibleToken } from '../demos/transformer/js/trace.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const modelPath = path.join(root, 'node_modules/.cache/llm-course', GPT2.model, 'onnx', `${GPT2.file}_quantized.onnx`);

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
    console.log('Downloading GPT-2 (131 MB, first run only)…');
    fs.mkdirSync(path.dirname(modelPath), { recursive: true });
    const response = await fetch(`https://huggingface.co/${GPT2.model}/resolve/main/onnx/${GPT2.file}_quantized.onnx`);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(`${modelPath}.${process.pid}.part`));
    fs.renameSync(`${modelPath}.${process.pid}.part`, modelPath);
}

const session = await ort.InferenceSession.create(modelPath);
const tokenizer = await AutoTokenizer.from_pretrained(GPT2.model);

async function run(text, switches = {}) {
    const ids = Array.from(tokenizer.encode(text));
    const inputs = { input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]) };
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

await test('the file reports every value the page asks for', () => {
    for (const name of Object.values(TENSORS)) {
        const names = typeof name === 'function' ? Array.from({ length: GPT2.layers }, (_, i) => name(i)) : [name];
        for (const n of names) assert.ok(session.outputNames.includes(n), n);
    }
    for (const name of SWITCHES) assert.ok(session.inputNames.includes(name), name);
});
const reference = JSON.parse(fs.readFileSync(path.join(root, 'tests/transformer-reference.json'), 'utf8'));
await test('probabilities, early guesses and attention match full-precision GPT-2', async () => {
    let early = 0, same = 0;
    for (const { text, ids, top, early: guesses, previousTokenHead } of reference) {
        const { trace: t, ids: ours, outputs } = await run(text);
        assert.deepEqual(ours, ids, text);
        const scores = Array.from(outputs.logits.data.slice(last(t) * GPT2.vocabulary));
        const highest = scores.reduce((a, b) => Math.max(a, b));
        const total = scores.reduce((sum, s) => sum + Math.exp(s - highest), 0);
        for (const [id, p] of top) close(Math.exp(scores[id] - highest) / total, p, 0.03, `${text}: ${tokenizer.decode([id])}`);
        assert.equal(t.guesses(GPT2.layers, last(t))[0].id, top[0][0], `${text}: first choice`);
        guesses.forEach(([id], state) => { early++; same += t.guesses(state, last(t))[0].id === id; });
        previousTokenHead.forEach((p, i) => close(t.attention(4, 11, i + 1)[i], p, 0.06, `${text}: block 5 head 12, token ${i + 2}`));
    }
    assert.ok(same / early > 0.95, `${same} of ${early} early guesses agree`);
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
    const page = fs.readFileSync(path.join(root, 'demos/transformer/js/app.js'), 'utf8');
    const examples = [...page.match(/const EXAMPLES = \[([\s\S]*?)\n\];/)[1].matchAll(/'(.+)'/g)].map((m) => m[1]);
    assert.ok(examples.length >= 5);
    for (const text of examples) assert.ok(reference.some((r) => r.text === text), `${text}: missing from the reference values; run check_gpt2.py --write-reference`);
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
