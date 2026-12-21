#!/usr/bin/env node
/**
 * Stores real all-MiniLM-L6-v2 vectors for the built-in documents and questions, so that the page
 * can search by meaning before anything is downloaded. Run it again after changing a document,
 * a question or the chunking code:   node demos/rag/data/build-vectors.mjs
 *
 * Output: handbook.vectors and wikipedia-60.vectors (one signed byte per number, 384 per text) and,
 * next to each, a .keys.json file with the key of the text that each vector belongs to.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { pipeline } from '@huggingface/transformers';
import { chunkDocuments } from '../js/chunking.js';
import { DIMENSIONS, textKey } from '../js/search.js';
import * as presets from '../js/presets.js';

const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const extractor = await pipeline('feature-extraction', presets.EMBEDDER, { dtype: 'q8' });

async function store(name, texts) {
    const unique = [...new Set(texts)];
    const vectors = new Float32Array(unique.length * DIMENSIONS);
    for (let i = 0; i < unique.length; i++) {
        // One text at a time: padding a batch changes the 8-bit model's output slightly.
        vectors.set((await extractor(unique[i], { pooling: 'mean', normalize: true })).data, i * DIMENSIONS);
    }
    let largest = 0;
    for (const value of vectors) largest = Math.max(largest, Math.abs(value));
    // Cosine similarity ignores the length of a vector, so the scale need not be stored.
    await writeFile(new URL(`${name}.vectors`, import.meta.url), Int8Array.from(vectors, (value) => Math.round(value / largest * 127)));
    await writeFile(new URL(`${name}.keys.json`, import.meta.url), JSON.stringify(unique.map(textKey)));
    console.log(`${name}: ${unique.length} texts`);
}

const handbook = await read('handbook.json');
const planted = await read('planted.json');
await store('handbook', [
    ...presets.HANDBOOK_QUESTIONS, ...presets.EXPERIMENTS.map((experiment) => experiment.question),
    ...presets.allSettings().flatMap((setting) => chunkDocuments([...handbook, ...planted], presets.inWords(setting)).map((chunk) => chunk.text))
]);
await store('wikipedia-60', [
    ...presets.WIKIPEDIA_QUESTIONS,
    ...chunkDocuments(await read('wikipedia-60.json'), presets.inWords(presets.WIKIPEDIA_DEFAULTS)).map((chunk) => chunk.text)
]);
