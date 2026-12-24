/** Tab 3: scores of 500 sentence pairs against human ratings. */
import { METHODS } from './methods.js';
import { pearson, quantile, ranks, spearman } from './stats.js';
import { $, choices, h, quote, svg, two } from './ui.js';

const W = 560, H = 380, LEFT = 60, RIGHT = 12, TOP = 12, BOTTOM = 40;
const X = (rating) => LEFT + ((rating - 0.9) / 4.2) * (W - LEFT - RIGHT);
const Y = (score) => TOP + ((1.03 - score) / 1.25) * (H - TOP - BOTTOM);

const DRAWS = 1000;

/** Middle 95% of some numbers. */
const middle95 = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    return [quantile(sorted, 0.025), quantile(sorted, 0.975)];
};

/**
 * How far the correlations move when the pairs are drawn again, with repeats. Every method gets the same
 * draws, so that the difference between two methods can be judged too: that range is narrower than the two
 * separate ranges suggest, because a hard draw is hard for both.
 * @param {number[][]} methods ranks of the scores, one list per method
 * @param {number[]} human ranks of the ratings
 * @returns {{ranges: number[][], difference: (a: number, b: number) => number[]}}
 */
export function redraw(methods, human, seed = 7) {
    const n = human.length, results = methods.map(() => []), random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let r = 0; r < DRAWS; r++) {
        const rows = Array.from({ length: n }, () => Math.floor(random() * n)), y = rows.map((i) => human[i]);
        methods.forEach((x, m) => results[m].push(pearson(rows.map((i) => x[i]), y)));
    }
    return { ranges: results.map(middle95), difference: (a, b) => middle95(results[a].map((v, r) => v - results[b][r])) };
}

const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Which differences are larger than chance? `values` are the correlations, best described from the top down. */
export function verdict(names, values, difference) {
    const order = values.map((_, i) => i).sort((a, b) => values[b] - values[a]), [best, ...rest] = order;
    const clear = (a, b) => difference(a, b)[0] > 0;
    const beaten = rest.filter((i) => clear(best, i)), tied = rest.filter((i) => !clear(best, i));
    const first = tied.length ? `${names[best]} has the highest number, but its lead over ${list(tied.map((i) => names[i]))} could be chance.`
        : `${names[best]} is ahead of the others by more than chance.`;
    const pairs = beaten.flatMap((a, k) => beaten.slice(k + 1).map((b) => [a, b])), close = pairs.filter(([a, b]) => !clear(a, b));
    if (!close.length) return first;
    return close.length === pairs.length
        ? `${first} The differences among ${list(beaten.map((i) => names[i]))} are small enough to be chance, so these pairs cannot put them in order.`
        : `${first} Too close to call: ${list(close.map(([a, b]) => `${names[a]} against ${names[b]}`))}.`;
}

export class PeopleView {
    constructor({ store }) {
        this.store = store;
        this.human = store.pairs.map((p) => p[2]);
        this.humanRanks = ranks(this.human);
        this.mark = choices($('scatter-methods'), METHODS.map((m) => ({ id: m.id, title: m.short })), (id) => this.show(id));
        $('too-high').addEventListener('click', () => this.step(1));
        $('too-low').addEventListener('click', () => this.step(-1));
        $('beats').addEventListener('click', () => this.step('beats'));
        this.drawAgreement();
        this.show('tfidf');
        this.select(this.gaps[1][0], 1);
        const r = store.ratings;
        $('source').replaceChildren('Ratings: ', h('a', { href: r.paper, target: '_blank', rel: 'noopener' }, r.name), ` by ${r.authors} (${r.year}), `,
            h('a', { href: r.licenseLink, target: '_blank', rel: 'noopener' }, r.license), `. Shown here: ${r.changes}. The repository's MIT license does not cover these pairs: see the `,
            h('a', { href: 'data/LICENSES.txt' }, 'license note'), '.');
    }

    drawAgreement() {
        const scores = METHODS.map((m) => this.store.scores(m.id)), values = scores.map((s) => spearman(s, this.human));
        const { ranges, difference } = redraw(scores.map(ranks), this.humanRanks);
        const rows = METHODS.map((m, i) => ({ m, value: values[i], range: ranges[i] }));
        $('verdict').replaceChildren(h('strong', {}, 'Notice: '), verdict(METHODS.map((m) => m.short), values, difference));
        $('agreement').replaceChildren(h('div', { className: 'bars wide' }, rows.map(({ m, value, range: [low, high] }) => [
            h('span', {}, m.name),
            h('span', { className: 'bar', title: `Likely range ${two(low)} to ${two(high)}` }, h('i', { className: m.color, style: { width: `${value * 100}%` } }), h('b', { style: { left: `${low * 100}%`, width: `${(high - low) * 100}%` } })),
            h('span', { className: 'number' }, two(value))
        ])));
    }

