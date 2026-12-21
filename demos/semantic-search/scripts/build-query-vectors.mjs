#!/usr/bin/env node
/**
 * Rebuild data/query-vectors.json: MiniLM vectors of the example searches, so that the page
 * can show search by meaning before anybody downloads the model.
 *
 *   node demos/semantic-search/scripts/build-query-vectors.mjs
 *
 * Set HF_MODELS to a folder of models to work without the network.
 */
import { writeFile } from 'fs/promises';
import { env, pipeline } from '@huggingface/transformers';
import { ALL_QUERIES } from '../data/queries.js';

if (process.env.HF_MODELS) { env.localModelPath = process.env.HF_MODELS; env.allowRemoteModels = false; }
const model = 'Xenova/all-MiniLM-L6-v2';
const extractor = await pipeline('feature-extraction', model, { dtype: 'fp16', device: 'cpu' });
const rows = [];
for (const query of ALL_QUERIES) {
    const [vector] = (await extractor([query], { pooling: 'mean', normalize: true })).tolist();
    const largest = Math.max(...vector.map(Math.abs)); // whole numbers from -127 to 127, like the article vectors
    rows.push(`    ${JSON.stringify(query)}: ${JSON.stringify(vector.map((x) => Math.round(127 * x / largest) || 0))}`);
}
await writeFile(new URL('../data/query-vectors.json', import.meta.url), `{\n  "model": "${model}",\n  "vectors": {\n${rows.join(',\n')}\n  }\n}\n`);
console.log(`${rows.length} queries`);
