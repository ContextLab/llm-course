/**
 * Splitting documents into chunks. No page or model code here, so the tests run these exact functions.
 * Every chunk records where it sits in the document: {text, start, end, startWord, endWord, wordCount}.
 */

/** MiniLM reads at most 512 tokens. 320 English words stay below that. */
export const MAX_CHUNK_WORDS = 320;

// Chinese, Japanese and Thai have no spaces, so two characters count as one word there.
// Very long unbroken strings (web addresses, encoded data) are cut every 40 characters.
const NO_SPACES = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}';
const WORD = new RegExp(`[${NO_SPACES}]{1,2}|[^\\s${NO_SPACES}]{1,40}`, 'gu');

/** Positions of the words in a text: [[start, end], ...]. */
export function wordSpans(text) {
    return Array.from(text.matchAll(WORD), (match) => [match.index, match.index + match[0].length]);
}

function makeChunk(text, words, from, to, extra) {
    const start = words[from][0];
    const end = words[to - 1][1];
    return { text: text.slice(start, end), start, end, startWord: from, endWord: to, wordCount: to - from, ...extra };
}

/**
 * Chunks of `size` words; each one repeats the last `overlap` words of the one before.
 *
 * The window must move forward by at least one word each time. With an overlap as large as
 * the chunk, the step `size - overlap` is zero, and a loop with that step makes the same chunk
 * forever until the browser tab runs out of memory. So the overlap is limited to `size - 1`.
 */
export function fixedSizeChunking(text, size = 80, overlap = 20) {
    size = Math.floor(size);
    overlap = Math.floor(overlap);
    if (!(size >= 1) || !(overlap >= 0)) {
        throw new RangeError('The chunk size must be at least 1 word and the overlap at least 0.');
    }
    const step = size - Math.min(overlap, size - 1);
    const words = wordSpans(text);
    const chunks = [];
    for (let from = 0; from < words.length; from += step) {
        const to = Math.min(from + size, words.length);
        chunks.push(makeChunk(text, words, from, to));
        if (to === words.length) break; // a further window would only repeat the end of this one
    }
    return chunks;
}

const ABBREVIATION = /(?:^|[\s("'“])(?:\p{Lu}|(?:\p{L}\.)+\p{L}|Dr|Mr|Mrs|Ms|Prof|St|Mt|Jr|Sr|Inc|Ltd|Co|No|vs|etc|al|approx|e\.g|i\.e)\.$/u;

/** Positions of the sentences: [[start, end], ...]. Text after the last full stop is kept. */
export function sentenceSpans(text) {
    const spans = [];
    let start = 0;
    const add = (end) => {
        const raw = text.slice(start, end);
        const from = start + raw.length - raw.trimStart().length;
        const to = start + raw.trimEnd().length;
        if (to > from) spans.push([from, to]);
        start = end;
    };
    for (const match of text.matchAll(/[.!?]+["'”’)\]]*|[。！？]+|\n\s*\n/gu)) {
        const end = match.index + match[0].length;
        // Checked here because a look-ahead in the pattern takes minutes on a very long run of "!!!!".
        if (/[.!?]/.test(match[0][0]) && !/\s/.test(text[end] ?? '')) continue;
        const next = text.slice(end, end + 20).trimStart();
        if (match[0].startsWith('.') && (/^\p{Ll}/u.test(next) || ABBREVIATION.test(text.slice(Math.max(start, end - 20), end)))) continue;
        add(end);
    }
    add(text.length);
    return spans;
}

/** Chunks made of whole sentences. */
export function sentenceChunking(text, maxSentences = 3) {
    maxSentences = Math.floor(maxSentences);
    if (!(maxSentences >= 1)) throw new RangeError('Each chunk needs at least 1 sentence.');
    const sentences = sentenceSpans(text);
    const chunks = [];
    for (let i = 0; i < sentences.length; i += maxSentences) {
        const group = sentences.slice(i, i + maxSentences);
        chunks.push(...limit(text, group[0][0], group.at(-1)[1], { sentenceStart: i, sentenceEnd: i + group.length, sentenceCount: group.length }));
    }
    return chunks;
}

/** One chunk for each paragraph (paragraphs are separated by an empty line). */
export function paragraphChunking(text) {
    const chunks = [];
    let index = 0;
    let start = 0;
    const add = (end) => {
        if (text.slice(start, end).trim()) chunks.push(...limit(text, start, end, { paragraphIndex: index++ }));
    };
    for (const gap of text.matchAll(/\r?\n[^\S\n]*\r?\n\s*/g)) {
        add(gap.index);
        start = gap.index + gap[0].length;
    }
    add(text.length);
    return chunks;
}

/** A piece of the document as one chunk, or as several if it is too long for the embedding model. */
function limit(text, start, end, extra) {
    const raw = text.slice(start, end);
    const from = start + raw.length - raw.trimStart().length;
    const piece = raw.trim();
    const words = wordSpans(piece);
    if (words.length <= MAX_CHUNK_WORDS) {
        return [{ text: piece, start: from, end: from + piece.length, wordCount: words.length, ...extra }];
    }
    return fixedSizeChunking(piece, MAX_CHUNK_WORDS, 0)
        .map((chunk) => ({ text: chunk.text, start: from + chunk.start, end: from + chunk.end, wordCount: chunk.wordCount, ...extra }));
}

/**
 * Split every document with one setting.
 * @param {{id: string, title: string, content: string}[]} documents
 * @param {{strategy: 'fixed'|'sentence'|'paragraph', size?: number, overlap?: number, sentences?: number}} setting
 */
export function chunkDocuments(documents, { strategy, size, overlap, sentences }) {
    return documents.flatMap((doc) => {
        const chunks = strategy === 'sentence' ? sentenceChunking(doc.content, sentences)
            : strategy === 'paragraph' ? paragraphChunking(doc.content)
                : fixedSizeChunking(doc.content, size, overlap);
        return chunks.map((chunk, index) => ({ ...chunk, doc, index }));
    }).map((chunk, id) => ({ ...chunk, id }));
}

/** Number of chunks and their shortest, average and longest length; null when there are none. */
export function chunkingStats(chunks) {
    if (!chunks.length) return null;
    let min = Infinity, max = 0, sum = 0;
    for (const { wordCount } of chunks) {
        min = Math.min(min, wordCount);
        max = Math.max(max, wordCount);
        sum += wordCount;
    }
    return { totalChunks: chunks.length, avgChunkLength: sum / chunks.length, minChunkLength: min, maxChunkLength: max };
}
