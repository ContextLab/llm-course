#!/usr/bin/env node
/**
 * Prepares data/: how common each word is, human ratings, and vectors for all example sentences.
 * Uses the page's own code and the same model files that the page downloads.
 *
 *   node demos/embeddings-comparison/scripts/build.mjs <folder with sick.jsonl and the models>
 *
 * The folder needs:
 *   sick.jsonl                        huggingface.co/datasets/mteb/sickr-sts, test.jsonl.gz unpacked
 *   Xenova/bert-base-uncased/         config.json, tokenizer files, onnx/model_q4f16.onnx
 *   Xenova/all-MiniLM-L6-v2/          the same, with onnx/model_fp16.onnx
 * BERT's file must be the edited one: append EXTRA_BYTES from js/inspect-bert.js to a copy.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as lib from '@huggingface/transformers';
import { EmbeddingModel } from '../../analogies/js/embeddings.js';
import { SENSES, TRIPLES } from '../js/examples.js';
import { Bert } from '../js/inspect-bert.js';
import { averageGlove, BERT, cosine, MINILM, toBytes } from '../js/methods.js';
import { words } from '../js/text.js';

const PAIRS = 500, SEED = 2027;
const folder = path.resolve(process.argv[2]);
const demos = new URL('../../', import.meta.url), out = new URL('../data/', import.meta.url);
const json = async (url) => JSON.parse(await readFile(url, 'utf8'));
lib.env.allowRemoteModels = false;
lib.env.localModelPath = folder;

/* ---- how many of 3,000 Wikipedia articles contain each word (words found in one article only are left out) ---- */
const articles = await json(new URL('topic-modeling/data/wikipedia-corpus.json', demos));
const counts = new Map();
for (const { text } of articles) for (const w of new Set(words(text))) counts.set(w, (counts.get(w) ?? 0) + 1);
const common = [...counts].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
await writeFile(new URL('word-counts.json', out), JSON.stringify({ documents: articles.length, words: Object.fromEntries(common) }));

/* ---- a random sample of rated pairs ---- */
const all = (await readFile(path.join(folder, 'sick.jsonl'), 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
let state = SEED;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
for (let i = 0; i < PAIRS; i++) { // the first steps of a shuffle
    const j = i + Math.floor(random() * (all.length - i));
    [all[i], all[j]] = [all[j], all[i]];
}
const texts = [], place = new Map();
const add = (text) => { if (!place.has(text)) { place.set(text, texts.length); texts.push(text); } return place.get(text); };
const pairs = all.slice(0, PAIRS).map((p) => [add(p.sentence1), add(p.sentence2), p.score]);
for (const t of TRIPLES) [t.start, t.same, t.other].forEach(add);

/* ---- vectors ---- */
const glove = new EmbeddingModel({
    words: await json(new URL('analogies/data/glove.words.json', demos)),
    data: new Int8Array((await readFile(new URL('analogies/data/glove.i8', demos))).buffer)
});
const bert = new Bert({
    lib, tokenizer: await lib.AutoTokenizer.from_pretrained(BERT.id),
    model: await lib.AutoModelForMaskedLM.from_pretrained(BERT.id, { dtype: BERT.dtype })
});
const minilm = await lib.pipeline('feature-extraction', MINILM.id, { dtype: 'fp16' });

let worst = 1;
const rounded = (vector) => {
    const bytes = toBytes(vector);
    worst = Math.min(worst, cosine(vector, bytes));
    return bytes;
};
const save = (file, rows) => writeFile(new URL(file, out), Buffer.concat(rows.map((r) => Buffer.from(r.buffer))));

const sentences = [], missing = new Set(), left = {};
for (const text of texts) {
    const average = averageGlove(glove, text);
    average.missing.forEach((w) => missing.add(w));
    if (average.missing.length) left[text] = average.missing;
    if (!average.vector) throw new Error(`GloVe knows no word of: ${text}`);
    sentences.push(rounded(average.vector), rounded(await bert.sentence(text)),
        rounded((await minilm(text, { pooling: 'mean', normalize: true })).data));
}
await save('sentences.i8', sentences);

const uses = [];
for (const { word, groups } of SENSES) {
    for (const { sentences: list } of groups) {
        for (const text of list) {
            const layers = await bert.word(text, word);
            if (!layers) throw new Error(`“${word}” not found in: ${text}`);
            uses.push(...layers.map(rounded));
        }
    }
}
await save('words.i8', uses);

const probes = Object.fromEntries(SENSES.map(({ word, groups }) => [word, groups.map(({ probe }) => {
    const [a, b] = [glove.getVector(word), glove.getVector(probe)];
    if (!a || !b) throw new Error(`GloVe lacks ${word} or ${probe}`);
    return Number(cosine(a, b).toFixed(4));
})]));

await writeFile(new URL('sentences.json', out), JSON.stringify({
    ratings: {
        name: 'SICK (Sentences Involving Compositional Knowledge)', authors: 'Marelli, Menini, Baroni, Bentivogli, Bernardi and Zamparelli', year: 2014,
        paper: 'https://aclanthology.org/L14-1314/', source: 'https://huggingface.co/datasets/mteb/sickr-sts',
        license: 'CC BY-NC-SA 3.0', licenseLink: 'https://creativecommons.org/licenses/by-nc-sa/3.0/',
        changes: `${PAIRS} of the ${all.length} pairs, picked at random`, total: all.length
    },
    pairs, probes, missing: left, texts
}));
console.log(`${texts.length} sentences, ${uses.length / 13} uses of words, ${common.length} words counted; lowest cosine after rounding ${worst.toFixed(5)}`);
console.log(`Without a GloVe vector: ${[...missing].join(', ')}`);
