/** Runs the topic models off the main thread and reports each step as it happens. */

import { buildCorpus, tokenSpans } from './text.js';
import { LDAModel } from './lda.js';
import { documentWordMatrix, nearestWords, truncatedSVD } from './lsa.js';
import { classTfidf, hdbscan, nearestNeighbors, normalizeRows, sortBySize, umapProject } from './bertopic.js';
import { classicalMDS, Coherence, effectiveNumber, jensenShannon } from './metrics.js';

export const TOP_WORDS = 30;
const COHERENCE_WORDS = 10;

/** Sweeps worth keeping: every one at first, when everything changes, then fewer and fewer. */
export function checkpointSweeps(total) {
    const marks = [0, 1, 2, 3, 4, 5, 7, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 300, 400, 500];
    return [...marks.filter((s) => s < total), total];
}

const topIndices = (scores, count) => {
    const order = Array.from(scores.keys());
    return order.sort((a, b) => scores[b] - scores[a]).slice(0, count);
};

const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : NaN);

/** Everything the page shows about the model at its current sweep. */
export function ldaSnapshot(model, corpus, coherence) {
    const K = model.numTopics;
    const N = corpus.wordIds.length;
    const phis = Array.from({ length: K }, (_, k) => model.phi(k));
    const topics = phis.map((phi, k) => {
        const top = topIndices(phi, TOP_WORDS);
        // "Distinctive" ranks by Sievert & Shirley's (2014) relevance with lambda = 0.4.
        const relevance = phi.map((p, w) => 0.4 * Math.log(p) + 0.6 * Math.log(p / (corpus.wordCounts[w] / N)));
        const word = (w) => ({ word: corpus.words[w], weight: phi[w] });
        return {
            top: top.map(word),
            distinctive: topIndices(relevance, TOP_WORDS).map(word),
            share: model.topicCounts[k] / N,
            coherence: coherence.of(top.slice(0, COHERENCE_WORDS)),
            effectiveWords: effectiveNumber(phi)
        };
    });
    const theta = model.theta();
    let spread = 0;
    for (let d = 0; d < corpus.numDocs; d++) spread += effectiveNumber(theta.subarray(d * K, (d + 1) * K));
    const distances = phis.map((p) => phis.map((q) => jensenShannon(p, q)));
    return {
        sweep: model.sweeps, topics, theta, z: model.z.slice(), distances, map: classicalMDS(distances),
        perplexity: model.calculatePerplexity(),
        coherence: mean(topics.map((t) => t.coherence)),
        topicsPerDoc: spread / corpus.numDocs,
        wordsPerTopic: mean(topics.map((t) => t.effectiveWords))
    };
}

/** Each LSA dimension's heaviest words at its positive and negative ends. */
export function lsaDimensions(svd, corpus, coherence) {
    return Array.from({ length: svd.rank }, (_, c) => {
        const column = Float64Array.from({ length: corpus.words.length }, (_, w) => svd.words[w * svd.rank + c]);
        const end = (sign) => topIndices(column.map((x) => sign * x), TOP_WORDS).filter((w) => sign * column[w] > 1e-9);
        const positive = end(1), negative = end(-1);
        const word = (w) => ({ word: corpus.words[w], weight: Math.abs(column[w]) });
        return {
            top: positive.map(word), negative: negative.map(word),
            coherence: coherence.of(positive.slice(0, COHERENCE_WORDS)),
            share: svd.singularValues[c] ** 2 / svd.totalSquares
        };
    });
}

/** Turn clusters into topics: class-based TF-IDF words, sizes and mean embeddings. */
export function describeClusters(corpus, clusterLabels, embeddings, coherence) {
    const { labels, sizes } = sortBySize(clusterLabels);
    const scores = sizes.length ? classTfidf(corpus, labels, sizes.length) : [];
    const topics = scores.map((row, g) => {
        const top = topIndices(row, TOP_WORDS).filter((w) => row[w] > 0);
        return {
            top: top.map((w) => ({ word: corpus.words[w], weight: row[w] })),
            size: sizes[g], share: sizes[g] / corpus.numDocs,
            coherence: coherence.of(top.slice(0, COHERENCE_WORDS))
        };
    });
    const centroids = sizes.map(() => new Float64Array(embeddings[0].length));
    labels.forEach((label, d) => { if (label >= 0) embeddings[d].forEach((x, i) => { centroids[label][i] += x; }); });
    normalizeRows(centroids);
    return { labels, topics, centroids };
}

