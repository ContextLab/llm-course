#!/usr/bin/env node
/**
 * Tests for the GPT playground (demos/gpt-playground).
 * Run with: npm run test:gpt
 *
 * Uses the demo's own modules, the real scores saved with the page, and the real SmolLM2 file the page
 * downloads (146 MB, fetched once and kept in node_modules/.cache). That file needs @huggingface/transformers 4.3 or later.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE } from '../demos/gpt-playground/js/models.js';
import { Network } from '../demos/gpt-playground/js/network.js';
import { NEUTRAL, applySettings, effectiveChoices, highest, loss, penalize, perplexity, pick, random, rank, repeated, softmax } from '../demos/gpt-playground/js/sampling.js';
import { EXAMPLES, TASKS, answer, prompt } from '../demos/gpt-playground/js/tasks.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const data = path.join(root, 'demos/gpt-playground/data');

let passed = 0, failed = 0;
async function test(name, body) {
    try {
        await body();
        passed++;
        console.log(`✓ ${name}`);
    } catch (error) {
        failed++;
        console.log(`✗ ${name}\n  ${error.stack}`);
    }
}
const close = (actual, expected, tolerance = 1e-9, note = '') => assert.ok(Math.abs(actual - expected) <= tolerance, `${note} ${actual} should be ${expected} ± ${tolerance}`);
const allClose = (actual, expected, tolerance) => {
    assert.equal(actual.length, expected.length);
    expected.forEach((e, i) => close(actual[i], e, tolerance, `[${i}]`));
};
const sum = (values) => values.reduce((a, b) => a + b, 0);

console.log('\nWorked out by hand');

await test('softmax: logits ln 1, ln 2, ln 5 give 1/8, 2/8, 5/8', () => allClose(softmax([0, Math.log(2), Math.log(5)]), [1 / 8, 2 / 8, 5 / 8]));
await test('softmax: equal, negative, single and very large logits', () => {
    allClose(softmax([3, 3, 3, 3]), [0.25, 0.25, 0.25, 0.25]);
    allClose(softmax([-1000, -1000 + Math.log(3)]), [0.25, 0.75]);
    allClose(softmax([1e4, 0]), [1, 0]);
    allClose(softmax([-7]), [1]);
});
await test('temperature 0.5 squares the odds, 2 takes their square root', () => {
    const logits = [Math.log(1), Math.log(4), Math.log(16)];
    allClose(softmax(logits, 0.5), [1 / 273, 16 / 273, 256 / 273]);
    allClose(softmax(logits, 2), [1 / 7, 2 / 7, 4 / 7]);
});
await test('temperature 0 puts everything on the top token, whatever the other settings', () => {
    allClose(softmax([1, 5, 5, 2], 0), [0, 1, 0, 0]);
    const { after, kept, order } = applySettings([1, 5, 4, 2], { temperature: 0, topK: 3, topP: 0.5, penalty: 1 });
    allClose(after, [0, 1, 0, 0]);
    assert.equal(kept, 1);
    assert.equal(order[0], 1);
});
await test('repetition penalty divides positive scores, multiplies negative ones, once per token', () => {
    const logits = [4, -2, 3, 0];
    allClose(penalize(logits, [0, 0, 1], 2), [2, -4, 3, 0]);
    assert.deepEqual(logits, [4, -2, 3, 0]); // the original is left alone
    assert.equal(penalize(logits, [0, 1], 1), logits);
    allClose(penalize(logits, [], 2), logits);
});
const tenths = [0.1, 0.4, 0.2, 0.3].map(Math.log);
await test('top-k keeps the k most likely and rescales them', () => {
    allClose(applySettings(tenths, { ...NEUTRAL, topK: 2 }).after, [0, 4 / 7, 0, 3 / 7]);
    allClose(applySettings(tenths, { ...NEUTRAL, topK: 1 }).after, [0, 1, 0, 0]);
    allClose(applySettings(tenths, { ...NEUTRAL, topK: 100 }).after, [0.1, 0.4, 0.2, 0.3]);
});
await test('top-p keeps the smallest group that reaches p', () => {
    allClose(applySettings(tenths, { ...NEUTRAL, topP: 0.35 }).after, [0, 1, 0, 0]);
    allClose(applySettings(tenths, { ...NEUTRAL, topP: 0.65 }).after, [0, 4 / 7, 0, 3 / 7]);
    allClose(applySettings(tenths, { ...NEUTRAL, topP: 0.75 }).after, [0, 4 / 9, 2 / 9, 3 / 9]);
    allClose(applySettings(tenths, { ...NEUTRAL, topP: 1 }).after, [0.1, 0.4, 0.2, 0.3]);
});
await test('top-p works on what top-k left: p 0.5 of {4/7, 3/7} keeps one token', () => {
    const result = applySettings(tenths, { ...NEUTRAL, topK: 2, topP: 0.5 });
    allClose(result.after, [0, 1, 0, 0]);
    assert.deepEqual([result.afterTopK, result.kept], [2, 1]);
});
await test('rank sorts by probability and gives ties to the lower ID', () => assert.deepEqual([...rank([0.1, 0.3, 0.1, 0.5, 0])], [3, 1, 0, 2, 4]));
await test('highest agrees with rank, ties included', () => {
    assert.deepEqual(highest([0.1, 0.3, 0.1, 0.5, 0], 3), [3, 1, 0]);
    assert.deepEqual(highest([2, 2], 3), [0, 1]);
    const values = Array.from({ length: 5000 }, (_, i) => Math.fround(Math.floor(random(3, i) * 500) / 500));
    assert.deepEqual(highest(values, 20), [...rank(values).subarray(0, 20)]);
});
await test('pick takes the token whose stretch holds the random number', () => {
    const result = applySettings(tenths, { ...NEUTRAL, topK: 2 }); // token 1 covers 0 to 4/7, token 3 the rest
    assert.equal(pick(result, 0).id, 1);
    assert.equal(pick(result, 0.571).id, 1);
    assert.equal(pick(result, 0.572).id, 3);
    const last = pick(result, 0.9999999999999999);
    assert.equal(last.id, 3);
    close(last.from, 4 / 7);
    close(last.to, 1);
});
await test('effective choices: n equally likely tokens count as n, a certain one as 1', () => {
    close(effectiveChoices(Array(7).fill(1 / 7)), 7);
    close(effectiveChoices([1, 0, 0]), 1);
    close(effectiveChoices([0.5, 0.25, 0.25]), 2 ** 1.5);
});
await test('loss and perplexity match lecture 16', () => {
    close(loss(1), 0);
    close(loss(0.5), 0.69, 0.005);
    close(loss(0.01), 4.6, 0.01);
    close(perplexity([0.5, 0.125, 0.25].map(loss)), 4);
});
await test('repeated marks runs of four tokens that came before, and nothing else', () => {
    assert.deepEqual(repeated([1, 2, 3, 4, 9, 1, 2, 3, 4]), [false, false, false, false, false, true, true, true, true]);
    assert.ok(!repeated([1, 2, 3, 9, 1, 2, 3]).some(Boolean));
    assert.deepEqual(repeated([]), []);
});
await test('random depends only on seed and draw, and is spread evenly', () => {
    assert.equal(random(5, 17), random(5, 17));
    for (const values of [Array.from({ length: 20000 }, (_, i) => random(1, i)), Array.from({ length: 20000 }, (_, i) => random(i, 0))]) {
        assert.ok(values.every((v) => v >= 0 && v < 1));
        assert.ok(new Set(values).size > 19900);
        const counts = Array(20).fill(0);
        for (const v of values) counts[Math.floor(v * 20)]++;
        assert.ok(sum(counts.map((c) => (c - 1000) ** 2 / 1000)) < 45, `uneven: ${counts}`); // chi-square, 19 df, p ≈ 0.0007
    }
});

console.log('\nOn the real scores saved with the page');

const saved = JSON.parse(fs.readFileSync(path.join(data, 'saved.json'), 'utf8'));
const vocabulary = JSON.parse(fs.readFileSync(path.join(data, 'vocabulary.json'), 'utf8'));
const bytes = fs.readFileSync(path.join(data, 'saved-scores.u16'));
const scores = new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const logitsOf = (i) => Float32Array.from(scores.subarray(i * saved.size, (i + 1) * saved.size), (n) => saved.texts[i].low + n * saved.texts[i].step);

/** The same calculation, written the slow and obvious way. */
function reference(logits, { temperature, topK, topP, penalty }, seen) {
    let tokens = Array.from(logits, (score, id) => ({ id, score }));
    for (const t of tokens) {
        if (seen.includes(t.id)) t.score = Math.fround(t.score > 0 ? t.score / penalty : t.score * penalty);
        t.weight = Math.exp(t.score / temperature);
    }
    const normalize = () => { const total = sum(tokens.map((t) => t.weight)); for (const t of tokens) t.weight /= total; };
    tokens.sort((a, b) => b.weight - a.weight || a.id - b.id);
    if (topK) tokens = tokens.slice(0, topK);
    normalize();
    if (topP < 1) {
        let total = 0;
        tokens = tokens.filter((t) => { const keep = total < topP; total += t.weight; return keep; });
        normalize();
    }
    const result = new Float64Array(logits.length);
    for (const t of tokens) result[t.id] = t.weight;
    return result;
}

