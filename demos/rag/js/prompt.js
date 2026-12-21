/** Building the prompt, and tracing an answer back to the passages. */
import { sentenceSpans } from './chunking.js';
import { terms } from './search.js';

/** The "augment" step: instruction, retrieved passages, then the question. Without passages it is only the question. */
export function buildPrompt(question, passages, instruction) {
    if (!passages.length) return question;
    const context = passages.map((text) => text.replace(/\s+/g, ' ').trim()).join('\n');
    return `${instruction.trim()}\nContext: ${context}\nQuestion: ${question}\nAnswer:`.trim();
}

/**
 * Drop passages from the end of the list until the prompt fits; shorten the first one if it does not fit alone.
 * @param {(text: string) => number} countTokens
 * @returns {{prompt: string, tokens: number, used: number, shortened: boolean, passage?: string}} `passage` is the shortened one
 */
export function fitPrompt(question, passages, instruction, limit, countTokens) {
    for (let used = passages.length; used >= 1; used--) {
        const prompt = buildPrompt(question, passages.slice(0, used), instruction);
        const tokens = countTokens(prompt);
        if (tokens <= limit) return { prompt, tokens, used, shortened: false };
    }
    // Whole characters, because an emoji has a string length of 2: counting those would never shorten the text.
    let characters = Array.from(passages[0] || '');
    while (characters.length > 40) {
        characters = characters.slice(0, Math.floor(characters.length * 0.8));
        const prompt = buildPrompt(question, [characters.join('')], instruction);
        const tokens = countTokens(prompt);
        if (tokens <= limit) return { prompt, tokens, used: 1, shortened: true, passage: characters.join('') };
    }
    const prompt = buildPrompt(question, [], instruction);
    return { prompt, tokens: countTokens(prompt), used: 0, shortened: false };
}

const NUMBERS = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12', twice: '2', once: '1' };

/** "Costs" and "cost", or "seven" and "7", count as the same word when tracing an answer. */
export function normalizeTerm(term) {
    term = term.replace(/'s$/, '');
    if (NUMBERS[term]) return NUMBERS[term];
    return /^\p{L}{4,}$/u.test(term) ? term.replace(/([^s])s$/, '$1') : term;
}

const termSet = (text) => new Set(terms(text).map(normalizeTerm));

/**
 * For each sentence of the answer: the passage sentence that shares the most words with it, and the words
 * that are in no passage at all. This compares words only. It does not check that the sentence is true.
 */
export function traceAnswer(answer, passages) {
    const candidates = passages.flatMap((text, passage) => sentenceSpans(text).map(([start, end]) => {
        const sentence = text.slice(start, end);
        return { passage, sentence, words: termSet(sentence) };
    }));
    const everywhere = new Set(candidates.flatMap(({ words }) => [...words]));
    return sentenceSpans(answer).map(([start, end]) => {
        const text = answer.slice(start, end);
        const words = [...termSet(text)];
        let best = null;
        for (const candidate of candidates) {
            const shared = words.filter((word) => candidate.words.has(word));
            // On a tie prefer the shorter sentence: it is the closer match.
            if (shared.length && (!best || shared.length > best.shared.length
                || (shared.length === best.shared.length && candidate.words.size < best.size))) {
                best = { passage: candidate.passage, sentence: candidate.sentence, shared, size: candidate.words.size };
            }
        }
        return { text, words, best, missing: words.filter((word) => !everywhere.has(word)) };
    });
}
