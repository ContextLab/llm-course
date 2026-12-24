/**
 * HNSW: hierarchical navigable small world graph (Malkov and Yashunin, 2018), the index
 * behind many vector databases. Every vector is linked to a few others that are close to it.
 * A search starts at one entry point and keeps moving to whichever neighbor is closest to the
 * query, first on sparse upper layers with long links, then on the bottom layer with everybody.
 */
import { cosine } from './ranking.js';

function seededRandom(seed) { // mulberry32: the same graph on every computer
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export class HNSW {
    /** @param {number} m links per vector (twice that on the bottom layer) */
    constructor({ m = 6, efConstruction = 60, seed = 1 } = {}) {
        Object.assign(this, { m, efConstruction });
        this.random = seededRandom(seed);
        this.vectors = [];
        this.links = []; // links[node][layer] = neighbors
        this.entry = -1;
        this.comparisons = 0;
    }

    similarity(vector, node) {
        this.comparisons++;
        return cosine(vector, this.vectors[node]);
    }

    /** Best-first search of one layer, remembering the `ef` best nodes seen. */
    searchLayer(vector, starts, ef, layer, onImprove) {
        const seen = new Set(starts.map((s) => s.node));
        const best = [...starts].sort((a, b) => b.score - a.score);
        const queue = [...best];
        while (queue.length) {
            const current = queue.shift();
            if (best.length >= ef && current.score < best[best.length - 1].score) break;
            for (const node of this.links[current.node][layer]) {
                if (seen.has(node)) continue;
                seen.add(node);
                const score = this.similarity(vector, node);
                if (best.length >= ef && score <= best[best.length - 1].score) continue;
                if (score > best[0].score) onImprove?.({ node, score, layer });
                for (const list of [best, queue]) {
                    let at = list.length;
                    while (at > 0 && list[at - 1].score < score) at--;
                    list.splice(at, 0, { node, score });
                }
                if (best.length > ef) best.pop();
            }
        }
        return best;
    }

    /** Prefer neighbors in different directions: skip one that is closer to a chosen neighbor than to the node. */
    chooseNeighbors(candidates, limit) {
        const chosen = [], skipped = [];
        for (const c of candidates) {
            if (chosen.length === limit) break;
            const spread = chosen.every((d) => cosine(this.vectors[c.node], this.vectors[d.node]) < c.score);
            (spread ? chosen : skipped).push(c);
        }
        return [...chosen, ...skipped.slice(0, limit - chosen.length)].map((c) => c.node);
    }

    add(vector) {
        const node = this.vectors.push(vector) - 1;
        const top = Math.floor(-Math.log(1 - this.random()) / Math.log(this.m));
        this.links.push(Array.from({ length: top + 1 }, () => []));
        if (node === 0) { this.entry = 0; return; }
        const height = this.links[this.entry].length - 1;
        let nearest = [{ node: this.entry, score: cosine(vector, this.vectors[this.entry]) }];
        for (let layer = height; layer > top; layer--) nearest = this.searchLayer(vector, nearest, 1, layer);
        for (let layer = Math.min(top, height); layer >= 0; layer--) {
            nearest = this.searchLayer(vector, nearest, this.efConstruction, layer);
            const limit = layer === 0 ? 2 * this.m : this.m;
            this.links[node][layer] = this.chooseNeighbors(nearest, this.m);
            for (const other of this.links[node][layer]) {
                const links = this.links[other][layer];
                links.push(node);
                if (links.length <= limit) continue;
                const ranked = links.map((n) => ({ node: n, score: cosine(this.vectors[other], this.vectors[n]) })).sort((a, b) => b.score - a.score);
                this.links[other][layer] = this.chooseNeighbors(ranked, limit);
            }
        }
        if (top > height) this.entry = node;
    }

    /**
     * @param {number} ef how many candidates to keep in view: more is slower and more accurate
     * @returns {{results: {index: number, score: number}[], comparisons: number, route: {node: number, score: number, layer: number}[]}}
     */
    search(vector, k = 10, ef = 10) {
        this.comparisons = 0;
        const height = this.links[this.entry].length - 1;
        let nearest = [{ node: this.entry, score: this.similarity(vector, this.entry) }];
        const route = [{ ...nearest[0], layer: height }];
        const onImprove = (step) => route.push(step);
        for (let layer = height; layer > 0; layer--) nearest = this.searchLayer(vector, nearest, 1, layer, onImprove);
        nearest = this.searchLayer(vector, nearest, Math.max(ef, k), 0, onImprove);
        return { results: nearest.slice(0, k).map(({ node, score }) => ({ index: node, score })), comparisons: this.comparisons, route };
    }
}