await test('the files fit together', () => {
    assert.equal(vocabulary.length, saved.size);
    assert.equal(scores.length, saved.size * saved.texts.length);
    assert.equal(saved.model, BASE.id);
});
// The two most likely tokens and their probabilities according to the full model: the original weights in 64-bit
// arithmetic, as computed by demos/gpt-playground/scripts/check_models.py.
const FULL_MODEL = {
    'the robots will bring': { ' us': 0.1477, ' you': 0.1052 },
    'Monday, Tuesday, Wednesday,': { ' Thursday': 0.8153, ' Friday': 0.0799, ' and': 0.0399 },
    'Once upon a time, a small dragon': { ' named': 0.9005, ' lived': 0.0347 },
    'I like my coffee with cream and': { ' sugar': 0.5238, ' I': 0.0594 },
    'My favorite thing about winter is': { ' the': 0.2854, ' that': 0.1790 },
    'I love snow. I love snow. I love': { ' snow': 0.3723, ' the': 0.1652 }
};
await test('the saved probabilities are within 2.5 percentage points of the full model (the usual 4-bit file is 38 off)', () => {
    for (const [i, { text }] of saved.texts.entries()) {
        const { after, order } = applySettings(logitsOf(i), NEUTRAL);
        const expected = Object.entries(FULL_MODEL[text]);
        assert.equal(vocabulary[order[0]], expected[0][0], text);
        for (const [word, p] of expected) close(after[vocabulary.indexOf(word)], p, 0.025, `${text}${word}:`);
    }
});
await test('every combination of settings equals a direct calculation over all 49,152 tokens', () => {
    let combinations = 0;
    for (let i = 0; i < saved.texts.length; i += 2) {
        const logits = logitsOf(i), seen = saved.texts[i].ids.slice(1);
        for (const temperature of [0.3, 1, 1.8]) for (const topK of [0, 5]) for (const topP of [0.5, 0.9, 1]) for (const penalty of [1, 1.3]) {
            const settings = { temperature, topK, topP, penalty };
            const { after, kept } = applySettings(logits, settings, seen);
            const expected = reference(logits, settings, seen);
            for (let id = 0; id < expected.length; id++) if (Math.abs(after[id] - expected[id]) > 1e-9) assert.fail(`${JSON.stringify(settings)} token ${id}: ${after[id]} should be ${expected[id]}`);
            assert.equal(kept, expected.filter((p) => p > 0).length);
            combinations++;
        }
    }
    console.log(`  ${combinations} combinations`);
});
await test('10,000 picks land in proportion to the probabilities', () => {
    const result = applySettings(logitsOf(0), { ...NEUTRAL, topK: 10 }, []);
    const counts = new Map();
    for (let i = 0; i < 10000; i++) { const { id } = pick(result, random(7, i)); counts.set(id, (counts.get(id) ?? 0) + 1); }
    const chi = sum(Array.from(result.order.subarray(0, 10), (id) => ((counts.get(id) ?? 0) - 10000 * result.after[id]) ** 2 / (10000 * result.after[id])));
    assert.equal(sum([...counts.values()]), 10000);
    assert.ok(chi < 27.9, `chi-square ${chi}`); // 9 df, p ≈ 0.001
});
await test('higher temperature means more uncertainty', () => {
    const choices = [0.2, 0.7, 1, 1.5, 2].map((temperature) => effectiveChoices(applySettings(logitsOf(0), { ...NEUTRAL, temperature }).after));
    choices.reduce((a, b) => { assert.ok(b > a); return b; });
});

