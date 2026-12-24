/**
 * Byte-pair encoding, written out so that every step can be shown.
 *
 *  - Training:  start from single characters and keep joining the best pair (learn merges).
 *  - Encoding:  cut new text by replaying merges that were already learned (GPT-2's 50,000).
 *
 * No DOM in here, so tests/test-tokenization.mjs can run it against the real GPT-2 tokenizer.
 */

/** How GPT-2 cuts text into chunks before any merging. Merges never cross these cuts. */
const GPT2_CHUNKS = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;
const END_OF_TEXT = '<|endoftext|>';

/**
 * GPT-2 writes each of the 256 byte values as one printable character: visible Latin
 * characters stand for themselves and the rest move up to U+0100 and beyond, which is
 * why a space (byte 32) is written Ġ and a line break (byte 10) is written Ċ.
 */
export const BYTE_TO_CHAR = (() => {
    const visible = (b) => (b >= 33 && b <= 126) || (b >= 161 && b <= 172) || (b >= 174 && b <= 255);
    let moved = 0;
    return Array.from({ length: 256 }, (_, b) => String.fromCharCode(visible(b) ? b : 256 + moved++));
})();
export const CHAR_TO_BYTE = new Map(BYTE_TO_CHAR.map((char, byte) => [char, byte]));

const utf8 = new TextEncoder();
export const toByteChars = (text) => Array.from(utf8.encode(text), (byte) => BYTE_TO_CHAR[byte]);

/* ---------- One round of merging, shared by training and encoding ---------- */

/** A piece remembers what it was built from, so that the page can draw how it came about. */
const leaf = (text) => ({ text });
const join = (left, right, text = left.text + right.text) => ({ text, left, right });

/** Join every non-overlapping occurrence of the pair (a, b), scanning left to right. */
export function mergePair(pieces, a, b, joinedText) {
    const out = [];
    for (let i = 0; i < pieces.length; i++) {
        if (i + 1 < pieces.length && pieces[i].text === a && pieces[i + 1].text === b) {
            out.push(join(pieces[i], pieces[i + 1], joinedText));
            i++;
        } else {
            out.push(pieces[i]);
        }
    }
    return out;
}

const pairKey = (a, b) => `${a}\u0000${b}`;

/* ---------- Training ---------- */

/** WordPiece marks pieces that continue a word with ##; joining drops the second mark. */
const joinedText = (a, b, rule) => (rule === 'wordpiece' && b.startsWith('##') ? a + b.slice(2) : a + b);

function trainingWords(text, rule) {
    const tidy = text.trim().replace(/\s+/g, ' ');
    return (rule === 'wordpiece' ? tidy.match(/[\p{L}\p{N}\p{M}]+|[^\s\p{L}\p{N}\p{M}]/gu) : tidy.match(GPT2_CHUNKS)) || [];
}

const firstPieces = (word, rule) => Array.from(word, (char, i) => leaf(rule === 'wordpiece' && i ? `##${char}` : char));

/**
 * Count neighbouring pairs over all words, best first. BPE's rule is the count itself;
 * WordPiece's is count(xy) / (count(x) · count(y)). Equal pairs keep the order in which
 * they first appear in the text.
 */
export function rankPairs(words, rule = 'bpe') {
    const pairs = new Map();
    const single = new Map();
    for (const { pieces, count } of words) {
        for (let i = 0; i < pieces.length; i++) {
            const a = pieces[i].text;
            single.set(a, (single.get(a) || 0) + count);
            if (i + 1 === pieces.length) continue;
            const b = pieces[i + 1].text;
            const key = pairKey(a, b);
            if (!pairs.has(key)) pairs.set(key, { a, b, count: 0 });
            pairs.get(key).count += count;
        }
    }
    const list = [...pairs.values()];
    for (const pair of list) {
        pair.joined = joinedText(pair.a, pair.b, rule);
        pair.score = rule === 'wordpiece' ? pair.count / (single.get(pair.a) * single.get(pair.b)) : pair.count;
    }
    return list.sort((x, y) => y.score - x.score); // sort() is stable
}

/** Learns merges from a text, one per step(), and can go back(). */
export class Trainer {
    constructor(text, rule = 'bpe') {
        this.rule = rule;
        const counts = new Map();
        for (const word of trainingWords(text, rule)) counts.set(word, (counts.get(word) || 0) + 1);
        this.words = [...counts].map(([word, count]) => ({ word, count, pieces: firstPieces(word, rule) }));
        this.alphabet = new Set(this.words.flatMap(({ pieces }) => pieces.map((p) => p.text)));
        this.merges = [];
        this.earlier = [];
        this.#rank();
    }

