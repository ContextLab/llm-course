#!/usr/bin/env node

/**
 * Tests for the tokenization demo. They import the demo's own modules and run them on the
 * real tokenizer files from the Hugging Face Hub, with the engine that Transformers.js uses
 * in the page. Files are kept in the system's temporary folder, so only the first run
 * downloads them (about 24 MB).
 *
 * Run with: npm run test:tokenization
 */

import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { AutoTokenizer, env } from '@huggingface/transformers';
import { Trainer, Encoder, rankMerges, mergePair, BYTE_TO_CHAR, CHAR_TO_BYTE, toByteChars } from '../demos/tokenization/js/bpe.js';
import { TOKENIZERS, LoadedTokenizer, splitIntoCharacters, readable, showSpaces, countCharacters, countWords, firstCharacters } from '../demos/tokenization/js/tokenizers.js';
import { EXAMPLES, LANGUAGES, KINDS, TRAINING, ENCODING } from '../demos/tokenization/js/examples.js';

const ENGINE_VERSION = '0.2.0'; // the one that Transformers.js 4.3.2 (shared/js/model-loader.js) depends on
const CACHE = join(tmpdir(), 'llm-course-tokenizers');

let passed = 0, failed = 0;
function check(condition, name, detail = '') {
    if (condition) { passed++; console.log(`✓ ${name}`); }
    else { failed++; console.log(`✗ ${name}${detail === '' ? '' : `\n    ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`); }
}
const same = (actual, expected, name) => check(JSON.stringify(actual) === JSON.stringify(expected), name,
    `expected ${JSON.stringify(expected)}\n    actual   ${JSON.stringify(actual)}`);
const group = (name) => console.log(`\n--- ${name} ---`);

async function cached(url, file) {
    const path = join(CACHE, file);
    if (!existsSync(path)) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(`${path}.${process.pid}.part`, Buffer.from(await response.arrayBuffer()));
        await rename(`${path}.${process.pid}.part`, path);
    }
    return path;
}

const toEnd = (run) => { while (run.step()); return run; };
const cuts = (run) => (run.words || run.chunks).map((w) => w.pieces.map((p) => p.text));

/* ================= The algorithm on its own ================= */

group('Merging a pair');
const chars = (text) => Array.from(text, (t) => ({ text: t }));
const merged = (text, a, b) => mergePair(chars(text), a, b).map((p) => p.text);
same(merged('abc', 'a', 'b'), ['ab', 'c'], 'merges at the start');
same(merged('cab', 'a', 'b'), ['c', 'ab'], 'merges at the end');
same(merged('xaby', 'a', 'b'), ['x', 'ab', 'y'], 'merges in the middle');
same(merged('abxab', 'a', 'b'), ['ab', 'x', 'ab'], 'merges every occurrence');
same(merged('aaa', 'a', 'a'), ['aa', 'a'], 'overlapping pairs merge left to right');
same(merged('aaaa', 'a', 'a'), ['aa', 'aa'], 'an even run merges completely');
same(merged('ba', 'a', 'b'), ['b', 'a'], 'order matters');
same(merged('', 'a', 'b'), [], 'empty input');
{
    const [piece] = mergePair(mergePair(chars('abc'), 'a', 'b'), 'ab', 'c');
    same([piece.left.text, piece.right.text, piece.left.left.text], ['ab', 'c', 'a'], 'a piece remembers what it was built from');
}

group('Learning merges (BPE)');
const SMALL_LIST = 'low low low lower lower newest newest newest newest widest';
{
    // The word counts from Sennrich, Haddow & Birch (2016), counted by hand.
    const run = new Trainer(TRAINING[0].text);
    same([run.best.a, run.best.b, run.best.count], ['e', 's', 9], 'first merge of the 2016 example is e + s, 9 times');
    same(run.tied, 2, 'e+s and s+t are tied');
    run.step();
    same([run.best.a, run.best.b, run.best.count], ['es', 't', 9], 'second merge is es + t');
    run.step(); run.step(); run.step();
    same(run.merges.map((m) => m.joined), ['es', 'est', 'lo', 'low'], 'first four merges');
    same(toEnd(run).encode('lowest').map((t) => t.text), ['low', 'est'], '“lowest” was never seen, and becomes low + est');
}
{
    const run = new Trainer(SMALL_LIST);
    same([run.best.a, run.best.b, run.best.count], ['w', 'e', 6], 'in a smaller word list the most frequent pair is w + e, 6 times');
}
{
    // Whole runs, worked out separately with a literal count in Python; ties go to the pair that comes first.
    const trace = (run) => { const out = []; while (run.best) { const { tied } = run; const m = run.step(); out.push(`${m.a}+${m.b} ${m.count}${tied > 1 ? ` (${tied} tied)` : ''}`); } return out; };
    same(trace(new Trainer(TRAINING[0].text)), ['e+s 9 (2 tied)', 'es+t 9', 'l+o 7 (2 tied)', 'lo+w 7', ' +low 6 (5 tied)', ' +n 6 (4 tied)', ' n+e 6 (3 tied)', ' ne+w 6 (2 tied)', ' new+est 6',
        ' +w 3 (4 tied)', ' w+i 3 (3 tied)', ' wi+d 3 (2 tied)', ' wid+est 3', ' low+e 2 (2 tied)', ' lowe+r 2'], 'every merge of the 2016 example, with ties');
    same(trace(new Trainer(SMALL_LIST)), ['w+e 6', 'l+o 5 (2 tied)', 's+t 5', ' +lo 4 (5 tied)', ' +n 4 (4 tied)', ' n+e 4 (3 tied)', ' ne+we 4 (2 tied)', ' newe+st 4',
        ' lo+w 2 (3 tied)', ' lo+we 2 (2 tied)', ' lowe+r 2'], 'every merge of the smaller word list, with ties');
    const wordpiece = new Trainer('aaa aaab baa ab ab', 'wordpiece');
    const scores = [];
    while (wordpiece.best) scores.push([wordpiece.best.joined, wordpiece.best.count, wordpiece.best.score]) && wordpiece.step();
    same(scores, [['ab', 2, 2 / (4 * 3)], ['aa', 2, 2 / (2 * 6)], ['aaa', 2, 2 / (2 * 4)]], 'WordPiece scores counted by hand');
}
{
    const pairs = (text) => new Trainer(text).pairs.map((p) => [p.a, p.b, p.count]);
    same(pairs('x'.repeat(100)), [['x', 'x', 99]], 'a run of 100 x has 99 neighboring pairs');
    same(pairs('AaAa'), [['A', 'a', 2]], 'capitals and small letters are different');
    same(pairs('éàéà'), [['é', 'à', 2]], 'accented letters are single characters');
    same(pairs('1212 !?!?'), [['1', '2', 2], ['!', '?', 2]], 'digits and punctuation are counted like letters');
    same(pairs(TRAINING[1].text), pairs(TRAINING[1].text), 'the same text always gives the same pairs in the same order');
    check(TRAINING.every(({ text }) => new Trainer(text).pairs.every((p, i, all) => !i || all[i - 1].count >= p.count)), 'pairs are listed most frequent first');
    same(cuts(new Trainer('a!1 B')), [['a'], ['!'], ['1'], [' ', 'B']], 'letters, digits and symbols are separate chunks, as in GPT-2');
}
{
    // A slow, literal count of every training text must agree with the trainer at every step.
    let wrong = 0, steps = 0;
    for (const { text } of TRAINING) {
        const run = new Trainer(text);
        do {
            const counts = {};
            for (const { pieces, count } of run.words) for (let n = 0; n < count; n++) for (let i = 1; i < pieces.length; i++) {
                const key = `${pieces[i - 1].text}|${pieces[i].text}`;
                counts[key] = (counts[key] || 0) + 1;
            }
            const most = Math.max(0, ...Object.values(counts));
            if (run.best ? run.best.count !== most || counts[`${run.best.a}|${run.best.b}`] !== most : most > 1) wrong++;
            steps++;
        } while (run.step());
    }
    check(wrong === 0 && steps > 30, `the trainer always takes the most frequent pair (${steps} steps)`, `${wrong} wrong`);
}
{
    const run = new Trainer('aa bb  aa\n bb aa');
    const before = [cuts(run), run.tokenCount, run.vocabulary.size, run.best];
    same(run.words.map((w) => [w.word, w.count]), [['aa', 1], [' bb', 2], [' aa', 2]], 'words are counted, with the space in front as in GPT-2');
    const start = run.tokenCount;
    run.step();
    check(run.tokenCount < start, 'every merge shortens the text');
    run.back();
    same([cuts(run), run.tokenCount, run.vocabulary.size, run.best], before, 'back() undoes a merge completely');
    run.back();
    same(run.merges, [], 'back() at the start does nothing');
    same(toEnd(run).words.map((w) => w.pieces.map((p) => p.text).join('')), run.words.map((w) => w.word), 'no text is lost by merging');
    same(run.vocabulary.size, run.alphabet.size + run.merges.length, 'the vocabulary is the characters plus one entry per merge');
}
same(new Trainer('').best, null, 'empty training text: nothing to merge');
same(new Trainer('   \n').words, [], 'blank training text: no words');
same(new Trainer('a').best, null, 'a single character: nothing to merge');
same(new Trainer('abc').best, null, 'pairs seen only once are not merged');
same(toEnd(new Trainer('🍕🍕 🍕🍕')).words[0].pieces.map((p) => p.text), ['🍕🍕'], 'emoji are never cut in half');
same(toEnd(new Trainer('aaaa aaaa aaaa')).encode('aab').map((t) => [t.text, t.unknown]), [['aa', false], ['b', true]], 'a character that was not in training is marked unknown');

group('Learning merges (WordPiece)');
{
    const run = new Trainer(TRAINING[0].text, 'wordpiece');
    // w starts 3 words, ##i occurs 3 times, together 3 times: 3 / (3 × 3)
    same([run.best.a, run.best.b, run.best.count, run.best.score], ['w', '##i', 3, 1 / 3], 'picks the highest score, not the highest count');
    check(run.pairs.some((p) => p.count > run.best.count), 'a more frequent pair was passed over');
    same(run.step().joined, 'wi', 'joining drops the second ##');
    toEnd(run);
    same(run.words.map((w) => w.pieces.map((p) => p.text)), [['low'], ['lower'], ['newest'], ['widest']], 'learns the training words');
    same(run.encode('lowest').map((t) => t.text), ['low', '##e', '##st'], 'new words are cut by longest match');
    same(run.encode('slow').map((t) => t.text), ['[UNK]'], 'a word with an unknown start is given up, as in BERT');
}

group('Bytes');
same([firstCharacters('ab🍕', 3), firstCharacters('ab🍕', 4), firstCharacters('abc', 2)], ['ab', 'ab🍕', 'ab'], 'a long text is never cut inside a character');
same([BYTE_TO_CHAR[32], BYTE_TO_CHAR[10], BYTE_TO_CHAR[65]], ['Ġ', 'Ċ', 'A'], 'space, line break and A have GPT-2’s codes');
check(new Set(BYTE_TO_CHAR).size === 256 && CHAR_TO_BYTE.size === 256, 'all 256 bytes have different codes');
same(toByteChars('🍕'), ['ð', 'Ł', 'į', 'ķ'], '🍕 is four bytes');
same(splitIntoCharacters(['ðŁ', 'į', 'ķ']).map((parts) => readable({ parts })), ['⟨F0 9F⟩', '⟨8D⟩', '⟨95⟩'], 'parts of a character are shown as bytes');
same(splitIntoCharacters(['ðŁ', 'į', 'ķ'])[0][0].of, '🍕', '... and know which character they belong to');
same(splitIntoCharacters(['Ġcaf', 'Ã©']).map((parts) => readable({ parts })), ['␣caf', 'é'], 'whole characters are shown as text');
same(readable({ parts: splitIntoCharacters(['ï¿½'])[0] }), '�', 'a real U+FFFD is not mistaken for a broken character');
same(showSpaces('a b\n\tc\u0000'), 'a␣b↵⇥c⟨U+0000⟩', 'invisible characters are made visible');
same([countCharacters('👩‍🔬é!'), countWords('  two words '), countWords('')], [3, 2, 0], 'characters and words are counted as people see them');

/* ================= The real tokenizers ================= */

group('Loading the real tokenizers');
const enginePath = await cached(`https://cdn.jsdelivr.net/npm/@huggingface/tokenizers@${ENGINE_VERSION}/dist/tokenizers.mjs`, `engine-${ENGINE_VERSION}.mjs`);
const { Tokenizer } = await import(pathToFileURL(enginePath).href);
const real = {};
await Promise.all(TOKENIZERS.map(async (info) => {
    const [json, config] = await Promise.all(['tokenizer.json', 'tokenizer_config.json'].map(async (file) =>
        JSON.parse(await readFile(await cached(`https://huggingface.co/${info.model}/resolve/main/${file}`, `${info.model}/${file}`), 'utf8'))));
    real[info.key] = new LoadedTokenizer(info, new Tokenizer(json, config));
}));
const { gpt2, bert, t5, gpt4o, qwen3 } = real;
const text = (tokenizer, input, options) => tokenizer.encode(input, options).map(readable);
const ids = (tokenizer, input, options) => tokenizer.encode(input, options).map((p) => p.id);
same([gpt2, bert, t5].map((t) => t.vocabulary.size), [50257, 30522, 32100], 'vocabulary sizes');

group('Outputs known from elsewhere');
same(ids(gpt2, "I'm learning about tokenization!"), [40, 1101, 4673, 546, 11241, 1634, 0], 'GPT-2 IDs as on the slide');
same(ids(bert, 'Hello world', { special: true }), [101, 7592, 2088, 102], 'BERT IDs with special tokens as on the slide');
same(text(bert, "I'm learning about tokenization!"), ['i', "'", 'm', 'learning', 'about', 'token', '##ization', '!'], 'BERT tokens as on the slide');
same(ids(gpt4o, 'strawberry'), [302, 1618, 19772], 'GPT-4o IDs of “strawberry” as OpenAI’s tiktoken gives them');

const allTexts = [
    ...[...EXAMPLES, ...LANGUAGES, ...KINDS, ...TRAINING, ...ENCODING].map((e) => e.text),
    '', ' ', '   a  b\n\n\tc ', "I'LL say we're 's", 'cafe\u0301 café', 'a\u00a0b', '١٢٣ ½ x²', 'snake_case', '<img src=x onerror=alert(1)>', '👩‍🔬👨‍👩‍👧', '\ufffd', '\u0000'
];

group('The step-by-step encoder against the real GPT-2');
{
    const ranks = rankMerges(gpt2.merges);
    same(gpt2.merges.length, 50000, 'all 50,000 merges are used');
    const differ = [...allTexts, '<|endoftext|>a<|endoftext|>'].filter((input) =>
        toEnd(new Encoder(input, ranks)).tokens.map((t) => gpt2.vocabulary.get(t)).join() !== ids(gpt2, input).join());
    same(differ, [], `same tokens as the real tokenizer for ${allTexts.length + 1} texts`);
    const run = toEnd(new Encoder('unhappiness', ranks));
    same(run.tokens, ['un', 'h', 'appiness'], '“unhappiness” ends as un, h, appiness');
    check(run.pairs.every((p) => p.rank === null), 'it stops because no pair that is left was ever learned');
    const before = run.tokens;
    run.back(); run.step();
    same(run.tokens, before, 'back() and step() return to the same place');
}

group('The same IDs from an independent version of the library');
env.localModelPath = CACHE;
env.allowRemoteModels = false;
for (const info of TOKENIZERS) {
    const other = await AutoTokenizer.from_pretrained(info.model);
    const differ = allTexts.filter((input) => input && other.encode(input, { add_special_tokens: false }).join() !== ids(real[info.key], input).join());
    same(differ, [], `${info.name}: Transformers.js 3 agrees on ${allTexts.length - 1} texts`);
}

group('The same IDs from the Python library');
{
    const reference = JSON.parse(await readFile(new URL('test-tokenization-reference.json', import.meta.url), 'utf8'));
    // Known differences between the JavaScript and Python libraries, checked as such so that a change is noticed.
    // BERT: Python puts rare Chinese characters beyond U+FFFF into tokens of their own; JavaScript does not.
    // BERT, on engines with Unicode 18 or later (Node 26): one text contains U+05C8, which older versions, Python's
    // included, treat as unassigned and drop.
    // T5: a text made only of characters that T5 ignores.
    const newer = !/\p{Cn}/u.test('\u05c8');
    const expected = { bert: newer ? 2 : 1, t5: 1 };
    for (const { key, name } of TOKENIZERS) {
        const differ = reference.texts.filter((input, i) => ids(real[key], input).join(' ') !== reference.ids[key][i]);
        same(differ.length, expected[key] || 0, `${name}: Python agrees on ${reference.texts.length - differ.length} of ${reference.texts.length} texts`);
        if (key === 'bert') check(differ.every((input) => /[\u{20000}-\u{2ffff}]/u.test(input) || (newer && input.includes('\u05c8'))), 'BERT: the differences are in rare Chinese characters and U+05C8', differ);
    }
}

group('Lecture 6');
same(gpt2.encode('supercalifragilisticexpialidocious').map((p) => p.raw), ['super', 'cal', 'if', 'rag', 'il', 'ist', 'ice', 'xp', 'ial', 'id', 'ocious'], 'GPT-2’s long word');
same(bert.encode('unhappiness').map((p) => p.raw), ['un', '##ha', '##pp', '##iness'], 'BERT’s “unhappiness”');
same(t5.encode("I'm learning about tokenization!").map((p) => p.raw), ['▁I', "'", 'm', '▁learning', '▁about', '▁token', 'ization', '!'], 'T5’s sentence');
same([gpt2, bert, t5].map((t) => t.encode('antidisestablishmentarianism').length), [5, 8, 9], '“antidisestablishmentarianism” takes 5, 8 and 9 tokens');

group('Nothing lost, or said so');
for (const t of [gpt2, gpt4o]) same(allTexts.filter((input) => t.decode(t.encode(input)) !== input), [], `${t.info.name} gives every text back exactly`);
same(bert.decode(bert.encode('Hello World')), 'hello world', 'BERT loses capitals');
same(bert.encode('🍕').map((p) => p.kind), ['unknown'], 'BERT marks 🍕 as unknown');
same(t5.encode('🍕').map((p) => p.kind), ['text', 'unknown'], 'T5 marks 🍕 as unknown');
same(gpt2.encode('🍕').some((p) => p.kind === 'unknown'), false, 'GPT-2 never has unknown text');
same(gpt2.encode('<|endoftext|>').map((p) => p.kind), ['special'], 'typed special tokens are recognized');
for (const t of Object.values(real)) same(t.encode(''), [], `${t.info.name}: empty text has no tokens`);

group('What the page says about its examples');
const example = Object.fromEntries(EXAMPLES.map((e) => [e.key, e.text]));
const all = Object.values(real);
check(all.every((t) => text(t, example.words).some((x) => /^␣?researchers$/.test(x)) && !text(t, example.words).some((x) => /unhappiest/.test(x))), 'words: “researchers” whole, “unhappiest” cut');
check(text(gpt2, example.words).includes('␣unh') && text(t5, example.words).includes('pies'), 'words: “unh” and “pies” appear');
check(all.every((t) => text(t, example.strawberry).some((x) => /^␣?strawberry$/.test(x))), 'strawberry: one token inside the sentence');
same([gpt2, gpt4o, qwen3].map((t) => t.encode('strawberry').length), [3, 3, 3], 'strawberry: three tokens without the space');
same(text(gpt2, example.numbers).slice(0, 6), ['123', '45', '␣+', '␣6', '78', '90'], 'numbers: GPT-2’s cuts');
check(text(gpt4o, example.numbers).every((x) => !/\d{4}/.test(x)) && text(qwen3, example.numbers).every((x) => !/\d\d/.test(x)), 'numbers: at most three digits (GPT-4o) and one (Qwen3)');
check([gpt4o, qwen3].every((t) => t.encode(example.numbers).length > gpt2.encode(example.numbers).length), 'numbers: the fixed rules cost more tokens');
same(text(gpt2, example.code).filter((x) => x === '␣').length, 10, 'code: GPT-2 has one token per space of indentation');
check([gpt4o, qwen3].every((t) => text(t, example.code).includes('␣␣␣␣␣␣␣')), 'code: newer tokenizers join the spaces');
check([bert, t5].every((t) => !t.decode(t.encode(example.code)).includes('\n')), 'code: BERT and T5 lose the line breaks');
check([bert, t5].every((t) => t.encode(example.emoji).some((p) => p.kind === 'unknown')), 'emoji: unknown to BERT and T5');
check([bert, t5].every((t) => t.encode(example.chinese).some((p) => p.kind === 'unknown')) && text(gpt2, example.chinese).some((x) => x.includes('⟨')), 'Chinese: lost by BERT and T5, cut inside characters by GPT-2');
check([gpt4o, qwen3].every((t) => ['这是', '中文'].every((w) => text(t, example.chinese).includes(w))), 'Chinese: whole words in newer tokenizers');
check(all.every((t) => example.long.split(' ').every((w) => ![w, `Ġ${w}`, `▁${w}`].some((e) => t.vocabulary.has(e))) && t.encode(example.long).every((p) => p.kind === 'text')), 'long words: in no vocabulary, yet no tokenizer fails');
same(example.spelling.split(' ').map((w, i) => gpt2.encode(i ? ` ${w}` : w).length), [2, 2, 4, 4], 'spelling: capitals and typos cost GPT-2 twice as much');
same(new Set(example.spelling.split(' ').slice(0, 3).map((w) => ids(bert, w).join())).size, 1, 'spelling: the first three are identical to BERT');
{
    const times = (t) => t.encode(LANGUAGES.find((l) => l.label === 'Hindi').text).length / t.encode(LANGUAGES[0].text).length;
    check(times(gpt2) > 5 && times(gpt4o) < 2, 'languages: Hindi costs GPT-2 many times more than English, GPT-4o much less', [times(gpt2), times(gpt4o)]);
}

group('Searching the vocabularies');
same(gpt2.search({ query: 'SolidGoldMagikarp' }).map((e) => [e.id, e.text]), [[43453, '␣SolidGoldMagikarp']], 'SolidGoldMagikarp is GPT-2 entry 43453');
same(gpt2.entries.slice(0, 256).every((e) => e.raw.length === 1) && gpt2.entries[256].text, '␣t', 'GPT-2: 256 bytes first, then the first merge');
same(gpt2.search({ query: ' the' })[0].text, '␣the', 'a space in the query is searched for');
check(gpt2.search({ query: '中' }).length > 0, 'non-English text can be found in byte vocabularies');
same(gpt2.search({ query: '43453' })[0].id, 43453, 'IDs can be looked up');
same(gpt2.search({ query: '42' }).slice(0, 3).map((e) => [e.id, e.text]), [[3682, '42'], [5433, '␣42'], [42, 'K']], 'the text “42” comes before entry number 42');
same(gpt2.search({ query: 'strawberryx' }), [], 'no match gives an empty list');
same(bert.search({ type: 'special' }).map((e) => e.raw), ['[PAD]', '[UNK]', '[CLS]', '[SEP]', '[MASK]'], 'BERT’s special tokens');
same(bert.search({ type: 'placeholder' }).length, 994, 'BERT’s 994 unused entries');
same(t5.search({ type: 'special' }).length, 103, 'T5’s special tokens: 3 and 100 gaps');
check(bert.entries.every((e) => e.type === 'special' || e.raw === e.raw.toLowerCase()), 'BERT has no capitals');
check(qwen3.search({ type: 'special' }).some((e) => e.raw === '<think>') && qwen3.entries.filter((e) => /\p{Script=Han}/u.test(e.text)).length > 20000, 'Qwen3 has <think> and tens of thousands of Chinese entries');
check(all.every((t) => t.entries.length === t.vocabulary.size && t.entries.every((e) => typeof e.raw === 'string' && e.text)), 'every entry can be shown');
{
    const longest = gpt2.search({ order: 'longest' });
    check(longest.every((e, i) => !i || longest[i - 1].length >= e.length), 'longest first is in order');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
