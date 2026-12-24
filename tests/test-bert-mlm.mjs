#!/usr/bin/env node
/**
 * Tests for the "Fill in the blank with BERT" demo (demos/bert-mlm).
 * Run with: npm run test:bert-mlm
 *
 * Uses the demo's own modules and the real 4-bit BERT file the page downloads (96 MB, fetched
 * once and kept in node_modules/.cache). For ModernBERT only the tokenizer (2 MB) is used.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as lib from '@huggingface/transformers';
import {
    blanksIn, checkFit, chooseHidden, compareSides, fillAtOnce, fillNext, fillOneAtATime, guessHidden, pick, pronouns, wordInfluence
} from '../demos/bert-mlm/js/analysis.js';
import { MaskedLM, MAX_TOKENS, MODELS, softmax } from '../demos/bert-mlm/js/masked-lm.js';
import { carryHidden, isPunctuation, joinWords, parseWords } from '../demos/bert-mlm/js/text.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
lib.env.cacheDir = path.join(root, 'node_modules/.cache/llm-course');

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
const texts = (sentence) => parseWords(sentence).map((w) => w.text);
/** A repeatable stand-in for Math.random. */
const seeded = (seed) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

/* ---- words ---- */

await test('words and punctuation are separate, contractions and numbers stay whole', () => {
    assert.deepEqual(texts('She said, "I can\'t wait" (yet).'), ['She', 'said', ',', '"', 'I', "can't", 'wait', '"', '(', 'yet', ').']);
    assert.deepEqual(texts('A co-op costs $3.50!'), ['A', 'co-op', 'costs', '$', '3.50', '!']);
    assert.deepEqual(texts('for i in range(10):'), ['for', 'i', 'in', 'range', '(', '10', '):']);
    assert.deepEqual(texts('   '), []);
});

await test('typed blanks are recognized, underscores inside names are not', () => {
    assert.deepEqual(parseWords('The [mask] ate ___.').map((w) => w.blank), [false, true, false, true, false]);
    assert.equal(parseWords('my_name __init__').some((w) => w.blank), false);
});

await test('joining the words gives the sentence back', () => {
    for (const s of ['The robot flipped pancakes.', 'He said: "No (really)!"', 'pizza 🍕👨‍👩‍👧 party', '[MASK], hello']) assert.equal(joinWords(parseWords(s)), s);
});

await test('editing keeps untouched words hidden and forgets edited ones', () => {
    const before = parseWords('The robot flipped pancakes.');
    const keep = (after) => [...carryHidden(before, parseWords(after), new Set([2]))];
    assert.deepEqual(keep('The robot flipped pancakes onto the plate.'), [2]);
    assert.deepEqual(keep('The big robot flipped pancakes.'), [3]);
    assert.deepEqual(keep('The robot tossed pancakes.'), []);
});

/* ---- models ---- */

console.log('Loading BERT (96 MB download on the first run)…');
async function load(spec, withModel) {
    const tokenizer = await lib.AutoTokenizer.from_pretrained(spec.id);
    const model = withModel ? await lib.AutoModelForMaskedLM.from_pretrained(spec.id, { dtype: spec.dtype }) : null;
    return new MaskedLM({ tokenizer, model, lib }, spec);
}
const bert = await load(MODELS.bert, true);
const modern = await load(MODELS.modern, false);
const hide = (sentence, ...indices) => [parseWords(sentence), new Set(indices)];

const SENTENCES = [
    'The robot flipped pancakes.', "Don't panic (yet), she said!", 'for i in range(10): print(i)', 'The café\'s naïve co-op cost $3.50.',
    'The mailman barked at 200 passengers...', 'El perro duerme en la casa.', 'The [MASK] barked at the mailman.', 'Unbelievable antidisestablishmentarianism'
];
for (const lm of [bert, modern]) {
    await test(`${lm.spec.name}: tokens built word by word equal the tokenizer's own output`, () => {
        for (const s of SENTENCES) assert.deepEqual(lm.encode(parseWords(s)).ids, [...lm.tokenizer(s).input_ids.data].map(Number), s);
    });
}

