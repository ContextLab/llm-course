/** Builds the HNSW graph off the main thread and measures it against the exact search. */
import { HNSW } from './hnsw.js';
import { rankByMeaning } from './ranking.js';

export const EF_VALUES = [10, 20, 40, 80, 160];
const GROWTH_EF = 40;

/** Average share of the true top 10 that the graph finds, and the comparisons it needs. */
export function evaluate(graph, vectors, queries, ef) {
    let found = 0, wanted = 0, comparisons = 0;
    for (const query of queries) {
        const exact = new Set(rankByMeaning(query, vectors).slice(0, 10).map((r) => r.index));
        const { results, comparisons: n } = graph.search(query, 10, ef);
        found += results.filter((r) => exact.has(r.index)).length;
        wanted += exact.size;
        comparisons += n;
    }
    return { ef, recall: found / wanted, comparisons: comparisons / queries.length };
}

/** The graph grows one vector at a time, so it can be measured at several sizes on the way. */
export function buildAndMeasure(vectors, queries, onProgress = () => {}) {
    const graph = new HNSW({ m: 8 });
    const sizes = [8, 4, 2, 1].map((part) => Math.floor(vectors.length / part));
    const growth = [];
    vectors.forEach((vector, i) => {
        graph.add(vector);
        if (i % 100 === 99) onProgress((i + 1) / vectors.length);
        if (sizes.includes(i + 1)) growth.push({ size: i + 1, ...evaluate(graph, vectors.slice(0, i + 1), queries, GROWTH_EF) });
    });
    return { graph, growth, tradeoff: EF_VALUES.map((ef) => evaluate(graph, vectors, queries, ef)) };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
    let graph;
    self.onmessage = ({ data }) => {
        if (data.type === 'build') {
            const built = buildAndMeasure(data.vectors, data.queries, (fraction) => self.postMessage({ type: 'progress', fraction }));
            graph = built.graph;
            self.postMessage({ type: 'built', growth: built.growth, tradeoff: built.tradeoff });
        } else if (data.type === 'search') {
            self.postMessage({ type: 'found', id: data.id, ...graph.search(data.vector, 10, data.ef) });
        }
    };
}
