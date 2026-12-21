#!/usr/bin/env node
/**
 * Embeds the texts in data/<name>.json with the model that the page itself uses
 * and writes the vectors to data/<name>.i8 (one signed byte per number).
 *
 *   node demos/embeddings/scripts/embed.mjs [name ...]
 *
 * MODEL_DIR may point to a folder that already holds Xenova/all-MiniLM-L6-v2.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { pipeline, env } from '@huggingface/transformers';

const MODEL = 'Xenova/all-MiniLM-L6-v2';
if (process.env.MODEL_DIR) {
    env.localModelPath = process.env.MODEL_DIR;
    env.allowRemoteModels = false;
}
const folder = new URL('../data/', import.meta.url);
const names = process.argv.length > 2 ? process.argv.slice(2) : ['things', 'headlines', 'films', 'encyclopedia'];
const extractor = await pipeline('feature-extraction', MODEL, { dtype: 'fp16', device: 'cpu' });

for (const name of names) {
    const { texts } = JSON.parse(await readFile(new URL(`${name}.json`, folder)));
    const bytes = [];
    let worst = 1;
    for (let i = 0; i < texts.length; i += 16) {
        const output = await extractor(texts.slice(i, i + 16).map((t) => t.text), { pooling: 'mean', normalize: true });
        for (const vector of output.tolist()) {
            // Each vector is stretched to use the full range of a byte; the page scales it back to length 1.
            const scale = 127 / Math.max(...vector.map(Math.abs));
            const rounded = vector.map((v) => Math.round(v * scale));
            const cosine = vector.reduce((s, v, k) => s + v * rounded[k], 0) / Math.hypot(...rounded);
            worst = Math.min(worst, cosine);
            bytes.push(...rounded);
        }
    }
    await writeFile(new URL(`${name}.i8`, folder), Int8Array.from(bytes));
    console.log(`${name}: ${texts.length} texts, ${bytes.length} bytes, lowest cosine after rounding ${worst.toFixed(5)}`);
}
