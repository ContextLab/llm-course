/**
 * Latent Dirichlet Allocation, fitted by collapsed Gibbs sampling
 * (Griffiths & Steyvers, 2004). No dependencies.
 *
 * Every word in every document carries a topic label z. A sweep visits each word once,
 * takes its label away, and draws a new one with probability proportional to
 *
 *     (labels of topic k in this document + alpha)
 *   * (times this word has label k anywhere + beta) / (all words with label k + V * beta)
 */

import { buildCorpus, seededRandom, tokenize, tokenSpans } from './text.js';

export class LDAModel {
    constructor({ numTopics = 5, alpha = 0.5, beta = 0.1, iterations = 50,
        removeStopwords = true, useStemming = false, seed } = {}) {
        Object.assign(this, { numTopics, alpha, beta, iterations, removeStopwords, useStemming });
        this.random = seededRandom(seed ?? Math.floor(Math.random() * 2 ** 32));
        this.vocabulary = new Map(); // word -> id
        this.documents = [];         // the words of each document
    }

    get textOptions() {
        return { removeStopwords: this.removeStopwords, useStemming: this.useStemming };
    }

    tokenize(text) { return tokenize(text, this.textOptions); }

    /** Number the distinct words of already tokenized documents. */
    buildVocabulary(documents) {
        this.vocabulary = new Map();
        for (const doc of documents) {
            for (const word of doc) if (!this.vocabulary.has(word)) this.vocabulary.set(word, this.vocabulary.size);
        }
        return this.vocabulary.size;
    }

    /** Use a corpus from buildCorpus(). */
    setCorpus(corpus) {
        this.vocabulary = corpus.vocabulary;
        this.words = corpus.words;
        this.docStart = corpus.docStart;
        this.wordIds = corpus.wordIds;
    }

    /** Give every word a random topic label and count the labels. */
    initializeAssignments() {
        if (!this.wordIds) {
            const ids = this.documents.map((doc) => doc.map((word) => this.vocabulary.get(word)));
            this.wordIds = Int32Array.from(ids.flat());
            this.docStart = new Int32Array(ids.length + 1);
            ids.forEach((doc, d) => { this.docStart[d + 1] = this.docStart[d] + doc.length; });
            this.words = [...this.vocabulary.keys()];
        }
        const K = this.numTopics;
        this.numDocs = this.docStart.length - 1;
        this.z = new Uint8Array(this.wordIds.length);
        this.docTopic = new Int32Array(this.numDocs * K);      // [document * K + topic]
        this.wordTopic = new Int32Array(this.words.length * K); // [word * K + topic]
        this.topicCounts = new Int32Array(K);
        this.weights = new Float64Array(K);
        for (let d = 0; d < this.numDocs; d++) {
            for (let i = this.docStart[d]; i < this.docStart[d + 1]; i++) {
                const topic = Math.floor(this.random() * K);
                this.z[i] = topic;
                this.docTopic[d * K + topic]++;
                this.wordTopic[this.wordIds[i] * K + topic]++;
                this.topicCounts[topic]++;
            }
        }
        this.sweeps = 0;
    }

    /** Redraw the topic label of word i, which is in document d. */
    resample(d, i) {
        const K = this.numTopics;
        const { docTopic, wordTopic, topicCounts, weights, alpha, beta } = this;
        const dRow = d * K;
        const wRow = this.wordIds[i] * K;
        const vBeta = this.words.length * beta;

        const old = this.z[i];
        docTopic[dRow + old]--;
        wordTopic[wRow + old]--;
        topicCounts[old]--;

        let total = 0;
        for (let k = 0; k < K; k++) {
            total += (docTopic[dRow + k] + alpha) * (wordTopic[wRow + k] + beta) / (topicCounts[k] + vBeta);
            weights[k] = total;
        }
        const target = this.random() * total;
        let topic = 0;
        while (topic < K - 1 && weights[topic] <= target) topic++;

        this.z[i] = topic;
        docTopic[dRow + topic]++;
        wordTopic[wRow + topic]++;
        topicCounts[topic]++;
        return topic;
    }

    /** Redraw the label of the wordIdx-th word of a document. */
    sampleTopic(docIdx, wordIdx) {
        return this.resample(docIdx, this.docStart[docIdx] + wordIdx);
    }

    /** One pass over every word of every document. */
    sweep() {
        for (let d = 0; d < this.numDocs; d++) {
            for (let i = this.docStart[d]; i < this.docStart[d + 1]; i++) this.resample(d, i);
        }
        this.sweeps++;
    }

    /** The topic label of every word, one array per document. */
    get topicAssignments() {
        return Array.from({ length: this.numDocs }, (_, d) => Array.from(this.z.subarray(this.docStart[d], this.docStart[d + 1])));
    }

    /** Topic counts for each document, as arrays. */
    get documentTopicCounts() {
        const K = this.numTopics;
        return Array.from({ length: this.numDocs }, (_, d) => Array.from(this.docTopic.subarray(d * K, (d + 1) * K)));
    }

