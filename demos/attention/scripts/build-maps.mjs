#!/usr/bin/env node
/**
 * Compute the attention maps the page shows before any download (demos/attention/data).
 * Run with: node demos/attention/scripts/build-maps.mjs
 *
 * Runs the reference weights of each model (GPT-2 at 32 bits, BERT and MiniLM at 16 bits) on the 24
 * sentences, then the smaller file that the page downloads, and records how far apart they are.
 * Needs about 1.2 GB of downloads, kept in node_modules/.cache/llm-course. Set MODEL_DIR to use copies
 * you already have (laid out as MODEL_DIR/Xenova/gpt2/resolve/main/onnx/…). Needs onnxruntime-node 1.30 or
 * newer (part of Transformers.js 4.3.2).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import ort from 'onnxruntime-node';
import { AutoTokenizer } from '@huggingface/transformers';
import { FLOAT16, FLOAT32, attentionNames, outputBytes } from '../js/graph.js';
import { AttentionMaps, difference } from '../js/maps.js';
import { SENTENCES } from '../js/sentences.js';
import { MODELS } from '../js/specs.js';
import { GPT2, SWITCHES } from '../../transformer/js/inspect-graph.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const data = path.join(here, '../data');
const modelDir = process.env.MODEL_DIR || path.join(here, '../../../node_modules/.cache/llm-course');

/** The precise weights. For GPT-2 they are in another repository than the file the page downloads. */
const REFERENCE = {
    minilm: { ...MODELS.minilm, file: 'model_fp16.onnx', type: FLOAT16 },
    bert: { ...MODELS.bert, file: 'model_fp16.onnx', type: FLOAT16 },
    gpt2: { ...MODELS.gpt2, id: 'Xenova/gpt2', file: 'decoder_model.onnx', type: FLOAT32 }
};
/** The files that the page downloads. GPT-2's already lists its attention weights as outputs. */
const SMALL = { ...MODELS, gpt2: { ...MODELS.gpt2, file: `${GPT2.file}_quantized.onnx`, reports: true } };

/** Sentences in which BERT fills a gap, for "attention is not explanation". */
const GAPS = [
    'The robot [MASK] pancakes.',
    'She opened the [MASK] and began to read.',
    'The capital of Japan is [MASK].',
    'He put the [MASK] in the oven to bake.',
    'The [MASK] barked at the mailman.'
];

async function modelFile(id, file) {
    const target = path.join(modelDir, id, 'resolve/main/onnx', file);
    if (!fs.existsSync(target)) {
        console.log(`Downloading ${id}/${file}…`);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        const response = await fetch(`https://huggingface.co/${id}/resolve/main/onnx/${file}`);
        if (!response.ok) throw new Error(`Download failed: ${response.status}`);
        await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(`${target}.${process.pid}.part`));
        fs.renameSync(`${target}.${process.pid}.part`, target);
    }
    return fs.readFileSync(target);
}

async function open(spec) {
    const names = attentionNames(spec);
    const file = await modelFile(spec.id, spec.file);
    const session = await ort.InferenceSession.create(spec.reports ? file : Buffer.concat([file, outputBytes(names, spec.type)]));
    return async (ids, visible = ids.map(() => 1)) => {
        const tensor = (values) => new ort.Tensor('int64', BigInt64Array.from(values, BigInt), [1, ids.length]);
        const feeds = { input_ids: tensor(ids) };
        if (session.inputNames.includes('attention_mask')) feeds.attention_mask = tensor(visible);
        if (session.inputNames.includes('token_type_ids')) feeds.token_type_ids = tensor(ids.map(() => 0));
        for (const name of SWITCHES) if (session.inputNames.includes(name)) feeds[name] = new ort.Tensor('float32', [1], [1]);
        const output = await session.run(feeds);
        const weights = new Float32Array(spec.layers * spec.heads * ids.length ** 2);
        names.forEach((name, i) => weights.set(output[name].data, i * spec.heads * ids.length ** 2));
        return { weights, logits: output.logits };
    };
}

