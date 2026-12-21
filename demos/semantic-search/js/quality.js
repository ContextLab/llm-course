/** Scores for the labeled queries. No page code in here. */
import { precisionAtK, reciprocalRank } from './ranking.js';

export const ENGINES = ['keyword', 'meaning', 'combined'];

/**
 * How well the three engines do on one judged query.
 * @param {{keyword: object[], meaning: object[], combined: object[]}} rankings from Collection.search
 * @param {Set<number>} relevant document numbers
 */
export function judge(rankings, relevant, k) {
    return Object.fromEntries(ENGINES.map((engine) => {
        const indices = rankings[engine].slice(0, 100).map((r) => r.index);
        const place = indices.findIndex((i) => relevant.has(i));
        return [engine, {
            place: place < 0 ? null : place + 1,
            reciprocalRank: reciprocalRank(indices, relevant),
            precision: precisionAtK(indices, relevant, k),
            returned: Math.min(k, indices.length)
        }];
    }));
}

/** Mean of each measure over rows made by judge(). */
export function average(rows) {
    return Object.fromEntries(ENGINES.map((engine) => [engine, Object.fromEntries(
        ['reciprocalRank', 'precision'].map((measure) => [measure, rows.reduce((sum, row) => sum + row[engine][measure], 0) / rows.length])
    )]));
}

/** How often combining beats both engines, and how often it is worse than the better one. */
export function fusionEffect(rows) {
    const place = (cell) => cell.place ?? Infinity;
    const best = (row) => Math.min(place(row.keyword), place(row.meaning));
    return {
        better: rows.filter((row) => place(row.combined) < best(row)).length,
        worse: rows.filter((row) => place(row.combined) > best(row)).length
    };
}

/**
 * Could the difference between two engines be luck? Draw as many queries at random from these, with
 * repeats, 2,000 times, and see how much the difference in MRR moves (a paired bootstrap).
 * @returns {{difference: number, low: number, high: number}} the middle 95% of the draws
 */
export function mrrDifference(rows, a, b, draws = 2000) {
    const differences = rows.map((row) => row[a].reciprocalRank - row[b].reciprocalRank);
    const mean = (values) => values.reduce((sum, x) => sum + x, 0) / values.length;
    let seed = 1; // always the same draws, so that the numbers do not flicker
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const means = Array.from({ length: draws }, () => mean(differences.map(() => differences[Math.floor(random() * differences.length)]))).sort((x, y) => x - y);
    return { difference: mean(differences), low: means[Math.floor(0.025 * draws)], high: means[Math.ceil(0.975 * draws) - 1] };
}

/**
 * What a threshold does on the labeled queries.
 * @param {{ranking: {index: number, score: number}[], relevant: Set<number>}[]} judged full rankings by meaning
 */
export function thresholdEffect(judged, threshold) {
    const unanswerable = judged.filter((q) => q.relevant.size === 0);
    let relevant = 0, hidden = 0;
    for (const q of judged) for (const { index, score } of q.ranking) {
        if (!q.relevant.has(index)) continue;
        relevant++;
        if (score < threshold) hidden++;
    }
    return { unanswerable: unanswerable.length, silent: unanswerable.filter((q) => q.ranking[0].score < threshold).length, relevant, hidden };
}
