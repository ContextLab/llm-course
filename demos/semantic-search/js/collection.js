/** The documents to search, with everything both kinds of search need. No page code in here. */
import { trimArticle } from '../../topic-modeling/data/sample-docs.js';
import { BM25 } from './bm25.js';
import { fuse, rankByMeaning, unit, unpackVectors } from './ranking.js';

/** The articles and their vectors belong to the topic modeling demo; both demos use the same files. */
export const ARTICLES_URL = new URL('../../topic-modeling/data/wikipedia-corpus.json', import.meta.url);
export const VECTORS_URL = new URL('../../topic-modeling/data/embeddings.bin', import.meta.url);
export const QUERY_VECTORS_URL = new URL('../data/query-vectors.json', import.meta.url);

/** @returns {{key: string, title: string, text: string, indexed: string, vector: Float32Array}[]} */
export function prepareArticles(articles, vectorBuffer) {
    const vectors = unpackVectors(vectorBuffer, articles.length);
    return articles.map(({ id, title, text }, i) => {
        const trimmed = trimArticle(text);
        return { key: id, title, text: trimmed, indexed: `${title}\n${trimmed}`, vector: vectors[i] };
    });
}

export function prepareQueryVectors({ vectors }) {
    return new Map(Object.entries(vectors).map(([query, values]) => [query, unit(values)]));
}

export const MAX_OWN = 200;
export const MAX_OWN_LENGTH = 5000;

/** Split pasted text into documents: at blank lines if there are any, otherwise one per line. */
export function splitDocuments(text) {
    const parts = text.replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/).length > 1
        ? text.replace(/\r\n?/g, '\n').split(/\n\s*\n/) : text.split(/[\r\n]+/);
    return parts.map((part) => part.trim()).filter(Boolean);
}

/** The documents that will be used: at most MAX_OWN, each cut at MAX_OWN_LENGTH characters. */
export function parseDocuments(text) {
    return splitDocuments(text).slice(0, MAX_OWN).map((part, i) => {
        const body = [...part].slice(0, MAX_OWN_LENGTH).join('');
        const firstLine = body.split('\n')[0];
        const start = [...firstLine].slice(0, 60).join('');
        return { key: `own-${i}`, title: start.length < firstLine.length ? `${start.replace(/\s+\S*$/, '')}…` : start, text: body, indexed: body, vector: null, own: true };
    });
}

export class Collection {
    constructor(docs) {
        this.docs = docs;
        this.bm25 = new BM25();
        this.indexOf = new Map(docs.map((doc, i) => [doc.key, i]));
    }

    static async build(docs, onProgress) {
        const collection = new Collection(docs);
        await collection.bm25.buildInSteps(docs.map((doc) => doc.indexed), onProgress);
        return collection;
    }

    /**
     * Rank the documents three ways. Without a query vector, only the keyword ranking is made.
     * @param {number} threshold leave out documents whose cosine similarity is lower
     */
    search(query, queryVector, { threshold = -1 } = {}) {
        const keyword = this.bm25.search(query, Infinity).results;
        if (!queryVector) return { keyword, meaning: null, combined: null, all: null };
        const all = rankByMeaning(queryVector, this.docs.map((doc) => doc.vector));
        const meaning = all.filter((r) => r.score >= threshold);
        return { keyword, meaning, combined: fuse([keyword, meaning]), all };
    }
}
