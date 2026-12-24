/** Turning pasted text and opened files into documents, with a limit that keeps the page quick. */
import { wordSpans } from './chunking.js';

export const MAX_WORDS = 20000;
export const MAX_FILE_BYTES = 5e6;

/** A JSON file must hold a list of {title, content}; anything else is read as plain text. */
export function readFileText(name, text) {
    if (!/\.json$/i.test(name)) return [{ title: name, content: text }];
    let data;
    try { data = JSON.parse(text); } catch { throw new Error(`${name} is not valid JSON.`); }
    const list = (Array.isArray(data) ? data : [data]).filter((item) => typeof item?.content === 'string');
    if (!list.length) throw new Error(`${name} needs a list of objects with "title" and "content".`);
    return list.map((item, i) => ({ title: String(item.title || `${name}, part ${i + 1}`), content: item.content }));
}

/**
 * Keep documents with words in them, up to MAX_WORDS in total.
 * @returns {{documents: object[], words: number, cut: boolean}}
 */
export function prepareDocuments(items, maxWords = MAX_WORDS) {
    const documents = [];
    let words = 0, cut = false;
    for (const { title, content } of items) {
        const text = content.replace(/\r\n?/g, '\n').replace(/\0/g, '').trim();
        const spans = wordSpans(text);
        if (!spans.length) continue;
        const room = maxWords - words;
        if (room <= 0) { cut = true; break; }
        const kept = spans.length > room ? text.slice(0, spans[room - 1][1]) : text;
        cut ||= spans.length > room;
        words += Math.min(spans.length, room);
        documents.push({ id: `own-${documents.length}`, title: title.slice(0, 120), source: 'Your own text', content: kept });
    }
    return { documents, words, cut };
}
