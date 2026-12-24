/** Ranks, correlations and percentiles. */

/** Rank from 1 (smallest). Equal values share the average of their ranks. */
export function ranks(values) {
    const order = Array.from(values.keys()).sort((a, b) => values[a] - values[b]);
    const result = new Array(values.length);
    for (let i = 0; i < order.length;) {
        let end = i;
        while (end + 1 < order.length && values[order[end + 1]] === values[order[i]]) end++;
        for (let k = i; k <= end; k++) result[order[k]] = (i + end) / 2 + 1;
        i = end + 1;
    }
    return result;
}

/** Pearson correlation; null when one side never changes. */
export function pearson(x, y) {
    const n = x.length, mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
    let xy = 0, xx = 0, yy = 0;
    for (let i = 0; i < n; i++) { xy += (x[i] - mx) * (y[i] - my); xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; }
    return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}

/** Spearman correlation: how well two orderings agree. */
export const spearman = (x, y) => pearson(ranks(x), ranks(y));

/** The value below which a share `p` of the sorted numbers fall. */
export function quantile(sorted, p) {
    const at = p * (sorted.length - 1), low = Math.floor(at), high = Math.ceil(at);
    return sorted[low] + (sorted[high] - sorted[low]) * (at - low);
}

/** The share of the sorted numbers that are smaller than `value`. */
export function shareBelow(sorted, value) {
    let low = 0, high = sorted.length;
    while (low < high) { const mid = (low + high) >> 1; if (sorted[mid] < value) low = mid + 1; else high = mid; }
    return low / sorted.length;
}

export const mean = (values) => values.reduce((s, v) => s + v, 0) / values.length;
