/**
 * The real tokenizers this page compares, and a plain description of what they return:
 * which piece of text each token stands for, down to the byte when it is part of a character.
 */
import { CHAR_TO_BYTE } from './bpe.js';

/** `bytes` tokenizers build tokens out of UTF-8 bytes, so they can write any text at all. */
export const TOKENIZERS = [
    { key: 'gpt2', name: 'GPT-2', model: 'Xenova/gpt2', method: 'BPE', maker: 'OpenAI', year: 2019, megabytes: 2.1, bytes: true, start: true },
    { key: 'bert', name: 'BERT', model: 'Xenova/bert-base-uncased', method: 'WordPiece', maker: 'Google', year: 2018, megabytes: 0.7, bytes: false, start: true },
    { key: 't5', name: 'T5', model: 'Xenova/t5-small', method: 'SentencePiece (unigram)', maker: 'Google', year: 2019, megabytes: 2.4, bytes: false, start: true },
    { key: 'gpt4o', name: 'GPT-4o', model: 'Xenova/gpt-4o', method: 'BPE', maker: 'OpenAI', year: 2024, megabytes: 9.7, bytes: true, start: false },
    { key: 'qwen3', name: 'Qwen3', model: 'onnx-community/Qwen3-0.6B-ONNX', method: 'BPE', maker: 'Alibaba', year: 2025, megabytes: 9.1, bytes: true, start: false }
];

const utf8 = new TextDecoder('utf-8', { ignoreBOM: true }); // keep U+FEFF, which has its own token
const sequenceLength = (lead) => (lead >= 0xf0 ? 4 : lead >= 0xe0 ? 3 : lead >= 0xc0 ? 2 : 1);

/** Make characters that would be invisible visible: spaces, line breaks, tabs, joiners. */
export const showSpaces = (text) => (/^\p{Cf}+$/u.test(text) ? showCodes(text) : text
    .replace(/ /g, '␣').replace(/\r?\n/g, '↵').replace(/\t/g, '⇥').replace(/\p{Cc}+/gu, showCodes));
const showCodes = (text) => Array.from(text, (c) => `⟨U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}⟩`).join('');
export const toHex = (bytes) => bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

/**
 * Split byte tokens into whole characters and parts of characters.
 * @param {string[]} tokens raw entries, e.g. ['ðŁ', '¤', 'ĸ']
 * @returns {Array<Array<{text: string}|{bytes: number[], of: string, size: number}>>} per token
 */
export function splitIntoCharacters(tokens) {
    const owner = [];
    const bytes = [];
    tokens.forEach((token, t) => { for (const char of token) { bytes.push(CHAR_TO_BYTE.get(char)); owner.push(t); } });
    const parts = tokens.map(() => []);
    const addText = (t, text) => {
        const last = parts[t].at(-1);
        if (last && 'text' in last) last.text += text;
        else parts[t].push({ text });
    };
    for (let i = 0; i < bytes.length;) {
        const size = Math.min(sequenceLength(bytes[i]), bytes.length - i);
        const char = utf8.decode(Uint8Array.from(bytes.slice(i, i + size)));
        const whole = !char.includes('\ufffd') || (size === 3 && char === '\ufffd'); // U+FFFD itself is 3 bytes long
        if (owner[i] === owner[i + size - 1] && whole) {
            addText(owner[i], char);
        } else {
            for (let j = i; j < i + size; j++) {
                const last = parts[owner[j]].at(-1);
                if (last?.start === i) last.bytes.push(bytes[j]);
                else parts[owner[j]].push({ bytes: [bytes[j]], of: char, size, start: i });
            }
        }
        i += size;
    }
    return parts;
}

/** A tokenizer that has been downloaded, with everything the page needs to ask it. */
export class LoadedTokenizer {
    #entries = null;

    /**
     * @param {object} info an entry of TOKENIZERS
     * @param {object} engine the @huggingface/tokenizers Tokenizer
     */
    constructor(info, engine) {
        this.info = info;
        this.engine = engine;
        this.added = engine.get_added_tokens_decoder();
        this.vocabulary = engine.get_vocab(); // Map: entry -> ID
        this.vocabulary.delete(undefined); // IDs that were never assigned (GPT-4o has one)
        this.unknownId = engine.model.unk_token_id ?? null;
        if (info.bytes) this.unknownId = null; // GPT-2 lists one, but every byte has a token
    }

    /** The merges in the order they were learned (BPE tokenizers only). */
    get merges() { return this.engine.model.merges; }

