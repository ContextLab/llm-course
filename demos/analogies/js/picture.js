/** Draw labelled points and arrows as SVG. All text goes in through textContent. */

const NS = 'http://www.w3.org/2000/svg';

function node(name, attributes, parent) {
    const element = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    parent?.append(element);
    return element;
}

/**
 * @param {HTMLElement} container emptied and filled with one <svg>
 * @param {{points: {at: number[], label: string, kind: string}[],
 *          arrows: {from: number, to: number, kind: string}[], description: string}} scene
 */
export function drawPicture(container, { points, arrows, description }) {
    const width = Math.max(280, container.clientWidth);
    const height = Math.round(Math.min(460, Math.max(300, width * 0.55)));
    const fontSize = 14;
    const margin = { x: Math.min(100, width * 0.2), y: 34 };
    const svg = node('svg', { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': description });

    const range = (axis) => {
        const values = points.map((p) => p.at[axis]);
        return [Math.min(...values), Math.max(...values)];
    };
    const [x0, x1] = range(0), [y0, y1] = range(1);
    // One scale for both axes, so that parallel arrows look parallel and equal lengths look equal.
    const scale = Math.min((width - 2 * margin.x) / (x1 - x0 || 1e-9), (height - 2 * margin.y) / (y1 - y0 || 1e-9));
    const px = points.map((p) => ({
        x: width / 2 + (p.at[0] - (x0 + x1) / 2) * scale,
        y: height / 2 - (p.at[1] - (y0 + y1) / 2) * scale
    }));

    const defs = node('defs', {}, svg);
    for (const kind of new Set(arrows.map((a) => a.kind))) {
        const marker = node('marker', { id: `head-${kind}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
        node('path', { d: 'M0 0L10 5L0 10z', class: `head ${kind}` }, marker);
    }
    for (const { from, to, kind } of arrows) {
        const a = px[from], b = px[to];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (length < 14) continue;
        const gap = 7 / length;
        node('line', {
            x1: a.x + (b.x - a.x) * gap, y1: a.y + (b.y - a.y) * gap,
            x2: b.x - (b.x - a.x) * gap, y2: b.y - (b.y - a.y) * gap,
            class: `arrow ${kind}`, 'marker-end': `url(#head-${kind})`
        }, svg);
    }

    // Put each label beside its point, trying other spots when it would cover another label or an arrow.
    const taken = px.map((p) => ({ l: p.x - 5, r: p.x + 5, t: p.y - 5, b: p.y + 5 }));
    for (const { from, to } of arrows) {
        const a = px[from], b = px[to];
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
        for (let i = 1; i < steps; i++) {
            const x = a.x + (b.x - a.x) * i / steps, y = a.y + (b.y - a.y) * i / steps;
            taken.push({ l: x - 2, r: x + 2, t: y - 2, b: y + 2 });
        }
    }
    const overlap = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
    points.forEach((point, i) => {
        const p = px[i];
        node('circle', { cx: p.x, cy: p.y, r: 5, class: `dot ${point.kind}` }, svg);
        const text = node('text', { class: `label ${point.kind}`, 'font-size': fontSize }, svg);
        text.textContent = point.label;
        const w = point.label.length * fontSize * 0.56 + 4, h = fontSize + 3;
        let best = null;
        for (const [dx, dy] of [[9, -h / 2], [-9 - w, -h / 2], [-w / 2, -h - 7], [-w / 2, 8], [7, -h - 4], [7, 5], [-7 - w, -h - 4], [-7 - w, 5], [9, -h * 1.6], [9, h * 0.7], [-9 - w, -h * 1.6], [-9 - w, h * 0.7]]) {
            const box = { l: p.x + dx, t: p.y + dy, r: p.x + dx + w, b: p.y + dy + h };
            const outside = Math.max(0, -box.l) + Math.max(0, box.r - width) + Math.max(0, -box.t) + Math.max(0, box.b - height);
            const cost = taken.reduce((sum, t) => sum + overlap(t, box), 0) + outside * 50;
            if (!best || cost < best.cost - 0.5) best = { cost, box, leftSide: dx === -9 - w || dx === -7 - w };
        }
        taken.push(best.box);
        text.setAttribute('x', best.leftSide ? best.box.r - 2 : best.box.l + 2);
        text.setAttribute('text-anchor', best.leftSide ? 'end' : 'start');
        text.setAttribute('y', best.box.t + fontSize - 1);
    });
    container.replaceChildren(svg);
}
