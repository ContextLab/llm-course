#!/usr/bin/env node
/**
 * Tests for the "Attention, up close" demo (demos/attention).
 * Run with: npm run test:attention
 *
 * Uses the demo's own modules, its stored maps, and the real model files the page downloads (251 MB for
 * the three, fetched once and kept in node_modules/.cache). The networks run in onnxruntime-node.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import ort from 'onnxruntime-node';
import { AutoTokenizer } from '@huggingface/transformers';
import { unpack } from '../demos/attention/js/builtin.js';
import { appendStream, attentionNames, outputBytes } from '../demos/attention/js/graph.js';
import { JOBS, locate, scoreHeads } from '../demos/attention/js/jobs.js';
import { numbers } from '../demos/attention/js/live.js';
import { AttentionMaps, difference } from '../demos/attention/js/maps.js';
import { SENTENCES } from '../demos/attention/js/sentences.js';
import { MODELS } from '../demos/attention/js/specs.js';
import { GPT2, SWITCHES } from '../demos/transformer/js/inspect-graph.js';
import { EXAMPLE, scalingExperiment, softmax, workOut } from '../demos/attention/js/worked.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cache = path.join(root, 'node_modules/.cache/llm-course');
const data = path.join(root, 'demos/attention/data');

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
const sum = (list) => list.reduce((a, b) => a + b, 0);

console.log('\nWorking attention out by hand');
await test('softmax: shares add up to 1, order is kept, huge scores do not overflow, −∞ becomes 0', () => {
    const shares = softmax([1000, 1001, 999, -Infinity]);
    close(sum(shares), 1, 1e-12, 'sum');
    close(shares[1], Math.exp(1) / (1 + Math.exp(1) + Math.exp(-1)), 1e-12, 'middle share');
    assert.equal(shares[3], 0);
    assert.deepEqual(softmax([2, 2, 2, 2]), [0.25, 0.25, 0.25, 0.25]);
});
await test('“bring” gives e³ / (e³ + e + 2) = 81% to “robots”', () => {
    const step = workOut(EXAMPLE, 3);
    assert.deepEqual(step.products, [0, 6, 2, 0]);
    assert.deepEqual(step.scores, [0, 3, 1, 0]);
    const total = Math.exp(3) + Math.exp(1) + 2;
    close(step.total, total, 1e-12, 'sum of powers');
    close(step.weights[1], Math.exp(3) / total, 1e-12, 'weight');
    close(step.output[0], 2 / total, 1e-12, 'first number of the result');
    close(step.output[1], (4 * Math.exp(3) + 1) / total, 1e-12, 'second number of the result');
});
await test('the mask hides later words, and without it “robots” looks at “bring”', () => {
    const masked = workOut(EXAMPLE, 1), open = workOut(EXAMPLE, 1, { mask: false });
    assert.deepEqual(masked.weights.slice(2), [0, 0]);
    close(sum(masked.weights), 1, 1e-12, 'sum');
    assert.equal(open.weights.indexOf(Math.max(...open.weights)), 3);
});
await test('not dividing by √H makes attention sharper', () => {
    assert.ok(workOut(EXAMPLE, 3, { scale: false }).weights[1] > workOut(EXAMPLE, 3).weights[1] + 0.1);
});
await test('a value of zeros keeps its attention but adds nothing', () => {
    const V = EXAMPLE.V.map((row, i) => (i === 1 ? [0, 0, 0, 0] : row));
    const step = workOut({ ...EXAMPLE, V }, 3);
    assert.deepEqual(step.weights, workOut(EXAMPLE, 3).weights);
    close(step.output[1], step.weights[3], 1e-12, 'only “bring” is left in column 2');
});
await test('random scores grow like √H, and dividing removes the effect', () => {
    const small = scalingExperiment(4), large = scalingExperiment(1024);
    close(small.size, 2, 0.25, 'typical score at H = 4');
    close(large.size, 32, 2, 'typical score at H = 1024');
    assert.ok(large.plain > 0.95 && small.plain < 0.6);
    close(large.scaled, small.scaled, 0.05, 'biggest share after dividing');
    assert.deepEqual(scalingExperiment(16, { seed: 5 }), scalingExperiment(16, { seed: 5 }));
});

console.log('\nStored maps');
const stored = {};
for (const spec of Object.values(MODELS)) {
    const info = JSON.parse(fs.readFileSync(path.join(data, `${spec.key}.json`), 'utf8'));
    stored[spec.key] = { info, survey: unpack(spec, info, new Uint8Array(fs.readFileSync(path.join(data, `${spec.key}.u8`)))) };
    await test(`${spec.name}: ${SENTENCES.length} sentences, every row adds up to 100%`, () => {
        for (const { maps } of stored[spec.key].survey) {
            for (let start = 0; start < maps.data.length; start += maps.size) {
                close(sum(Array.from(maps.data.subarray(start, start + maps.size))) / 255, 1, 0.035, 'row sum after rounding');
            }
        }
    });
}
await test('GPT-2 never looks ahead; BERT does in every layer', () => {
    const gpt2 = stored.gpt2.survey[1].maps, bert = stored.bert.survey[1].maps;
    for (let layer = 0; layer < 12; layer++) {
        assert.equal(gpt2.directions(layer).ahead, 0);
        assert.ok(bert.directions(layer).ahead > 0.05);
        close(sum(Object.values(bert.directions(layer))), 1, 1e-9, 'directions');
    }
});

console.log('\nHeads with jobs');
await test('hand-made labels point at the right tokens in both kinds of tokenizer', () => {
    for (const { survey } of Object.values(stored)) {
        for (const { maps, sentence } of survey) {
            for (const label of [...sentence.objects || [], ...sentence.possessives || [], ...sentence.pronouns || []].flat()) {
                const found = locate(maps, sentence.text, label).map((i) => maps.tokens[i].replace(/^##/, '').trim()).join('');
                assert.equal(found.toLowerCase(), label.split('#')[0].toLowerCase());
            }
        }
    }
    const { maps, sentence } = stored.bert.survey[2];
    assert.ok(locate(maps, sentence.text, 'chased#2')[0] > locate(maps, sentence.text, 'chased')[0]);
});
await test('scores: a made-to-order previous-token head scores 100%, an even one scores the baseline', () => {
    const tokens = ['a', 'b', 'c', 'd'], spec = { layers: 1, heads: 2, causal: true };
    const rows = [[1, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];
    const even = rows.map((_, i) => rows.map((_, j) => (j <= i ? 1 / (i + 1) : 0)));
    const survey = [{ maps: new AttentionMaps(spec, tokens, [...rows.flat(), ...even.flat()]), sentence: { text: 'a b c d' } }];
    const results = scoreHeads(JOBS.find((j) => j.key === 'previous'), survey);
    assert.equal(results[0].head, 0);
    assert.equal(results[0].score, 1);
    close(results[1].score, results.even, 1e-12, 'even head');
});
const best = (survey, key) => scoreHeads(JOBS.find((j) => j.key === key), survey)[0];
const name = (r) => `${r.layer + 1}-${r.head + 1}`;
await test('what the page tells students about particular heads is true of the stored maps', () => {
    const previous = best(stored.gpt2.survey, 'previous');
    assert.equal(name(previous), '5-12');
    assert.ok(Math.min(...previous.bySentence) > 0.99);
    assert.ok(best(stored.minilm.survey, 'previous').score > 0.99);
    assert.ok(best(stored.bert.survey, 'previous').score < 0.75);
    const they = stored.bert.survey[1].maps, at = they.tokens.indexOf('they');
    assert.ok(they.row(8, 10, at)[they.tokens.indexOf('pancakes')] > 0.5);
    const objects = scoreHeads(JOBS.find((j) => j.key === 'object'), stored.bert.survey);
    assert.ok(objects.findIndex((r) => name(r) === '8-10') < 5);
    assert.ok(best(stored.bert.survey, 'separator').score > 0.8);
    assert.ok(best(stored.minilm.survey, 'separator').score < 0.25);
});
await test('hiding “read” changes the guess far more than hiding the period, which gets more attention', () => {
    const gap = JSON.parse(fs.readFileSync(path.join(data, 'gaps.json'), 'utf8'))[1];
    const attention = (token) => sum(gap.attention.map((row) => row[gap.tokens.indexOf(token)])) / 12;
    const moved = (token) => gap.hidden[gap.tokens.indexOf(token)].moved;
    assert.ok(attention('.') > 2 * attention('read'));
    assert.ok(moved('read') > 10 * moved('.'));
});
await test('“capital,” “Japan” and “is” get more attention than “the” and “of,” and matter more', () => {
    const gap = JSON.parse(fs.readFileSync(path.join(data, 'gaps.json'), 'utf8'))[2];
    const at = (words) => words.map((w) => gap.tokens.indexOf(w));
    const attention = (i) => sum(gap.attention.map((row) => row[i])) / 12, moved = (i) => gap.hidden[i].moved;
    for (const measure of [attention, moved]) {
        assert.ok(Math.min(...at(['capital', 'japan', 'is']).map(measure)) > 2 * Math.max(...at(['the', 'of']).map(measure)));
    }
});

console.log('\nThe files that the page downloads');
await test('16-bit numbers are read correctly from raw bits', () => {
    assert.deepEqual([...numbers(Uint16Array.of(0x3C00, 0x3800, 0xC000, 0x0000, 0x0001))], [1, 0.5, -2, 0, 2 ** -24]);
});
await test('only added bytes differ from the published file', async () => {
    const source = new Blob([Uint8Array.of(1, 2, 3)]).stream().pipeThrough(appendStream(Uint8Array.of(9, 9)));
    assert.deepEqual([...new Uint8Array(await new Response(source).arrayBuffer())], [1, 2, 3, 9, 9]);
});
const FILES = {
    minilm: ['Xenova/all-MiniLM-L6-v2/onnx/model_quantized.onnx', 'model_quantized.onnx'],
    bert: ['Xenova/bert-base-uncased/onnx/model_q4f16.onnx', 'model_q4f16.onnx'],
    gpt2: [`${GPT2.model}/onnx/${GPT2.file}_quantized.onnx`, `${GPT2.file}_quantized.onnx`] // shared with test:transformer
};
for (const spec of Object.values(MODELS)) {
    const [local, file] = FILES[spec.key];
    const target = path.join(cache, local);
    await test(`${spec.name}: the download reports its weights, close to the stored ones, and the top heads keep their jobs`, async () => {
        if (!fs.existsSync(target)) {
            console.log(`  Downloading ${spec.name} (${spec.megabytes} MB, first run only)…`);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            const response = await fetch(`https://huggingface.co/${spec.id}/resolve/main/onnx/${file}`);
            if (!response.ok) throw new Error(`Download failed: ${response.status}`);
            await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(`${target}.${process.pid}.part`));
            fs.renameSync(`${target}.${process.pid}.part`, target);
        }
        const names = attentionNames(spec);
        const session = await ort.InferenceSession.create(spec.key === 'gpt2'
            ? target // reports its attention weights as it is
            : Buffer.concat([fs.readFileSync(target), outputBytes(names, spec.type)]));
        const tokenizer = await AutoTokenizer.from_pretrained(spec.id);
        const { info, survey } = stored[spec.key];
        const live = [];
        for (const { maps, sentence } of survey) {
            const ids = Array.from(tokenizer.encode(sentence.text));
            assert.deepEqual(ids.map((id) => tokenizer.decode([id])), maps.tokens);
            const tensor = (value) => new ort.Tensor('int64', new BigInt64Array(ids.length).fill(value), [1, ids.length]);
            const feeds = { input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]) };
            if (session.inputNames.includes('attention_mask')) feeds.attention_mask = tensor(1n);
            if (session.inputNames.includes('token_type_ids')) feeds.token_type_ids = tensor(0n);
            for (const switchName of SWITCHES) if (session.inputNames.includes(switchName)) feeds[switchName] = new ort.Tensor('float32', [1], [1]);
            const output = await session.run(feeds);
            live.push({ sentence, maps: new AttentionMaps(spec, maps.tokens, Float32Array.from(names.flatMap((n) => Array.from(numbers(output[n].data))))) });
        }
        await session.release();
        for (let layer = 0; layer < spec.layers; layer++) {
            for (let head = 0; head < spec.heads; head++) {
                const off = sum(survey.map(({ maps }, i) => difference(maps, live[i].maps, layer, head))) / survey.length;
                close(off, info.off[layer][head], spec.key === 'gpt2' ? 0.005 : 0.03, `share moved in layer ${layer + 1}, head ${head + 1}`);
            }
        }
        for (const job of JOBS.filter((j) => !(spec.causal && j.ahead))) {
            const exact = scoreHeads(job, survey);
            if (exact[0].score < 0.5) continue; // no clear specialist to keep
            const rounded = scoreHeads(job, live);
            const rank = rounded.findIndex((r) => name(r) === name(exact[0]));
            // Several heads may tie for a job, so the best one only has to stay among the best.
            close(rounded[rank].score, exact[0].score, spec.key === 'gpt2' ? 0.01 : 0.12, `${job.name}, head ${name(exact[0])}`);
            assert.ok(rank < 5, `${job.name}: head ${name(exact[0])} dropped to number ${rank + 1}`);
        }
    });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