const round = (x, digits) => Number(x.toFixed(digits));

function softmaxAt(logits, position) {
    const size = logits.dims[2];
    const scores = Array.from(logits.data.subarray(position * size, (position + 1) * size));
    const highest = scores.reduce((a, b) => Math.max(a, b));
    const powers = scores.map((s) => Math.exp(s - highest));
    const total = powers.reduce((a, b) => a + b, 0);
    return powers.map((p) => p / total);
}

/** For each gap: attention from [MASK] to every token, and how the answer changes when a token is made invisible. */
async function gapExperiment(run, tokenizer, spec) {
    const results = [];
    for (const text of GAPS) {
        const ids = Array.from(tokenizer.encode(text));
        const tokens = ids.map((id) => tokenizer.decode([id]));
        const gap = tokens.indexOf('[MASK]');
        const full = await run(ids);
        const maps = new AttentionMaps(spec, tokens, full.weights);
        const before = softmaxAt(full.logits, gap);
        const top = (p) => { const id = p.indexOf(p.reduce((a, b) => Math.max(a, b))); return { word: tokenizer.decode([id]), probability: round(p[id], 4), id }; };
        const best = top(before);
        const hidden = [];
        for (let i = 0; i < ids.length; i++) {
            if (i === gap) { hidden.push(null); continue; }
            const after = softmaxAt((await run(ids, ids.map((_, j) => (j === i ? 0 : 1)))).logits, gap);
            hidden.push({
                word: top(after).word, probability: round(top(after).probability, 4), kept: round(after[best.id], 4),
                moved: round(before.reduce((sum, p, v) => sum + Math.abs(p - after[v]), 0) / 2, 4)
            });
        }
        results.push({
            text, tokens, gap, word: best.word, probability: best.probability,
            attention: Array.from({ length: spec.layers }, (_, layer) => maps.matrix(layer)[gap].map((w) => round(w, 4))), hidden
        });
    }
    return results;
}

fs.mkdirSync(data, { recursive: true });
for (const spec of Object.values(SMALL)) {
    const reference = REFERENCE[spec.key];
    const tokenizer = await AutoTokenizer.from_pretrained(spec.id);
    const encoded = SENTENCES.map(({ text }) => Array.from(tokenizer.encode(text)));
    const words = encoded.map((ids) => ids.map((id) => tokenizer.decode([id])));

    const runReference = await open(reference);
    const exact = [];
    for (const [i, ids] of encoded.entries()) exact.push(new AttentionMaps(spec, words[i], (await runReference(ids)).weights));
    const gaps = spec.key === 'bert' ? await gapExperiment(runReference, tokenizer, spec) : undefined;

    const runSmall = await open(spec);
    const small = [];
    for (const [i, ids] of encoded.entries()) small.push(new AttentionMaps(spec, words[i], (await runSmall(ids)).weights));

    const off = Array.from({ length: spec.layers }, (_, layer) => Array.from({ length: spec.heads }, (_, head) =>
        round(exact.reduce((sum, maps, i) => sum + difference(maps, small[i], layer, head), 0) / exact.length, 3)));

    fs.writeFileSync(path.join(data, `${spec.key}.u8`), Buffer.concat(exact.map((maps) => Buffer.from(Uint8Array.from(maps.data, (w) => Math.round(w * 255))))));
    fs.writeFileSync(path.join(data, `${spec.key}.json`), JSON.stringify({ reference: reference.file, small: spec.file, tokens: words, off }));
    if (gaps) fs.writeFileSync(path.join(data, 'gaps.json'), JSON.stringify(gaps));
    const all = off.flat();
    console.log(`${spec.name}: ${spec.file} moves ${(100 * all.reduce((a, b) => a + b) / all.length).toFixed(1)}% of a head's attention on average, at most ${(100 * Math.max(...all)).toFixed(0)}%`);
}