    show(id) {
        this.method = METHODS.find((m) => m.id === id);
        this.mark(id);
        const scores = this.store.scores(id), own = ranks(scores), n = scores.length;
        this.ranks = own;
        const order = scores.map((_, i) => i).sort((a, b) => (own[b] - this.humanRanks[b]) - (own[a] - this.humanRanks[a]));
        this.gaps = { 1: order.slice(0, 25), [-1]: order.slice(-25).reverse() };
        this.at = { 1: -1, [-1]: -1, beats: -1 };
        // Pairs that this method places closer to people's order than MiniLM does, largest advantage first.
        this.minilmRanks ??= ranks(this.store.scores('minilm'));
        const off = (r, i) => Math.abs(r[i] - this.humanRanks[i]), gain = (i) => off(this.minilmRanks, i) - off(own, i);
        this.gaps.beats = order.filter((i) => gain(i) > 0).sort((a, b) => gain(b) - gain(a));
        $('beats').hidden = $('beats-says').hidden = id === 'minilm';
        $('beats-says').textContent = `On ${this.gaps.beats.length} of the ${n} pairs, ${this.method.short} is closer to people's order than MiniLM. “Beats MiniLM” steps through them, clearest first.`;
        $('scatter-title').textContent = `Every pair, scored by ${this.method.short}`;
        const dots = scores.map((s, i) => svg('circle', { cx: X(this.human[i]).toFixed(1), cy: Y(s).toFixed(1), r: 4, class: `dot ${this.method.color}`, 'data-pair': i }));
        this.ring = svg('circle', { r: 8, class: 'ring' });
        const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart scatter', role: 'img', 'aria-label': `${n} pairs. Across: average human rating from 1 to 5. Up: similarity from ${this.method.name}. Use the buttons to step through single pairs.` },
            [0, 0.25, 0.5, 0.75, 1].map((v) => [svg('line', { x1: LEFT, x2: W - RIGHT, y1: Y(v), y2: Y(v), class: 'grid' }), svg('text', { x: LEFT - 6, y: Y(v) + 4, 'text-anchor': 'end' }, two(v).replace('.00', ''))]),
            [1, 2, 3, 4, 5].map((v) => svg('text', { x: X(v), y: H - 22, 'text-anchor': 'middle' }, String(v))),
            svg('text', { x: X(3), y: H - 4, 'text-anchor': 'middle' }, 'Average rating by people'),
            svg('text', { x: 14, y: H / 2 - 10, 'text-anchor': 'middle', transform: `rotate(-90 14 ${H / 2 - 10})` }, 'Similarity score'), dots, this.ring);
        chart.addEventListener('click', (event) => {
            // The nearest dot within easy reach of a finger.
            const box = chart.getBoundingClientRect(), k = W / box.width, x = (event.clientX - box.left) * k, y = (event.clientY - box.top) * k;
            const far = scores.map((s, i) => Math.hypot(X(this.human[i]) - x, Y(s) - y)), best = far.indexOf(Math.min(...far));
            if (far[best] < 16 * k) this.select(best);
        });
        $('scatter').replaceChildren(chart);
        if (this.selected !== undefined) this.select(this.selected);
    }

    step(direction) {
        this.at[direction] = (this.at[direction] + 1) % this.gaps[direction].length;
        this.select(this.gaps[direction][this.at[direction]], direction);
    }

    select(i, direction) {
        this.selected = i;
        const [a, b, rating] = this.store.pairs[i], { texts } = this.store, n = this.store.pairs.length, scores = this.store.scores(this.method.id);
        this.ring.setAttribute('cx', X(rating));
        this.ring.setAttribute('cy', Y(scores[i]));
        const percent = (rank) => `${Math.round(((rank - 1) / (n - 1)) * 100)}%`;
        const row = (name, value, rank, className = '') => h('tr', { className }, h('th', { scope: 'row' }, name), h('td', {}, value), h('td', {}, percent(rank)));
        $('pair').replaceChildren(
            h('p', { className: 'pair-text' }, quote(texts[a].trim())), h('p', { className: 'pair-text' }, quote(texts[b].trim())),
            h('table', {}, h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, 'Score'), h('th', { scope: 'col' }, 'Above'))),
                h('tbody', {}, row('People', `${rating.toFixed(1)} of 5`, this.humanRanks[i], 'people'),
                    METHODS.map((m) => row(m.short, two(this.store.scores(m.id)[i]), (this.rankings ??= {})[m.id] ? this.rankings[m.id][i] : (this.rankings[m.id] = ranks(this.store.scores(m.id)))[i], m === this.method ? 'current' : '')))),
            h('p', { className: 'hint' }, '“Above” is the share of the 500 pairs that this one ranks above.'));
        if (direction) $('pair').dataset.kind = direction === 'beats' ? 'beats' : direction > 0 ? 'high' : 'low'; else delete $('pair').dataset.kind;
    }
}
