/**
 * Splits text into sentences and words, and tags the words with `compromise`,
 * a JavaScript library that uses a dictionary and hand-written rules.
 * `nlp` is passed in so that this also runs in Node (see tests/test-pos-tagging.mjs).
 */

import { BE, INDEFINITE } from './tagsets.js';

export const MAX_CHARACTERS = 3000;

const ABBREVIATIONS = 'Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|Inc|Ltd|Co|Corp|vs|etc|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec|Gen|Rep|Sen|Gov';
const TOKEN = new RegExp([
    String.raw`(?:https?:\/\/|www\.)[^\s<>"]*[^\s<>".,!?;:)]`,          // web addresses
    String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)+`,                           // email addresses
    String.raw`(?:\p{L}\.){2,}`,                                        // U.S., a.m.
    String.raw`(?<![\p{L}\p{N}])(?:${ABBREVIATIONS})\.`,                // Dr.
    String.raw`\p{N}+(?:[.,:\/-]\p{N}+)*\p{L}*`,                        // 1,000  2.5  3rd
    String.raw`\p{L}[\p{L}\p{M}\p{N}]*(?:['’]\p{L}+)*`,                 // words, contractions still attached
    String.raw`\.{2,}|-{2,}`,
    String.raw`\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*`,
    String.raw`\S`
].join('|'), 'gu');
const CONTRACTION = /^(.+?)(n['’]t|['’](?:s|m|re|ve|ll|d))$/i;
const FUSED = { cannot: 3, gonna: 3, gotta: 3, wanna: 3 }; // where the Penn Treebank splits these

/** True for tokens with no letter, digit or emoji. compromise does not tag these. */
export const isPunctuation = (word) => !/[\p{L}\p{N}\p{Extended_Pictographic}&]/u.test(word);

/** Split text into words the way the Penn Treebank does: "don't" is "do" + "n't". */
export function splitWords(text, offset = 0) {
    const words = [];
    const add = (word, start) => words.push({ text: word, start: offset + start, end: offset + start + word.length });
    for (const { 0: chunk, index } of text.matchAll(TOKEN)) {
        const parts = CONTRACTION.exec(chunk);
        const cut = parts ? parts[1].length : FUSED[chunk.toLowerCase()];
        if (cut) {
            add(chunk.slice(0, cut), index);
            add(chunk.slice(cut), index + cut);
        } else {
            add(chunk, index);
        }
    }
    return words;
}

const POSSESSIVE = /^(my|your|his|her|its|our|their|whose)$/;
const COORDINATING = new Set(['and', 'or', 'but', 'nor', 'yet', '&', 'plus']);

/** Express compromise's labels as a Universal tag. `next` is the following term. */
export function ruleUniversal(term, next) {
    const word = (term.implicit || term.text || '').toLowerCase();
    const has = (...names) => names.some((name) => term.tags.includes(name));
    // compromise files "to" under conjunctions; give it the benefit of the doubt.
    if (word === 'to') return next?.tags.includes('Verb') ? 'PART' : 'ADP';
    if (word === 'not') return 'PART';
    if (has('Pronoun', 'There') || POSSESSIVE.test(word) || INDEFINITE.test(word)) return 'PRON';
    if (has('Verb') && BE.has(word)) return 'AUX';
    if (has('Particle')) return 'ADP'; // the "up" of "give up"
    if (has('Auxiliary', 'Copula', 'Modal')) return 'AUX';
    if (has('Verb')) return 'VERB';
    if (has('Url', 'Email', 'AtMention', 'HashTag')) return 'X';
    if (has('Emoji', 'Emoticon')) return 'SYM';
    if (has('Ordinal')) return 'ADJ';
    if (has('Value')) return 'NUM';
    if (has('ProperNoun', 'Person', 'Place', 'Organization', 'Month', 'WeekDay', 'Holiday')) return 'PROPN';
    if (has('Noun', 'Date')) return 'NOUN';
    if (has('Adjective')) return 'ADJ';
    if (has('Adverb', 'Negative')) return 'ADV';
    if (has('Preposition')) return 'ADP';
    if (has('Conjunction')) return COORDINATING.has(word) ? 'CCONJ' : 'SCONJ';
    if (has('Determiner')) return 'DET';
    if (has('QuestionWord')) return /^(who|whom|whose|what|which)$/.test(word) ? 'PRON' : 'ADV';
    if (has('Expression')) return 'INTJ';
    return 'X';
}

/**
 * Split text into sentences of words, each word carrying compromise's analysis in
 * `rule` ({universal, penn, tags}), or null where compromise gives no tag.
 */
export function analyze(text, nlp) {
    const doc = nlp(text);
    doc.compute('offset');
    doc.compute('penn');
    const parsed = doc.json({ offset: true, terms: { offset: true, penn: true, implicit: true } });
    const sentences = [];
    parsed.forEach((sentence, s) => {
        const start = s === 0 ? 0 : sentence.offset.start;
        const end = s + 1 < parsed.length ? parsed[s + 1].offset.start : text.length;
        const words = splitWords(text.slice(start, end), start);
        if (!words.length) return;
        attachRules(words, sentence.terms || []);
        sentences.push({ start, end, words });
    });
    return sentences;
}

function attachRules(words, terms) {
    // compromise expands "don't" into two terms; the second one has length 0.
    const groups = [];
    terms.forEach((term, i) => {
        const rule = { universal: ruleUniversal(term, terms[i + 1]), penn: term.penn || null, tags: term.tags };
        if (term.offset.length === 0 && groups.length) groups.at(-1).rules.push(rule);
        else groups.push({ start: term.offset.start, end: term.offset.start + term.offset.length, rules: [rule], used: 0 });
    });
    for (const word of words) {
        word.rule = null;
        const group = groups.find((g) => word.start < g.end && word.end > g.start);
        const possessive = /^['’]s?$/i.test(word.text);
        if (!group || (isPunctuation(word.text) && !possessive)) continue;
        if (group.used >= group.rules.length && possessive) {
            if (group.rules[0].tags.includes('Possessive')) word.rule = { universal: 'PART', penn: 'POS', tags: ['Possessive'] };
            continue;
        }
        word.rule = group.rules[Math.min(group.used, group.rules.length - 1)];
        group.used++;
    }
}

/** Names found by compromise, as character spans [{start, end, type}] without overlaps. */
export function ruleEntities(text, nlp) {
    const doc = nlp(text);
    doc.compute('offset');
    const spans = [];
    for (const [method, type] of [['people', 'PER'], ['places', 'LOC'], ['organizations', 'ORG']]) {
        for (const { offset } of doc[method]().json({ offset: true })) {
            const name = text.slice(offset.start, offset.start + offset.length);
            const trimmed = /\p{L}\.\p{L}\.$/u.test(name) ? name : name.replace(/[^\p{L}\p{N}]+$/u, ''); // keep "U.S."
            const span = { start: offset.start, end: offset.start + trimmed.length, type };
            if (!spans.some((other) => span.start < other.end && other.start < span.end)) spans.push(span);
        }
    }
    return spans.sort((a, b) => a.start - b.start);
}
