/**
 * Splitting a sentence into the words a visitor can hide. No model and no page needed.
 *
 * A word is { text, space, blank }: `space` says whether a space comes before it, and
 * `blank` marks a gap the visitor typed as [MASK] or ___, which has no original word.
 */

export const MAX_WORDS = 120;
const BLANK = /(\[mask\]|(?<!\w)_{2,}(?!\w))/i;
/** Runs of punctuation, symbols and emoji (with the invisible characters that join emoji). */
const MARKS = /([\p{P}\p{S}\u200d\ufe0f]+)/u;
const MARKS_ONLY = /^[\p{P}\p{S}\u200d\ufe0f]+$/u;

/** "(yet)." gives "(", "yet", ")."; a single mark inside a word stays: "can't", "co-op", "3.50". */
function splitChunk(chunk) {
    const parts = chunk.split(MARKS).filter(Boolean);
    const pieces = [];
    for (let i = 0; i < parts.length; i++) {
        const inside = i > 0 && i < parts.length - 1 && /^['’.,_&@-]$/.test(parts[i]) && !MARKS_ONLY.test(pieces.at(-1));
        if (inside) pieces.push(pieces.pop() + parts[i] + parts[++i]);
        else pieces.push(parts[i]);
    }
    return pieces;
}

export function parseWords(text) {
    const words = [];
    let space = false;
    text.split(BLANK).forEach((part, i) => {
        if (i % 2) {
            words.push({ text: '[MASK]', space, blank: true });
            space = false;
            return;
        }
        for (const [chunk] of part.matchAll(/\s+|\S+/g)) {
            if (/^\s/.test(chunk)) {
                space = words.length > 0;
                continue;
            }
            for (const piece of splitChunk(chunk)) {
                words.push({ text: piece, space, blank: false });
                space = false;
            }
        }
    });
    return words;
}

export const joinWords = (words) => words.map((w) => (w.space ? ' ' : '') + w.text).join('');

/** Punctuation is not a word: it is left out of "which words mattered" and random hiding. */
export const isPunctuation = (word) => !word.blank && !/[\p{L}\p{N}]/u.test(word.text);

/** After an edit, keep hidden the words that the edit did not touch. */
export function carryHidden(before, after, hidden) {
    const same = (a, b) => a.text === b.text && a.blank === b.blank;
    const shorter = Math.min(before.length, after.length);
    let head = 0;
    while (head < shorter && same(before[head], after[head])) head++;
    let tail = 0;
    while (tail < shorter - head && same(before[before.length - 1 - tail], after[after.length - 1 - tail])) tail++;
    const kept = new Set();
    for (const i of hidden) {
        if (i < head) kept.add(i);
        else if (i >= before.length - tail) kept.add(i + after.length - before.length);
    }
    return kept;
}