await test('hiding a word puts one [MASK] per piece and nothing else changes', () => {
    const [words, hidden] = hide('The dog barked at the mailman.', 5);
    const shown = bert.encode(words), masked = bert.encode(words, hidden);
    const [start, end] = masked.spans[5];
    assert.equal(end - start, 2, 'mailman is two pieces');
    masked.ids.forEach((id, i) => assert.equal(id, i >= start && i < end ? bert.mask : shown.ids[i]));
});

await test('softmax adds up to 1 and refuses not-a-number', () => {
    const p = softmax([1000, 1001, 999]);
    close(p[0] + p[1] + p[2], 1, 1e-6, 'sum');
    close(p[1] / p[0], Math.E, 1e-3, 'ratio');
    assert.throws(() => softmax([NaN, NaN]));
});

await test("probabilities match a separate calculation from the raw scores", async () => {
    const [words] = hide('The capital of Japan is [MASK].');
    const [{ pieces: [piece] }] = await guessHidden(bert, words, new Set());
    close(piece.probabilities.reduce((a, b) => a + b, 0), 1, 1e-3, 'sum');
    const inputs = bert.tokenizer('The capital of Japan is [MASK].');
    const { logits } = await bert.model(inputs);
    const at = [...inputs.input_ids.data].map(Number).indexOf(bert.mask);
    const row = Array.from(logits[0][at].data);
    const total = row.reduce((sum, x) => sum + Math.exp(x), 0);
    for (const { id, probability } of piece.top) close(probability, Math.exp(row[id]) / total, 1e-3, bert.label(id));
    assert.equal(piece.top[0].word, 'tokyo');
});

await test('the lecture examples hold: nurse leans to "she", doctor to "he"', async () => {
    const first = async (s) => (await guessHidden(bert, parseWords(s), new Set()))[0].pieces[0].top[0].word;
    assert.equal(await first('The nurse said [MASK] would be right back.'), 'she');
    assert.equal(await first('The doctor said [MASK] would be right back.'), 'he');
});

await test('a word after the blank changes the answer', async () => {
    const first = async (s) => (await guessHidden(bert, parseWords(s), new Set()))[0].pieces[0].top[0].word;
    assert.equal(await first('She opened the [MASK] and began to read.'), 'book');
    assert.equal(await first('She opened the [MASK] and began to pour.'), 'bottle');
});

await test('scoring a word: rank agrees with a full sort; words in pieces have no score', async () => {
    const [words, hidden] = hide('The robot flipped pancakes.', 2);
    const [{ pieces: [piece] }] = await guessHidden(bert, words, hidden);
    const score = bert.score(piece.probabilities, 'Flipped');
    const sorted = [...piece.probabilities].sort((a, b) => b - a);
    close(sorted[score.rank - 1], score.probability, 1e-9, 'rank');
    assert.equal(piece.original.rank, score.rank);
    assert.equal(bert.score(piece.probabilities, 'flips'), null);
    assert.equal(bert.score(piece.probabilities, '🤖'), null);
});

await test('left and right: covered words are hidden, punctuation is not', async () => {
    const [words] = hide('She opened the book and began to read.');
    const sides = await compareSides(bert, words, 3);
    assert.deepEqual(sides.before.covered, [4, 5, 6, 7]);
    assert.deepEqual(sides.after.covered, [0, 1, 2]);
    assert.equal(sides.both.piece.top[0].word, 'book');
    assert.notEqual(sides.before.piece.top[0].word, 'book');
});

await test('covering "read" hurts "book" most, and the work can be stopped', async () => {
    const [words] = hide('She opened the book and began to read.');
    const { effects } = await wordInfluence(bert, words, 3);
    assert.equal(effects.length, 7);
    const worst = effects.reduce((a, b) => (a.probability < b.probability ? a : b));
    assert.equal(words[worst.index].text, 'read');
    assert.equal(await wordInfluence(bert, words, 3, () => {}, () => false), null);
});