    /** Word counts for each topic, as arrays. */
    get topicWordCounts() {
        const K = this.numTopics;
        return Array.from({ length: K }, (_, k) => Array.from(this.words, (_, w) => this.wordTopic[w * K + k]));
    }

    /** Estimated p(word | topic): counts smoothed by beta. */
    phi(topic) {
        const K = this.numTopics;
        const total = this.topicCounts[topic] + this.words.length * this.beta;
        return Float64Array.from(this.words, (_, w) => (this.wordTopic[w * K + topic] + this.beta) / total);
    }

    /** Estimated p(topic | document) for all documents, [document * K + topic]: counts smoothed by alpha. */
    theta() {
        const K = this.numTopics;
        const out = new Float32Array(this.numDocs * K);
        for (let d = 0; d < this.numDocs; d++) {
            const total = this.docStart[d + 1] - this.docStart[d] + K * this.alpha;
            for (let k = 0; k < K; k++) out[d * K + k] = (this.docTopic[d * K + k] + this.alpha) / total;
        }
        return out;
    }

    getDocumentTopics() {
        const theta = this.theta();
        const K = this.numTopics;
        return Array.from({ length: this.numDocs }, (_, d) => Array.from(theta.subarray(d * K, (d + 1) * K)));
    }

    getTopWords(numWords = 10) {
        return Array.from({ length: this.numTopics }, (_, k) => {
            const phi = this.phi(k);
            return Array.from(phi.keys()).sort((a, b) => phi[b] - phi[a]).slice(0, numWords)
                .map((w) => ({ word: this.words[w], weight: phi[w] }));
        });
    }

    /**
     * exp(-average log p(word | document)) on the documents the model was fitted to.
     * Read it as: predicting the next word is as hard as picking among this many equally likely words.
     */
    calculatePerplexity() {
        const K = this.numTopics;
        const theta = this.theta();
        const vBeta = this.words.length * this.beta;
        let logLikelihood = 0;
        for (let d = 0; d < this.numDocs; d++) {
            for (let i = this.docStart[d]; i < this.docStart[d + 1]; i++) {
                const wRow = this.wordIds[i] * K;
                let p = 0;
                for (let k = 0; k < K; k++) {
                    p += theta[d * K + k] * (this.wordTopic[wRow + k] + this.beta) / (this.topicCounts[k] + vBeta);
                }
                logLikelihood += Math.log(p);
            }
        }
        return Math.exp(-logLikelihood / this.wordIds.length);
    }

    /** Fit to raw texts in one go. The page runs the same steps in a worker, to show them as they happen. */
    async fit(texts) {
        this.setCorpus(buildCorpus(texts, this.textOptions));
        this.documents = texts.map((text) => this.tokenize(text));
        this.initializeAssignments();
        for (let i = 0; i < this.iterations; i++) this.sweep();
        return {
            numTopics: this.numTopics,
            topics: this.getTopWords(30),
            documentTopics: this.getDocumentTopics(),
            vocabulary: this.vocabulary,
            perplexity: this.calculatePerplexity()
        };
    }

    /**
     * Topic mix of a new text, holding the topics themselves fixed. The mix is averaged over
     * the second half of the sweeps, so that one unlucky draw does not decide it.
     * @returns {{theta: number[], spans: object[], known: number}} spans carry the final topic of each known word
     */
    infer(text, iterations = 50) {
        const K = this.numTopics;
        const spans = tokenSpans(text, this.textOptions).filter((s) => this.vocabulary.has(s.term));
        const rows = spans.map((s) => this.vocabulary.get(s.term) * K);
        const counts = new Float64Array(K);
        const vBeta = this.words.length * this.beta;
        const labels = rows.map(() => {
            const topic = Math.floor(this.random() * K);
            counts[topic]++;
            return topic;
        });

        const theta = new Array(K).fill(0);
        const burnIn = Math.floor(iterations / 2);
        const weights = new Float64Array(K);
        for (let iteration = 0; iteration < iterations; iteration++) {
            for (let i = 0; i < rows.length; i++) {
                counts[labels[i]]--;
                let total = 0;
                for (let k = 0; k < K; k++) {
                    total += (counts[k] + this.alpha) * (this.wordTopic[rows[i] + k] + this.beta) / (this.topicCounts[k] + vBeta);
                    weights[k] = total;
                }
                const target = this.random() * total;
                let topic = 0;
                while (topic < K - 1 && weights[topic] <= target) topic++;
                labels[i] = topic;
                counts[topic]++;
            }
            if (iteration >= burnIn) {
                for (let k = 0; k < K; k++) {
                    theta[k] += (counts[k] + this.alpha) / (rows.length + K * this.alpha) / (iterations - burnIn);
                }
            }
        }
        spans.forEach((span, i) => { span.topic = labels[i]; });
        return { theta, spans, known: spans.length };
    }

    /** Topic proportions of a new text. */
    predict(text, iterations = 50) { return this.infer(text, iterations).theta; }
}
