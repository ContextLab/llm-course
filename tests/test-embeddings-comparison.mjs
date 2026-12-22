#!/usr/bin/env node
/**
 * Tests for "Four kinds of embeddings, side by side" (demos/embeddings-comparison).
 * Run with: npm run test:embeddings-comparison
 *
 * Uses the demo's own modules and the real model files that the page downloads: 4-bit BERT (96 MB) and
 * 8-bit MiniLM (23 MB), fetched once and kept in node_modules/.cache. The expected numbers come from
 * embeddings-comparison-reference.py, which shares no code with the page.
 */
import assert from 'node:assert/strict';
import { appendFile, copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as lib from '@huggingface/transformers';
import { EmbeddingModel } from '../demos/analogies/js/embeddings.js';
import { SENSES, TRIPLES } from '../demos/embeddings-comparison/js/examples.js';
import { Bert, EXTRA_BYTES, FILE, hasUnknown, inspectStream } from '../demos/embeddings-comparison/js/inspect-bert.js';
import { averageGlove, averageRows, BERT, cosine, METHODS, MINILM, TfIdf, toBytes } from '../demos/embeddings-comparison/js/methods.js';
import { redraw, verdict } from '../demos/embeddings-comparison/js/people.js';
import { pearson, quantile, ranks, shareBelow, spearman } from '../demos/embeddings-comparison/js/stats.js';
import { Store, WordStore } from '../demos/embeddings-comparison/js/store.js';
import { shared, words } from '../demos/embeddings-comparison/js/text.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const data = path.join(root, 'demos/embeddings-comparison/data'), gloveData = path.join(root, 'demos/analogies/data');
const cache = path.join(root, 'node_modules/.cache/llm-course');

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
const json = async (...file) => JSON.parse(await readFile(path.join(...file), 'utf8'));
const bytes = async (...file) => new Int8Array(await readFile(path.join(...file)));

/* ---- text and arithmetic ---- */

await test('words: case, contractions, possessives, hyphens, numbers and other scripts', () => {
    assert.deepEqual(words("The dog's owner ISN'T here, he can’t come."), ['the', 'dog', 'owner', 'is', 'not', 'here', 'he', 'can', 'not', 'come']);
    assert.deepEqual(words("I won't. We're late; I'm sorry."), ['i', 'will', 'not', 'we', 'are', 'late', 'i', 'am', 'sorry']);
    assert.deepEqual(words('A well-known order: 48213, 3.50'), ['a', 'well-known', 'order', '48213', '3.50']);
    assert.deepEqual(words('Café Привет 😀 <b>'), ['café', 'привет', 'b']);
    assert.deepEqual(words('  ... '), []);
    assert.deepEqual(shared('The dog bit the man.', 'A man bit it'), ['bit', 'man']);
});

await test('cosine similarity, averages and rounding', () => {
    assert.equal(cosine([1, 0], [0, 2]), 0);
    close(cosine([1, 2], [2, 4]), 1, 1e-12, 'parallel');
    close(cosine([1, 1], [1, 0]), Math.SQRT1_2, 1e-12, '45 degrees');
    assert.equal(cosine([0, 0], [1, 0]), 0);
    assert.deepEqual([...averageRows([1, 2, 3, 4, 5, 6], 2, [0, 2])], [3, 4]);
    assert.deepEqual([...toBytes([0.5, -1, 0.25])], [64, -127, 32]);
});

await test('ranks, correlations and percentiles, with ties', () => {
    assert.deepEqual(ranks([10, 30, 20, 30]), [1, 3.5, 2, 3.5]);
    close(spearman([1, 2, 3, 4], [1, 8, 27, 64]), 1, 1e-12, 'same order');
    close(spearman([1, 2, 3], [3, 2, 1]), -1, 1e-12, 'reverse order');
    assert.equal(pearson([1, 1, 1], [1, 2, 3]), null);
    assert.equal(quantile([0, 10, 20], 0.25), 5);
    assert.equal(shareBelow([1, 2, 2, 3], 2), 0.25);
});

await test('TF-IDF by hand: a word in every article counts less than a rare one', () => {
    const t = new TfIdf({ documents: 9, words: { the: 9, dog: 1 } });
    close(t.idf('the'), 1, 1e-12, 'the');
    close(t.idf('dog'), Math.log(5) + 1, 1e-12, 'dog');
    close(t.idf('zebra'), Math.log(10) + 1, 1e-12, 'unseen');
    assert.equal(t.vector('The the dog').get('the'), 2);
    assert.equal(t.similarity('dog', 'the'), 0);
    assert.equal(t.similarity('', 'the'), 0);
});

/* ---- stored data ---- */

const index = await json(data, 'sentences.json');
const store = new Store({ counts: await json(data, 'word-counts.json'), index, bytes: await bytes(data, 'sentences.i8') });
const uses = new WordStore(await bytes(data, 'words.i8'));
const human = store.pairs.map((p) => p[2]);

await test('every example has stored vectors, and the ratings are complete', () => {
    for (const t of TRIPLES) for (const text of [t.start, t.same, t.other]) for (const m of METHODS) if (m.length) assert.equal(store.vector(m.id, text)?.length, m.length, text);
    assert.equal(store.pairs.length, 500);
    assert.ok(human.every((r) => r >= 1 && r <= 5));
    assert.equal(store.vector('bert', 'never seen'), null);
    assert.equal(store.ratings.license, 'CC BY-NC-SA 3.0');
});

await test('agreement with people matches an independent calculation', () => {
    for (const [id, expected] of Object.entries({ tfidf: 0.5619, glove: 0.5544, bert: 0.5941, minilm: 0.7918 })) close(spearman(store.scores(id), human), expected, 0.0002, id);
});

await test('which differences could be chance: ranges match an independent calculation', () => {
    // Expected ends: 1,000 redraws in embeddings-comparison-reference.py, which uses other random numbers.
    const scores = METHODS.map((m) => store.scores(m.id)), { ranges, difference } = redraw(scores.map(ranks), ranks(human));
    const near = (range, low, high, what) => { close(range[0], low, 0.015, `${what}, low`); close(range[1], high, 0.015, `${what}, high`); };
    near(ranges[0], 0.504, 0.618, 'tfidf');
    near(ranges[3], 0.752, 0.825, 'minilm');
    near(difference(2, 0), -0.022, 0.083, 'bert - tfidf');
    near(difference(3, 2), 0.155, 0.244, 'minilm - bert');
    const says = verdict(METHODS.map((m) => m.short), scores.map((s) => spearman(s, human)), difference);
    assert.equal(says, 'MiniLM is ahead of the others by more than chance. The differences among BERT average, TF-IDF and GloVe average are small enough to be chance, so these pairs cannot put them in order.');
});

await test('the verdict changes with the differences', () => {
    const gap = (table) => (a, b) => [table[`${a}${b}`] ?? 1, 2];
    assert.equal(verdict(['X', 'Y', 'Z'], [0.9, 0.5, 0.1], gap({})), 'X is ahead of the others by more than chance.');
    assert.match(verdict(['X', 'Y', 'Z'], [0.9, 0.85, 0.1], gap({ '01': -1 })), /^X has the highest number, but its lead over Y could be chance\.$/);
    assert.match(verdict(['W', 'X', 'Y', 'Z'], [0.9, 0.5, 0.49, 0.1], gap({ 12: -1 })), /Too close to call: X against Y\.$/);
});

await test('the license note for the ratings names the source, the change and the license', async () => {
    const note = await readFile(path.join(data, 'LICENSES.txt'), 'utf8');
    for (const part of ['Marelli', 'CC BY-NC-SA 3.0', store.ratings.licenseLink, 'random sample of 500', 'MIT license of this repository does not cover']) assert.ok(note.includes(part), part);
});

await test('the examples show what their explanations claim', () => {
    const right = (id, m) => { const t = TRIPLES.find((x) => x.id === id); return store.similarity(m, t.start, t.same) > store.similarity(m, t.start, t.other) + 0.0005; };
    const expected = { 'no-overlap': [0, 1, 1, 1], dessert: [0, 0, 0, 1], bank: [0, 0, 1, 1], order: [0, 0, 0, 0], negation: [0, 0, 0, 0], opposite: [0, 0, 0, 0], number: [1, 0, 0, 0], easy: [1, 1, 1, 1] };
    for (const t of TRIPLES) assert.deepEqual(METHODS.map((m) => Number(right(t.id, m.id))), expected[t.id], t.id);
    const [none, order, easy] = ['no-overlap', 'order', 'easy'].map((id) => TRIPLES.find((t) => t.id === id));
    assert.equal(store.similarity('tfidf', none.start, none.same), 0);
    for (const m of ['tfidf', 'glove']) close(store.similarity(m, order.start, order.other), 1, 1e-6, `${m} ignores order`);
    for (const m of ['bert', 'minilm']) assert.ok(store.similarity(m, order.start, order.other) < 0.995, `${m} reads order`);
    assert.ok(store.similarity('bert', easy.start, easy.other) > 0.6);
});

await test('random pairs score far higher with BERT averages than with MiniLM', () => {
    const [bert, minilm] = [store.chance('bert'), store.chance('minilm')];
    assert.equal(bert.sorted.length, 2000);
    assert.ok(bert.low > 0.5 && minilm.high < 0.4, `${bert.low} ${minilm.high}`);
});

await test('meanings of a word mix at layer 0 and separate in later layers', () => {
    for (const { word } of SENSES) {
        const { same, different } = uses.curves(word);
        assert.ok(Math.abs(same[0] - different[0]) < 0.03, `${word} at layer 0`);
        assert.ok(same[9] - different[9] > 0.1, `${word} at layer 9`);
        const list = uses.words.get(word), hits = uses.nearest(word, 6).filter((j, i) => list[i].group === list[j].group).length;
        assert.equal(hits, list.length, `${word} at layer 6`);
    }
});

/* ---- live methods against stored vectors ---- */

const glove = new EmbeddingModel({ words: await json(gloveData, 'glove.words.json'), data: await bytes(gloveData, 'glove.i8') });
await glove.initialize();

await test('GloVe averages match the stored ones and an independent calculation', () => {
    const [a, b] = [TRIPLES[0].start, TRIPLES[0].other].map((t) => averageGlove(glove, t).vector);
    close(cosine(a, b), 0.5787, 0.0002, 'live');
    for (const t of TRIPLES) close(cosine(averageGlove(glove, t.same).vector, store.vector('glove', t.same)), 1, 0.001, t.id);
    close(store.probes.bank[0], 0.4371, 0.0001, 'bank and money');
    assert.equal(averageGlove(glove, '😀').vector, null);
    assert.deepEqual(averageGlove(glove, 'order 48213').missing, ['48213']);
});

await test('the extra bytes go at the end of the stream', async () => {
    const stream = new Response(new Uint8Array([1, 2, 3])).body.pipeThrough(inspectStream());
    assert.deepEqual([...new Uint8Array(await new Response(stream).arrayBuffer())], [1, 2, 3, ...EXTRA_BYTES]);
});

/** The published BERT file from the shared test cache, plus a copy with the page's extra bytes. */
async function prepareBert() {
    const published = path.join(cache, BERT.id), edited = path.join(cache, 'embeddings-comparison', BERT.id);
    await mkdir(path.join(published, 'onnx'), { recursive: true });
    await mkdir(path.join(edited, 'onnx'), { recursive: true });
    const size = async (file) => (await stat(file).catch(() => ({ size: 0 }))).size;
    for (const file of ['config.json', 'tokenizer.json', 'tokenizer_config.json', FILE]) {
        const from = path.join(published, file), to = path.join(edited, file), extra = file === FILE ? EXTRA_BYTES.length : 0;
        if (!await size(from)) {
            const response = await fetch(`https://huggingface.co/${BERT.id}/resolve/main/${file}`);
            if (!response.ok) throw new Error(`${file}: ${response.status}`);
            await writeFile(from, Buffer.from(await response.arrayBuffer()));
        }
        if (await size(to) === await size(from) + extra && !extra) continue;
        await copyFile(from, to);
        if (extra) await appendFile(to, EXTRA_BYTES);
    }
    return path.dirname(path.dirname(edited));
}

let bert;
await test('BERT gives the stored sentence vectors and 13 layers', async () => {
    lib.env.localModelPath = await prepareBert();
    lib.env.cacheDir = path.join(cache, 'embeddings-comparison', 'none');
    const options = { local_files_only: true };
    bert = new Bert({ lib, tokenizer: await lib.AutoTokenizer.from_pretrained(BERT.id, options), model: await lib.AutoModelForMaskedLM.from_pretrained(BERT.id, { ...options, dtype: BERT.dtype }) });
    const { tokens, states } = await bert.read('We sat by the river bank.');
    assert.deepEqual(tokens, ['[CLS]', 'we', 'sat', 'by', 'the', 'river', 'bank', '.', '[SEP]']);
    assert.equal(states.length, 13 * 9 * 768);
    for (const t of TRIPLES.slice(0, 3)) close(cosine(await bert.sentence(t.same), store.vector('bert', t.same)), 1, 0.005, t.id);
});

await test('BERT word vectors match the stored ones at every layer', async () => {
    const use = uses.words.get('bank')[4];
    (await bert.word(use.text, 'bank')).forEach((v, layer) => close(cosine(v, use.layers[layer]), 1, 0.005, `layer ${layer}`));
});

await test('finding a word: capitals, pieces, and words inside other words', async () => {
    assert.equal((await bert.word('The Bank is open.', 'bank')).length, 13);
    assert.equal((await bert.word('She tokenizes text.', 'tokenizes')).length, 13);
    assert.equal(await bert.word('The banks closed.', 'bank'), null);
    assert.equal(await bert.word('The start was good.', 'art'), null);
    assert.equal(await bert.word('Hello.', '😀 x'), null);
    assert.equal(hasUnknown(bert.tokenizer, 'I like it 🎉'), true);
    assert.equal(hasUnknown(bert.tokenizer, 'Café, isn’t it?'), false);
    const long = await bert.read('word '.repeat(700));
    assert.equal(long.tokens.length, 512);
});

await test('MiniLM (8-bit, the CPU version) is close to the stored vectors', async () => {
    lib.env.cacheDir = cache;
    const extract = await lib.pipeline('feature-extraction', MINILM.id, { dtype: 'q8' });
    for (const t of TRIPLES) {
        const { data: vector } = await extract(t.start, { pooling: 'mean', normalize: true });
        assert.ok(cosine(vector, store.vector('minilm', t.start)) > 0.95, t.id);
    }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