if (typeof WorkerGlobalScope !== 'undefined') {
    const corpora = new Map(); // key -> { corpus, coherence }
    const layouts = new Map(); // key -> { flat, plane }
    const models = {};         // method -> latest fitted model
    let currentRun = 0;

    const post = (message, transfer = []) => self.postMessage(message, transfer);
    /** Let queued messages (such as a stop request) in. */
    const breathe = () => new Promise((resolve) => { setTimeout(resolve, 0); });
    /**
     * Let messages in, and give up if this run was stopped. Call it before replacing a model: the page
     * keeps showing the earlier result after a stop, so questions must still go to the earlier model.
     */
    const checkStop = async (run) => {
        await breathe();
        if (run !== currentRun) throw new Error('stopped');
    };

    const runners = {
        async lda(run, { corpus, coherence }, params) {
            const model = new LDAModel(params);
            model.setCorpus(corpus);
            model.initializeAssignments();
            await checkStop(run);
            models.lda = { model, corpus };
            const marks = new Set(checkpointSweeps(params.iterations));
            const report = () => {
                const checkpoint = ldaSnapshot(model, corpus, coherence);
                post({ type: 'checkpoint', run, checkpoint, total: params.iterations }, [checkpoint.theta.buffer, checkpoint.z.buffer]);
            };
            report();
            let last = performance.now();
            while (model.sweeps < params.iterations) {
                model.sweep();
                const stopping = run !== currentRun;
                if (marks.has(model.sweeps) || stopping) report();
                if (stopping) return;
                if (performance.now() - last > 60) {
                    post({ type: 'progress', run, text: `Sweep ${model.sweeps} of ${params.iterations}`, fraction: model.sweeps / params.iterations });
                    await breathe();
                    last = performance.now();
                }
            }
        },

        async lsa(run, { corpus, coherence }, params) {
            post({ type: 'progress', run, text: 'Factoring the word-by-document matrix…', fraction: null });
            const matrix = documentWordMatrix(corpus, { tfidf: params.tfidf });
            const svd = truncatedSVD(matrix, params.dims);
            const { rank, docs, singularValues, totalSquares } = svd;
            const dimensions = lsaDimensions(svd, corpus, coherence);
            await checkStop(run);
            models.lsa = { svd, corpus, tfidf: params.tfidf };
            post({
                type: 'lsa', run, rank, docs: Float32Array.from(docs), singularValues, dimensions,
                variance: singularValues.reduce((sum, s) => sum + s * s, 0) / totalSquares,
                coherence: mean(dimensions.slice(0, 20).map((d) => d.coherence))
            });
        },

        async bertopic(run, { key, corpus, coherence }, params, embeddings) {
            let layout = layouts.get(key);
            if (!layout) {
                const rows = [];
                for (let d = 0; d < corpus.numDocs; d++) rows.push(Float64Array.from(embeddings.data.subarray(d * embeddings.dims, (d + 1) * embeddings.dims)));
                normalizeRows(rows);
                const step = async (text, fraction) => {
                    post({ type: 'progress', run, text, fraction });
                    await checkStop(run);
                };
                await step('Step 1 of 3: finding the most similar documents for each one…', 0);
                const neighbors = nearestNeighbors(rows, Math.min(15, rows.length - 1));
                await step('Step 2 of 3: laying similar documents near each other (UMAP)…', 0.4);
                const plane = await umapProject(rows, neighbors, {
                    dims: 2, onProgress: async (done) => {
                        await step('Step 2 of 3: laying similar documents near each other (UMAP)…', 0.4 + 0.3 * done);
                    }
                });
                const flat = await umapProject(rows, neighbors, {
                    dims: 5, onProgress: (done) => step('Step 2 of 3: the same again in 5 dimensions, for grouping…', 0.7 + 0.25 * done)
                });
                layout = { rows, plane, flat };
                layouts.set(key, layout);
            }
            post({ type: 'progress', run, text: 'Step 3 of 3: grouping (HDBSCAN) and naming the groups…', fraction: 0.95 });
            const clusterLabels = hdbscan(layout.flat, { minClusterSize: params.minSize, minSamples: Math.min(5, params.minSize), selection: 'leaf' });
            const { labels, topics, centroids } = describeClusters(corpus, clusterLabels, layout.rows, coherence);
            await checkStop(run);
            models.bertopic = { centroids, rows: layout.rows };
            post({
                type: 'bertopic', run, labels, topics, plane: layout.plane,
                outliers: labels.reduce((n, label) => n + (label < 0), 0), coherence: mean(topics.map((t) => t.coherence))
            });
        }
    };

    const nearest = (scores, count) => topIndices(scores, count).map((doc) => ({ doc, similarity: scores[doc] }));

    const answers = {
        /** Topic mix of a new text. */
        lda({ text }) {
            return models.lda.model.infer(text, 100);
        },
        /** Fold a new text into the LSA space, and find the documents pointing the same way. */
        lsa({ text, options }) {
            const { svd, corpus, tfidf } = models.lsa;
            const spans = tokenSpans(text, options).filter((s) => corpus.vocabulary.has(s.term));
            const { rank, words, docs } = svd;
            const counts = new Map();
            for (const { term } of spans) counts.set(term, (counts.get(term) || 0) + 1);
            const weights = [...counts].map(([term, n]) => {
                const w = corpus.vocabulary.get(term);
                return [w, tfidf ? (1 + Math.log(n)) * (Math.log((1 + corpus.numDocs) / (1 + corpus.docFrequency[w])) + 1) : n];
            });
            const length = tfidf ? Math.hypot(...weights.map(([, x]) => x)) || 1 : 1;
            const position = new Float64Array(rank);
            for (const [w, x] of weights) for (let c = 0; c < rank; c++) position[c] += (x / length) * words[w * rank + c];
            const size = Math.hypot(...position) || 1;
            const scores = Float64Array.from({ length: corpus.numDocs }, (_, d) => {
                let dot = 0, square = 0;
                for (let c = 0; c < rank; c++) { const x = docs[d * rank + c]; dot += x * position[c]; square += x * x; }
                return square ? dot / Math.sqrt(square) / size : 0;
            });
            return { position: Array.from(position), known: spans.length, nearest: spans.length ? nearest(scores, 5) : [] };
        },
        neighbors({ word, dims, options }) {
            const { svd, corpus } = models.lsa;
            const term = tokenSpans(word, options)[0]?.term;
            const index = corpus.vocabulary.get(term);
            if (index === undefined) return { found: false, term };
            return {
                found: true, term: corpus.words[index], docs: corpus.docFrequency[index],
                neighbors: nearestWords(svd, index, { dims: Math.min(dims, svd.rank) })
                    .map((n) => ({ word: corpus.words[n.index], similarity: n.similarity, docs: corpus.docFrequency[n.index] }))
            };
        },
        /** Compare a new text's embedding with every topic's average embedding and every document. */
        bertopic({ embedding }) {
            const { centroids, rows } = models.bertopic;
            const [query] = normalizeRows([Float64Array.from(embedding)]);
            const dot = (row) => row.reduce((sum, x, i) => sum + x * query[i], 0);
            return { similarities: centroids.map(dot), nearest: nearest(Float64Array.from(rows, dot), 5) };
        }
    };

    self.onmessage = async ({ data }) => {
        if (data.type === 'corpus') {
            const corpus = buildCorpus(data.texts, data.options);
            // One collection at a time: drop what belonged to others, to keep memory flat.
            for (const key of corpora.keys()) if (!key.startsWith(data.collection + '|')) corpora.delete(key);
            for (const key of layouts.keys()) if (key !== data.collection) layouts.delete(key);
            corpora.set(data.key, { key: data.collection, corpus, coherence: new Coherence(corpus) });
            post({ type: 'corpus', key: data.key, corpus });
        } else if (data.type === 'run') {
            currentRun = data.run;
            try {
                await runners[data.method](data.run, corpora.get(data.key), data.params, data.embeddings);
                post({ type: 'done', run: data.run, stopped: data.run !== currentRun });
            } catch (error) {
                if (error.message === 'stopped') post({ type: 'done', run: data.run, stopped: true });
                else post({ type: 'failed', run: data.run, message: error.message });
            }
        } else if (data.type === 'stop') {
            currentRun = -1;
        } else if (data.type === 'ask') {
            try {
                post({ type: 'answer', id: data.id, answer: answers[data.about](data) });
            } catch (error) {
                post({ type: 'answer', id: data.id, error: error.message });
            }
        }
    };
}