    #rank() {
        // A pair seen once is a coincidence, not a pattern, so learning stops when only those are left.
        this.pairs = rankPairs(this.words, this.rule).filter((pair) => pair.count > 1);
    }

    /** The pair that the next step will merge, or null when there is nothing left to learn. */
    get best() { return this.pairs[0] || null; }
    get tied() { return this.pairs.filter((pair) => pair.score === this.best.score).length; }
    get vocabulary() { return new Set([...this.alphabet, ...this.merges.map((m) => m.joined)]); }
    get tokenCount() { return this.words.reduce((sum, w) => sum + w.count * w.pieces.length, 0); }

    step() {
        const pair = this.best;
        if (!pair) return null;
        this.earlier.push(this.words);
        this.words = this.words.map((w) => ({ ...w, pieces: mergePair(w.pieces, pair.a, pair.b, pair.joined) }));
        this.merges.push(pair);
        this.#rank();
        return pair;
    }

    back() {
        if (!this.earlier.length) return;
        this.words = this.earlier.pop();
        this.merges.pop();
        this.#rank();
    }

    /**
     * Cut new text with what has been learned so far. A piece is unknown when it holds a
     * character that never occurred in the training text.
     */
    encode(text) {
        if (this.rule === 'wordpiece') return this.#encodeWordPiece(text);
        const vocabulary = this.vocabulary;
        return trainingWords(text, this.rule).flatMap((word) => {
            let pieces = firstPieces(word, this.rule);
            for (const { a, b, joined } of this.merges) pieces = mergePair(pieces, a, b, joined);
            return pieces.map(({ text: t }) => ({ text: t, unknown: !vocabulary.has(t) }));
        });
    }

    /** WordPiece forgets its merges: it takes the longest vocabulary entry that fits, over and over. */
    #encodeWordPiece(text) {
        const vocabulary = this.vocabulary;
        return trainingWords(text, this.rule).flatMap((word) => {
            const chars = Array.from(word);
            const out = [];
            for (let start = 0; start < chars.length;) {
                let end = chars.length;
                const entry = () => (start ? '##' : '') + chars.slice(start, end).join('');
                while (end > start && !vocabulary.has(entry())) end--;
                if (end === start) return [{ text: '[UNK]', unknown: true }]; // the whole word is given up
                out.push({ text: entry(), unknown: false });
                start = end;
            }
            return out;
        });
    }
}

/* ---------- Encoding with merges that were learned elsewhere ---------- */

/** @param {[string, string][]} merges in the order in which they were learned */
export const rankMerges = (merges) => new Map(merges.map(([a, b], i) => [pairKey(a, b), i + 1]));

/** Applies GPT-2's merges to a text, one per step(), earliest-learned pair first. */
export class Encoder {
    /** @param {Map} ranks from rankMerges() */
    constructor(text, ranks) {
        this.ranks = ranks;
        this.chunks = text.split(/(<\|endoftext\|>)/).flatMap((part) => (part === END_OF_TEXT
            ? [{ word: part, pieces: [leaf(part)] }]
            : (part.match(GPT2_CHUNKS) || []).map((word) => ({ word, pieces: toByteChars(word).map(leaf) }))));
        this.merges = [];
        this.earlier = [];
        this.#rank();
    }

    #rank() {
        const seen = new Map();
        for (const { pieces } of this.chunks) {
            for (let i = 0; i + 1 < pieces.length; i++) {
                const a = pieces[i].text, b = pieces[i + 1].text;
                const key = pairKey(a, b);
                if (!seen.has(key)) seen.set(key, { a, b, joined: a + b, count: 0, rank: this.ranks.get(key) ?? null });
                seen.get(key).count++;
            }
        }
        this.pairs = [...seen.values()].sort((x, y) => (x.rank ?? Infinity) - (y.rank ?? Infinity));
    }

    /** The next merge: of all neighbouring pairs that GPT-2 ever learned, the one it learned first. */
    get best() { return this.pairs[0]?.rank ? this.pairs[0] : null; }
    get tokens() { return this.chunks.flatMap(({ pieces }) => pieces.map((p) => p.text)); }
    get tokenCount() { return this.tokens.length; }

    step() {
        const pair = this.best;
        if (!pair) return null;
        this.earlier.push(this.chunks);
        this.chunks = this.chunks.map((c) => ({ ...c, pieces: mergePair(c.pieces, pair.a, pair.b) }));
        this.merges.push(pair);
        this.#rank();
        return pair;
    }

    back() {
        if (!this.earlier.length) return;
        this.chunks = this.earlier.pop();
        this.merges.pop();
        this.#rank();
    }
}
