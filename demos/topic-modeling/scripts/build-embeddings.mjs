#!/usr/bin/env node
/**
 * Rebuild data/embeddings.bin: a MiniLM embedding of every document in the built-in
 * collections, so that a whole class can use the BERTopic view without downloading the model.
 *
 *   node demos/topic-modeling/scripts/build-embeddings.mjs
 *
 * Format: for each collection in the order of data/embeddings.json, one row of 384 signed
 * bytes per document; byte = round(127 * component / largest component of that row).
 */
import { readFile, writeFile } from 'fs/promises';
import { env, pipeline } from '@huggingface/transformers';
import { DATASETS, trimArticle } from '../data/sample-docs.js';

if (process.env.HF_ENDPOINT) env.remoteHost = process.env.HF_ENDPOINT;
if (process.env.HF_CACHE) env.cacheDir = process.env.HF_CACHE;
const MODEL = 'Xenova/all-MiniLM-L6-v2';
const DIMS = 384;
const extractor = await pipeline('feature-extraction', MODEL, { dtype: 'fp16', device: 'cpu' });

const collections = {};
const chunks = [];
for (const [id, dataset] of Object.entries(DATASETS)) {
    const texts = dataset.documents
        ?? JSON.parse(await readFile(dataset.file, 'utf-8')).map((article) => trimArticle(article.text));
    collections[id] = texts.length;
    for (let start = 0; start < texts.length; start += 16) {
        const output = await extractor(texts.slice(start, start + 16), { pooling: 'mean', normalize: true });
        for (const row of output.tolist()) {
            const largest = Math.max(...row.map(Math.abs));
            chunks.push(Int8Array.from(row, (x) => Math.round(127 * x / largest)));
        }
        output.dispose();
        process.stdout.write(`\r${id}: ${Math.min(start + 16, texts.length)}/${texts.length}   `);
    }
    console.log();
}
await writeFile(new URL('../data/embeddings.bin', import.meta.url), Buffer.concat(chunks.map((c) => Buffer.from(c.buffer))));
await writeFile(new URL('../data/embeddings.json', import.meta.url), JSON.stringify({ model: MODEL, dims: DIMS, collections }, null, 2) + '\n');
