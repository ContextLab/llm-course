/** Splitting text into words, shared by the two methods that work on whole words (TF-IDF and GloVe). */

const SHORT = { "n't": ' not', "'re": ' are', "'m": ' am', "'ll": ' will', "'ve": ' have', "'d": ' would', "'s": '' };

/** Lowercase words and numbers. "Isn't" becomes "is not", because the word list has no "n't". */
export function words(text) {
    const plain = String(text).normalize('NFC').toLowerCase().replace(/[\u2018\u2019]/g, "'")
        .replace(/\bcan't\b/g, 'can not').replace(/\bwon't\b/g, 'will not')
        .replace(/(?<=\p{L})(n't|'(?:re|m|ll|ve|d|s))(?!\p{L})/gu, (ending) => SHORT[ending]);
    return plain.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:[-'.][\p{L}\p{N}]+)*/gu) ?? [];
}

/** Words that both texts contain, in the order of the first. */
export function shared(a, b) {
    const other = new Set(words(b));
    return [...new Set(words(a))].filter((w) => other.has(w));
}
