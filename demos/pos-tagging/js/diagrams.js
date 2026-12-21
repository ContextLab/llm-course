/** Draws one parsed sentence as arcs above the words or as a tree below its main verb. */

const NS = 'http://www.w3.org/2000/svg';
const LABEL_WIDTH = 7; // pixels per character of a 12px label

function el(name, attributes = {}, text) {
    const node = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
}

/** Height level of each word's arc, so that wider arcs pass over narrower ones. 0 for the root. */
export function arcLevels(heads) {
    const arcs = heads.map((head, i) => ({ i, from: Math.min(i, head), to: Math.max(i, head) })).filter((a) => heads[a.i] >= 0);
    arcs.sort((a, b) => (a.to - a.from) - (b.to - b.from));
    const levels = heads.map(() => 0);
    arcs.forEach((arc, n) => {
        const below = arcs.slice(0, n).filter((other) => other.from < arc.to && other.to > arc.from).map((other) => levels[other.i]);
        levels[arc.i] = 1 + Math.max(0, ...below);
    });
    return levels;
}

/** Number of links between each word and the root. */
export function depths(heads) {
    return heads.map((_, i) => {
        let depth = 0;
        for (let h = heads[i]; h >= 0 && depth <= heads.length; h = heads[h]) depth++;
        return depth;
    });
}

const measure = (() => {
    let context;
    return (text) => {
        context ??= document.createElement('canvas').getContext('2d');
        context.font = '600 16px -apple-system, "Segoe UI", sans-serif';
        return context.measureText(text).width;
    };
})();

/** x position of each word, leaving room for the label between neighbors. */
function positions(words) {
    const widths = words.map((w) => Math.max(measure(w.text), w.tag.length * 8, 24));
    const x = [];
    words.forEach((w, i) => {
        if (i === 0) { x.push(widths[0] / 2 + 24); return; }
        const link = w.head === i - 1 ? w : words[i - 1].head === i ? words[i - 1] : null;
        x.push(x[i - 1] + Math.max((widths[i] + widths[i - 1]) / 2 + 18, link ? link.relation.length * LABEL_WIDTH + 26 : 0));
    });
    return { x, width: x.at(-1) + widths.at(-1) / 2 + 24 };
}

/**
 * @param {{text: string, tag: string, head: number, relation: string}[]} words
 * @param {'arcs'|'tree'} view
 * @param {(index: number) => void} onSelect
 * @returns {SVGElement}
 */
export function drawSentence(words, view, onSelect) {
    const { x, width } = positions(words);
    const heads = words.map((w) => w.head);
    const total = Math.max(width, 120);
    const svg = el('svg', { width: total, class: `diagram diagram-${view}`, role: 'img' });
    svg.setAttribute('aria-label', words.map((w) => (w.head < 0 ? `${w.text}: root` : `${w.text}: ${w.relation} of ${words[w.head].text}`)).join('; '));
    const links = el('g'), labels = el('g'), nodes = el('g');
    svg.append(links, labels, nodes);

    const arrow = (px, py) => el('path', { d: `M${px},${py} l-4,-8 h8 z`, class: 'arrow' });
    const link = (i, d, labelX, labelY, tip) => {
        const group = el('g', { class: 'link', 'data-word': i });
        group.append(el('path', { d, class: 'hit' }), el('path', { d, class: 'line' }), arrow(...tip));
        const label = el('text', { x: labelX, y: labelY, class: 'link-label', 'data-word': i }, words[i].relation);
        for (const node of [group, label]) node.addEventListener('click', () => onSelect(i));
        links.append(group);
        labels.append(label);
    };

    let wordY;
    let height;
    if (view === 'arcs') {
        const levels = arcLevels(heads);
        const step = Math.min(34, 420 / Math.max(...levels, 1));
        const base = 34 + Math.max(...levels, 1) * step;
        wordY = () => base + 22;
        height = base + 50;
        words.forEach((w, i) => {
            if (w.head < 0) { link(i, `M${x[i]},16 V${base - 4}`, x[i], 12, [x[i], base]); return; }
            const side = Math.sign(i - w.head);
            const start = x[w.head] + side * 7, end = x[i], top = base - levels[i] * step;
            const r = Math.min(10, Math.abs(end - start) / 2);
            link(i, `M${start},${base} V${top + r} Q${start},${top} ${start + side * r},${top} H${end - side * r} Q${end},${top} ${end},${top + r} V${base - 4}`,
                (start + end) / 2, top + 4, [end, base]);
        });
    } else {
        const depth = depths(heads);
        const step = 84;
        wordY = (i) => 44 + depth[i] * step;
        height = 44 + Math.max(...depth) * step + 34;
        words.forEach((w, i) => {
            if (w.head < 0) { link(i, `M${x[i]},16 V22`, x[i], 12, [x[i], 28]); return; }
            const top = wordY(w.head) + 24, bottom = wordY(i) - 16, middle = (top + bottom) / 2;
            link(i, `M${x[w.head]},${top} C${x[w.head]},${middle} ${x[i]},${middle - 10} ${x[i]},${bottom - 4}`,
                x[i], bottom - 14, [x[i], bottom]);
        });
    }

    words.forEach((w, i) => {
        const node = el('g', { class: 'node', 'data-word': i });
        node.append(el('text', { x: x[i], y: wordY(i), class: 'node-word' }, w.text), el('text', { x: x[i], y: wordY(i) + 17, class: 'node-tag', 'data-family': w.family }, w.tag));
        node.addEventListener('click', () => onSelect(i));
        nodes.append(node);
    });
    svg.setAttribute('height', height);
    return svg;
}