console.log('\nOn the real SmolLM2');

const lib = await import('@huggingface/transformers');
lib.env.cacheDir = path.join(root, 'node_modules/.cache/llm-course');
const tokenizer = await lib.AutoTokenizer.from_pretrained(BASE.id);
const network = new Network({ lib, model: await lib.AutoModelForCausalLM.from_pretrained(BASE.id, { dtype: BASE.dtype, device: 'cpu' }) });
const model = {
    encode: (text) => [BASE.start, ...Array.from(tokenizer.encode(text), Number)],
    decode: (ids) => tokenizer.decode(ids, { clean_up_tokenization_spaces: false }),
    next: (rows) => network.next(rows),
    isEnd: (id) => id === BASE.start
};
const top = (logits) => applySettings(logits, NEUTRAL).order[0];

await test('the saved numbers are what the model says', async () => {
    for (const [i, { text, ids, step }] of saved.texts.entries()) {
        assert.deepEqual(model.encode(text), ids);
        const [logits] = await model.next([ids]);
        const mine = applySettings(logits, NEUTRAL).after, theirs = applySettings(logitsOf(i), NEUTRAL).after;
        for (let id = 0; id < mine.length; id++) if (Math.abs(mine[id] - theirs[id]) > 0.002) assert.fail(`${text}: ${vocabulary[id]} ${mine[id]} saved as ${theirs[id]} (step ${step})`);
    }
});
await test('the model answers its self-check', async () => assert.equal(await network.works(), true));
await test('continuing from memory gives the same scores as reading the whole text again', async () => {
    const ids = model.encode('My favorite thing about winter is the snow');
    network.forget();
    await model.next([ids.slice(0, 5)]);
    const [continued] = await model.next([ids]);
    network.forget();
    const [fresh] = await model.next([ids]);
    allClose(softmax(continued), softmax(fresh), 1e-4);
});
await test('changing an earlier token is noticed: the memory of the old text is not used', async () => {
    const a = model.encode('The cat sat on the'), b = model.encode('The dog ran to the');
    await model.next([a]);
    const [after] = await model.next([[...b, ...model.encode(' big').slice(1)]]);
    network.forget();
    const [fresh] = await model.next([[...b, ...model.encode(' big').slice(1)]]);
    allClose(softmax(after), softmax(fresh), 1e-6);
});
await test('four rows at once give the same scores as one', async () => {
    const rows = ['the robots will bring', 'the teacher will bring', 'the robots will eat', 'my parents will bring'].map(model.encode);
    assert.equal(new Set(rows.map((r) => r.length)).size, 1);
    const together = await model.next(rows);
    for (const [i, row] of rows.entries()) allClose(softmax((await model.next([row]))[0]), softmax(together[i]), 1e-4);
});
await test('judge gives each token the probability that next() gave it', async () => {
    const ids = model.encode('She lives in the United States');
    const judged = await network.judge(ids, 2);
    assert.deepEqual(judged.map((j) => j.id), ids.slice(2));
    for (const [i, j] of judged.entries()) {
        const probabilities = softmax((await model.next([ids.slice(0, i + 2)]))[0]);
        close(j.probability, probabilities[j.id], 1e-4);
        close(j.expected[0].probability, Math.max(...probabilities), 1e-4);
    }
});
await test('shuffled words are more surprising than the sentence they came from', async () => {
    const measure = async (text) => perplexity((await network.judge(model.encode(text), 2)).map((j) => loss(j.probability)));
    const plain = await measure('The dog chased the ball across the yard and brought it back to the boy.');
    const shuffled = await measure('Boy the ball yard it across brought the back the dog and the to chased.');
    console.log(`  perplexity ${plain.toFixed(1)} and ${shuffled.toFixed(0)}`);
    assert.ok(shuffled > 5 * plain);
});
await test('few-shot: six examples beat none, and the test words are not among the examples', async () => {
    for (const { name, pairs } of TASKS) {
        assert.equal(pairs.length, EXAMPLES + 10, name);
        assert.equal(new Set(pairs.map((p) => p[0])).size, pairs.length, name);
    }
    const { pairs } = TASKS.find((t) => t.name === 'Opposites');
    const right = async (n) => {
        let count = 0;
        for (const [question, expected] of pairs.slice(EXAMPLES)) if (await answer(model, prompt(pairs.slice(0, n), question), top) === expected) count++;
        return count;
    };
    const none = await right(0), six = await right(6);
    console.log(`  right with 0 examples: ${none}, with 6: ${six}`);
    assert.ok(six >= none + 5);
});

console.log(`\n${passed} passed, ${failed} failed`);
await network.model.dispose();
process.exitCode = failed ? 1 : 0; // process.exit() here makes onnxruntime-node crash on the way out
