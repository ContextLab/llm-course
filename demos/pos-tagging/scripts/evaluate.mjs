#!/usr/bin/env node
/**
 * Measures both taggers on the English Web Treebank (hand-labeled web text), running the
 * demo's own code from raw text. This is where the accuracy figures on the page come from.
 *
 *   node demos/pos-tagging/scripts/evaluate.mjs
 */
import { createRequire } from 'node:module';
import * as lib from '@huggingface/transformers';
import { analyze } from '../js/text.js';
import { pennToUniversal } from '../js/tagsets.js';
import { NeuralParser, loadParserModels, PARSER_TOKENIZER } from '../js/neural-parser.js';

const nlp = createRequire(import.meta.url)('compromise');

async function treebank(part) {
    const url = `https://cdn.jsdelivr.net/gh/UniversalDependencies/UD_English-EWT@r2.17/en_ewt-ud-${part}.conllu`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return (await response.text()).trim().split(/\n\n+/).map((block) => {
        const lines = block.split('\n');
        const text = lines.find((l) => l.startsWith('# text = ')).slice(9);
        const words = [];
        let at = 0, rangeEnd = 0;
        for (const f of lines.filter((l) => /^\d/.test(l)).map((l) => l.split('\t'))) {
            if (f[0].includes('.')) continue;
            if (f[0].includes('-')) { rangeEnd = +f[0].split('-')[1]; continue; }
            // The two halves of "don't" are listed separately but touch in the text.
            const start = text.indexOf(f[1], at);
            if (start < 0 || start > at + 3) { words.push({ start: -1, end: -1, universal: f[3], penn: f[4], head: +f[6], relation: f[7] }); continue; }
            at = start + f[1].length;
            words.push({ start, end: at, universal: f[3], penn: f[4], head: +f[6], relation: f[7], text: f[1] });
        }
        return { text, words };
    });
}

const tokenizer = await lib.AutoTokenizer.from_pretrained(PARSER_TOKENIZER);
const models = await loadParserModels(lib, { device: 'cpu' });
const parser = new NeuralParser(lib, tokenizer, models);
const sentences = await treebank('test');

await measure();
await models.network.dispose();
await models.labeler.dispose();

async function measure() {

// Baseline: give every word the tag it has most often in the training set, ignoring context.
const seen = new Map();
for (const { words } of await treebank('train')) {
    for (const { text, universal } of words) {
        if (!text) continue;
        const tags = seen.get(text.toLowerCase()) || {};
        tags[universal] = (tags[universal] || 0) + 1;
        seen.set(text.toLowerCase(), tags);
    }
}
const baseline = (word) => {
    const tags = seen.get(word.toLowerCase());
    return tags ? Object.entries(tags).sort((a, b) => b[1] - a[1])[0][0] : /^\p{Lu}/u.test(word) ? 'PROPN' : 'NOUN';
};

const count = { words: 0, baseline: 0, rulesUniversal: 0, neuralUniversal: 0, rulesPenn: 0, neuralPenn: 0, skipped: 0 };
const links = {};
const errors = { rules: {}, neural: {} };
const bump = (table, key) => { table[key] = (table[key] || 0) + 1; };
for (const { text, words: gold } of sentences) {
    const byStart = new Map(gold.map((g, i) => [`${g.start}:${g.end}`, i]));
    for (const { words } of analyze(text, nlp)) {
        const parsed = await parser.parse(words.map((w) => w.text));
        const index = words.map((w) => byStart.get(`${w.start}:${w.end}`));
        words.forEach((w, i) => {
            const g = gold[index[i]];
            if (g?.universal === 'PUNCT') return;
            if (!g) { count.skipped++; return; }
            count.words++;
            if (baseline(w.text) === g.universal) count.baseline++;
            const penn = parsed[i].tags[0].tag;
            const universal = pennToUniversal(penn, w.text, parsed[i].relation);
            if (w.rule?.universal === g.universal) count.rulesUniversal++; else bump(errors.rules, `${g.universal} as ${w.rule?.universal}`);
            if (universal === g.universal) count.neuralUniversal++; else bump(errors.neural, `${g.universal} as ${universal}`);
            if (w.rule?.penn === g.penn) count.rulesPenn++;
            if (penn === g.penn) count.neuralPenn++;
            // These relations attach the same way in both annotation schemes.
            const head = gold[g.head - 1];
            const kind = { det: 'det', amod: 'amod', obj: 'dobj', nsubj: head?.universal === 'VERB' ? 'nsubj' : null }[g.relation];
            if (!kind) return;
            links[kind] ??= { total: 0, head: 0, both: 0 };
            links[kind].total++;
            if (parsed[i].head >= 0 && index[parsed[i].head] === g.head - 1) {
                links[kind].head++;
                if (parsed[i].relation === kind) links[kind].both++;
            }
        });
    }
}
const percent = (a, b) => `${(100 * a / b).toFixed(1)}%`;
console.log(`${sentences.length} sentences, ${count.words} words (punctuation left out; ${count.skipped} words split differently from the treebank skipped)`);
console.log('Universal tags: most common tag', percent(count.baseline, count.words), ' rules', percent(count.rulesUniversal, count.words), ' neural', percent(count.neuralUniversal, count.words));
console.log('Penn tags:      rules', percent(count.rulesPenn, count.words), ' neural', percent(count.neuralPenn, count.words));
for (const [kind, l] of Object.entries(links)) console.log(`${kind}: head right ${percent(l.head, l.total)}, head and label right ${percent(l.both, l.total)} of ${l.total}`);
for (const [who, table] of Object.entries(errors)) console.log(who, Object.entries(table).sort((a, b) => b[1] - a[1]).slice(0, 14).map((e) => e.join(' ')).join('; '));
}