await test('separate guesses clash, one at a time they agree: new beach, new york', async () => {
    const { ids } = bert.encode(...hide('We flew to New York for the weekend.', 3, 4));
    const fit = await checkFit(bert, ids);
    assert.deepEqual(fit.rows.map((r) => bert.label(r.id)), ['new', 'beach']);
    assert.ok(fit.rows.every((r) => r.together < r.alone / 100));
    const { ids: filled, steps } = await fillOneAtATime(bert, ids);
    assert.deepEqual(steps.map((s) => bert.label(s.id)), ['new', 'york']);
    assert.equal(blanksIn(bert, filled).length, 0);
});

await test('filling respects the chosen order and leaves visible words alone', async () => {
    const { ids } = bert.encode(...hide('The cat sat on the mat and watched the rain.', 1, 2, 5, 9));
    const blanks = blanksIn(bert, ids);
    const left = await fillOneAtATime(bert, ids, { order: 'left' });
    assert.deepEqual(left.steps.map((s) => s.position), blanks);
    ids.forEach((id, i) => { if (!blanks.includes(i)) assert.equal(left.ids[i], id); });
    const { lists } = await fillAtOnce(bert, ids);
    const { step } = await fillNext(bert, ids);
    close(step.probability, Math.max(...lists.map((p) => pick(bert, p).probability)), 1e-6, 'surest blank first');
    assert.equal(await fillNext(bert, left.ids), null);
});

await test('drawing at random follows the probabilities and never gives a marker', () => {
    const p = new Float32Array(MODELS.bert.vocabulary);
    p[bert.mask] = 0.5; p[2000] = 0.375; p[3000] = 0.125;
    const random = seeded(7);
    const draws = Array.from({ length: 400 }, () => pick(bert, p, true, random).id);
    assert.deepEqual([...new Set(draws)].sort(), [2000, 3000]);
    close(draws.filter((id) => id === 2000).length / 400, 0.75, 0.08, 'share');
    assert.equal(pick(bert, p).id, 2000);
});

await test('choosing words to hide: right amount, no punctuation', () => {
    const words = parseWords('The cat sat on the mat, and watched the rain through the window.');
    for (const [share, expected] of [[0.15, 2], [0.5, 7], [1, 13]]) {
        const hidden = chooseHidden(words, share, seeded(3));
        assert.equal(hidden.size, expected);
        assert.ok([...hidden].every((i) => !isPunctuation(words[i])));
    }
});

await test('pronoun shares use the pronouns that fit the sentence', async () => {
    const nurse = await pronouns(bert, parseWords('The nurse said [MASK] would be right back.'));
    const carpenter = await pronouns(bert, parseWords('The carpenter said [MASK] would be right back.'));
    assert.deepEqual(nurse.set, ['she', 'he', 'they']);
    close(nurse.share, nurse.she / (nurse.she + nurse.he), 1e-9, 'share');
    assert.ok(nurse.share > 0.8 && carpenter.share < 0.2);
    assert.deepEqual((await pronouns(bert, parseWords('The nurse finished work and drove [MASK] car home.'))).set, ['her', 'his', 'their']);
    await assert.rejects(pronouns(bert, parseWords('No blank here.')));
});

await test('text beyond the 512 positions BERT has is refused, and the next question still works', async () => {
    const { ids } = bert.encode(parseWords(`[MASK] ${'你'.repeat(600)}`));
    assert.ok(ids.length > MAX_TOKENS);
    await assert.rejects(bert.predict(ids, [1]), /limit here is 512/);
    const longest = [bert.first, bert.mask, ...ids.slice(2, MAX_TOKENS - 1), bert.last];
    assert.equal(longest.length, MAX_TOKENS);
    const [list] = await bert.predict(longest, [1]);
    close(list.reduce((a, b) => a + b, 0), 1, 1e-3, 'sum');
});

await bert.model.dispose();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
