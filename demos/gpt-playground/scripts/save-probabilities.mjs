#!/usr/bin/env node
/**
 * Rebuild data/saved.* : real SmolLM2 scores for the example texts, so the first activity works before any download.
 * Run from the repository root: node demos/gpt-playground/scripts/save-probabilities.mjs
 */
import * as lib from '@huggingface/transformers';
import { writeFile } from 'node:fs/promises';
import { BASE } from '../js/models.js';
import { Network } from '../js/network.js';

const TEXTS = [
    'the robots will bring',
    'Monday, Tuesday, Wednesday,',
    'Once upon a time, a small dragon',
    'I like my coffee with cream and',
    'My favorite thing about winter is',
    'I love snow. I love snow. I love'
];
const data = new URL('../data/', import.meta.url);

const tokenizer = await lib.AutoTokenizer.from_pretrained(BASE.id);
const model = await lib.AutoModelForCausalLM.from_pretrained(BASE.id, { dtype: BASE.dtype, device: 'cpu' });
const network = new Network({ model, lib });

const texts = [], scores = [];
for (const text of TEXTS) {
    const ids = [BASE.start, ...Array.from(tokenizer.encode(text), Number)];
    const [logits] = await network.next([ids]);
    let low = Infinity, high = -Infinity;
    for (const x of logits) { low = Math.min(low, x); high = Math.max(high, x); }
    const step = (high - low) / 65535;
    texts.push({ text, ids, low, step });
    scores.push(Uint16Array.from(logits, (x) => Math.round((x - low) / step)));
}
const size = scores[0].length;
const vocabulary = Array.from({ length: size }, (_, id) => tokenizer.decode([id], { clean_up_tokenization_spaces: false }));
await writeFile(new URL('saved.json', data), JSON.stringify({ model: BASE.id, size, texts }));
await writeFile(new URL('saved-scores.u16', data), Buffer.concat(scores.map((s) => Buffer.from(s.buffer))));
await writeFile(new URL('vocabulary.json', data), JSON.stringify(vocabulary));
console.log(`Saved ${texts.length} texts × ${size} scores.`);
