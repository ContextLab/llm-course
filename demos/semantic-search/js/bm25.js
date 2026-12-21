/**
 * BM25 ("best matching", version 25): the classic keyword search score.
 *
 *   score(query, document) = sum over the query's words of  idf(word) * saturation(word, document)
 *   idf(word)              = ln(1 + (N - n + 0.5) / (n + 0.5))      N documents, n of them with the word
 *   saturation             = f * (k1 + 1) / (f + k1 * (1 - b + b * length / average length))
 *                            f = how often the word occurs in the document
 *
 * This is the form that Lucene and Elasticsearch use: idf is never negative.
 */

const WORD = /[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*/gu;

/** Lower case without accents, so that "Arni" finds "Árni". */
const normalize = (word) => word.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => ENTITIES[c]);

export class BM25 {
    /**
     * @param {number} k1 how much repeating a word keeps helping (0: not at all)
     * @param {number} b how strongly long documents are marked down (0: not at all, 1: fully)
     */
    constructor(k1 = 1.5, b = 0.75) {
        this.k1 = k1;
        this.b = b;
        this.buildIndex([]);
    }

    /** Words are runs of letters and digits in any alphabet. No stemming, no stop word list. */
    tokenize(text) {
        return (text.match(WORD) || []).map(normalize).filter(Boolean);
    }

    /** Count every word once, so that a search only has to look at documents that contain a query word. */
    buildIndex(documents) {
        this.#start(documents);
        this.#count(0, documents.length);
        this.#finish();
    }

    /** The same, in short steps, so that a page stays responsive while a big collection is counted. */
    async buildInSteps(documents, onProgress = () => {}) {
        this.#start(documents);
        for (let from = 0; from < documents.length; from += 200) {
            this.#count(from, Math.min(from + 200, documents.length));
            onProgress(Math.min(1, (from + 200) / documents.length));
            await new Promise((resolve) => setTimeout(resolve));
        }
        this.#finish();
    }

    #start(documents) {
        this.documents = documents;
        this.tokenizedDocs = [];
        this.docLengths = [];
        this.avgDocLength = 0;
        this.postings = new Map(); // word -> Map(document number -> count)
        this.idf = Object.create(null); // no prototype: "constructor" is a word like any other
    }

    #count(from, to) {
        for (let index = from; index < to; index++) {
            const tokens = this.tokenize(this.documents[index]);
            this.tokenizedDocs.push(tokens);
            this.docLengths.push(tokens.length);
            for (const term of tokens) {
                let counts = this.postings.get(term);
                if (!counts) this.postings.set(term, counts = new Map());
                counts.set(index, (counts.get(index) || 0) + 1);
            }
        }
    }

    #finish() {
        const total = this.documents.length;
        this.avgDocLength = total ? this.docLengths.reduce((a, b) => a + b, 0) / total : 0;
        for (const [term, counts] of this.postings) {
            this.idf[term] = Math.log(1 + (total - counts.size + 0.5) / (counts.size + 0.5));
        }
    }

    /** How much `count` occurrences are worth in a document of this length. Never more than k1 + 1. */
    saturation(count, docLength) {
        if (!count) return 0;
        const lengthFactor = 1 - this.b + this.b * (docLength / this.avgDocLength);
        return (count * (this.k1 + 1)) / (count + this.k1 * lengthFactor);
    }

    /** The BM25 score of one document. */
    calculateScore(queryTokens, docTokens, docLength) {
        let score = 0;
        for (const term of queryTokens) {
            const count = docTokens.reduce((n, token) => n + (token === term), 0);
            score += (this.idf[term] || 0) * this.saturation(count, docLength);
        }
        return score;
    }

    /**
     * Each query word's share of a document's score. The contributions add up to the score.
     * @returns {{term: string, timesInQuery: number, docsWithTerm: number, idf: number, count: number, saturation: number, contribution: number}[]}
     */
    explain(query, index) {
        const timesInQuery = new Map();
        for (const term of this.tokenize(query)) timesInQuery.set(term, (timesInQuery.get(term) || 0) + 1);
        return [...timesInQuery].map(([term, times]) => {
            const idf = this.idf[term] || 0;
            const count = this.postings.get(term)?.get(index) || 0;
            const saturation = this.saturation(count, this.docLengths[index]);
            return { term, timesInQuery: times, docsWithTerm: this.postings.get(term)?.size || 0, idf, count, saturation, contribution: times * idf * saturation };
        });
    }

    /** Documents that contain at least one query word, best first. Ties keep the collection's order. */
    search(query, topK = 10) {
        const queryTokens = this.tokenize(query);
        if (queryTokens.length === 0) return { results: [], time: 0, avgScore: 0, matches: 0 };
        const startTime = performance.now();
        const scores = new Map();
        for (const term of queryTokens) {
            for (const [index, count] of this.postings.get(term) || []) {
                scores.set(index, (scores.get(index) || 0) + this.idf[term] * this.saturation(count, this.docLengths[index]));
            }
        }
        const results = [...scores]
            .sort((a, b) => b[1] - a[1] || a[0] - b[0])
            .slice(0, topK)
            .map(([index, score], _, all) => ({ index, score, document: this.documents[index], normalizedScore: score / all[0][1] }));
        return {
            results,
            time: performance.now() - startTime,
            avgScore: results.length ? results.reduce((sum, r) => sum + r.normalizedScore, 0) / results.length : 0,
            matches: scores.size
        };
    }

    /** The text as safe HTML, with every query word marked. */
    highlightTerms(text, query) {
        const wanted = new Set(this.tokenize(query));
        let html = '', end = 0;
        for (const match of text.matchAll(WORD)) {
            if (!wanted.has(normalize(match[0]))) continue;
            html += `${escapeHtml(text.slice(end, match.index))}<span class="result-highlight">${escapeHtml(match[0])}</span>`;
            end = match.index + match[0].length;
        }
        return html + escapeHtml(text.slice(end));
    }

    getVocabularySize() {
        return this.postings.size;
    }

    /** The rarest words: the ones a match on is worth most. */
    getTopTermsByIDF(topK = 20) {
        return Object.entries(this.idf)
            .sort((a, b) => b[1] - a[1])
            .slice(0, topK)
            .map(([term, idf]) => ({ term, idf }));
    }
}