    /** Text -> tokens. `special` adds the markers that the model expects around a text. */
    encode(text, { special = false } = {}) {
        if (!text && !special) return [];
        const { ids, tokens } = this.engine.encode(text, { add_special_tokens: special });
        const pieces = ids.map((id, i) => this.#describe(id, tokens[i]));
        if (this.info.bytes) {
            // Characters can be spread over several tokens, so look at whole runs of them.
            for (let i = 0; i < pieces.length; i++) {
                let end = i;
                while (end < pieces.length && pieces[end].kind === 'text') end++;
                splitIntoCharacters(pieces.slice(i, end).map((p) => p.raw)).forEach((parts, j) => { pieces[i + j].parts = parts; });
                i = end;
            }
        }
        return pieces;
    }

    #describe(id, raw) {
        if (id === this.unknownId) return { id, raw, kind: 'unknown', parts: [{ text: raw }] };
        if (this.added.get(id)?.special) return { id, raw, kind: 'special', parts: [{ text: raw }] };
        // Entries that were added by hand (such as Qwen's <think>) are plain text, not byte codes.
        if (this.added.has(id)) return { id, raw, kind: 'added', parts: [{ text: raw }] };
        return { id, raw, kind: 'text', parts: [{ text: raw.replace(/▁/g, ' ') }] };
    }

    /** Tokens -> text, as the model's own software does it. */
    decode(pieces) {
        return pieces.length ? this.engine.decode(pieces.map((p) => p.id), { clean_up_tokenization_spaces: this.info.bytes ? false : null }) : '';
    }

    /** Every vocabulary entry with a readable form and a type, in ID order (made on first use). */
    get entries() {
        if (!this.#entries) {
            const joins = this.info.key === 'bert';
            this.#entries = [...this.vocabulary].map(([raw, id]) => {
                const special = this.added.has(id);
                const parts = this.info.bytes && !special ? splitIntoCharacters([raw])[0] : [{ text: raw.replace(/▁/g, ' ') }];
                const text = readable({ parts });
                let type;
                if (special) type = 'special';
                else if (/^\[unused\d+\]$/.test(raw)) type = 'placeholder';
                else if (parts.some((p) => p.bytes)) type = 'fragment';
                else if (joins) type = raw.startsWith('##') ? 'inside' : 'start';
                else type = text.startsWith('␣') ? 'start' : 'inside';
                return { id, raw, text, type, length: special ? raw.length : Array.from(raw.startsWith('##') && raw.length > 2 ? raw.slice(2) : text).length };
            }).sort((a, b) => a.id - b.id);
        }
        return this.#entries;
    }

    /** @param {{query?: string, type?: string, order?: 'id'|'longest'}} filter */
    search({ query = '', type = 'all', order = 'id' } = {}) {
        const wanted = showSpaces(query).toLowerCase();
        const matches = this.entries.filter((e) => (type === 'all' || e.type === type)
            && (!wanted || e.text.toLowerCase().includes(wanted) || e.raw.toLowerCase().includes(wanted) || String(e.id) === query.trim()));
        const bare = (e) => e.text.replace(/^(␣|##)/, '').toLowerCase();
        const closeness = (e) => (e.text.toLowerCase() === wanted ? 0 : bare(e) === wanted ? 1 : String(e.id) === wanted ? 2 : 3);
        if (order === 'longest') matches.sort((a, b) => b.length - a.length);
        else if (wanted) matches.sort((a, b) => closeness(a) - closeness(b));
        return matches;
    }
}

/** A token as readable text: ␣ for a space, ⟨F0 9F⟩ for bytes that are only part of a character. */
export const readable = (piece) => piece.parts.map((p) => (p.bytes ? `⟨${toHex(p.bytes)}⟩` : showSpaces(p.text))).join('');

const loading = new Map();
/** Download a tokenizer once; later calls return the same one. */
export function load(key) {
    if (!loading.has(key)) {
        const info = TOKENIZERS.find((t) => t.key === key);
        const promise = import('../../shared/js/model-loader.js')
            .then(({ loadTokenizer }) => loadTokenizer(info.model))
            .then((tokenizer) => new LoadedTokenizer(info, tokenizer._tokenizer));
        promise.catch(() => loading.delete(key)); // so that trying again really tries again
        loading.set(key, promise);
    }
    return loading.get(key);
}

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
export const countCharacters = (text) => [...graphemes.segment(text)].length;
export const countWords = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);
/** The start of a text, without cutting a character such as 🍕 (two UTF-16 units) in half. */
export const firstCharacters = (text, most) => (text.length > most ? text.slice(0, most).replace(/[\ud800-\udbff]$/, '') : text);
