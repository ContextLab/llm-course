/** Small drawing helpers. All text goes in through textContent, so user text can never become HTML. */

/** Make an element: h('p', { class: 'x', onclick }, 'text', child, …). */
export function h(tag, props = {}, ...children) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
        if (value === undefined || value === null || value === false) continue;
        if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
        else if (name.startsWith('--')) element.style.setProperty(name, value);
        else element.setAttribute(name, value === true ? '' : value);
    }
    element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
    return element;
}

/** Twelve colors that are easy to tell apart, then lighter and darker versions of them. */
const PALETTE = [
    [152, 62, 42], [28, 90, 52], [210, 75, 52], [340, 70, 52], [48, 85, 47], [270, 60, 62],
    [185, 75, 38], [8, 75, 52], [85, 55, 42], [305, 48, 52], [235, 65, 64], [22, 38, 42]
];
export function topicColor(topic) {
    if (topic < 0) return 'hsl(215 12% 55%)';
    const [hue, saturation, lightness] = PALETTE[topic % PALETTE.length];
    const round = Math.floor(topic / PALETTE.length) % 3;
    return `hsl(${hue + 6 * round} ${saturation}% ${lightness + [0, 18, -14][round]}%)`;
}

export const cssColor = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Perplexity after each checkpoint, on a scale that gives the early sweeps room. */
export function drawCurve(container, checkpoints, current, onPick) {
    const NS = 'http://www.w3.org/2000/svg';
    const make = (tag, attributes, text) => {
        const node = document.createElementNS(NS, tag);
        for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const width = Math.max(300, container.clientWidth), height = 130, left = 48, right = 12, top = 12, bottom = 30;
    const svg = make('svg', { class: 'tm-chart', viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `Perplexity fell from ${Math.round(checkpoints[0].perplexity)} at sweep 0 to ${Math.round(checkpoints.at(-1).perplexity)} at sweep ${checkpoints.at(-1).sweep}.` });
    const lastSweep = Math.max(1, checkpoints.at(-1).sweep);
    const x = (sweep) => left + (Math.log1p(sweep) / Math.log1p(lastSweep)) * (width - left - right);
    const values = checkpoints.map((c) => c.perplexity);
    const high = Math.max(...values), low = Math.min(...values), range = high - low || 1;
    const y = (value) => top + ((high - value) / range) * (height - top - bottom);
    svg.append(
        make('line', { class: 'axis', x1: left, x2: width - right, y1: height - bottom + 6, y2: height - bottom + 6 }),
        make('text', { x: left - 6, y: y(high) + 4, 'text-anchor': 'end' }, Math.round(high)),
        make('text', { x: left - 6, y: y(low) + 4, 'text-anchor': 'end' }, high === low ? '' : Math.round(low))
    );
    let lastLabel = -Infinity;
    for (const { sweep } of checkpoints) {
        if (x(sweep) - lastLabel < 34) continue;
        lastLabel = x(sweep);
        svg.append(make('text', { x: x(sweep), y: height - 8, 'text-anchor': 'middle' }, sweep));
    }
    svg.append(make('path', { class: 'line', d: checkpoints.map((c, i) => `${i ? 'L' : 'M'}${x(c.sweep)} ${y(c.perplexity)}`).join('') }));
    checkpoints.forEach((c, i) => {
        const dot = make('circle', { class: i === current ? 'now' : 'dot', cx: x(c.sweep), cy: y(c.perplexity), r: i === current ? 6 : 3.5 });
        dot.append(make('title', {}, `Sweep ${c.sweep}: perplexity ${Math.round(c.perplexity)}`));
        dot.addEventListener('click', () => onPick(i));
        svg.append(dot);
    });
    container.replaceChildren(svg);
}

/**
 * Scatter plot on a canvas, with hover and click.
 * @param points {{x, y, r, color, alpha?, label?, tip}[]}
 */
export function drawScatter(container, points, { height = 460, xLabel = '', yLabel = '', equal = true, zeroLines = false, description, onPick }) {
    const canvas = h('canvas', { role: 'img', 'aria-label': description });
    const tip = h('div', { class: 'tm-tip', hidden: true });
    container.replaceChildren(canvas, tip);
    const width = Math.max(280, container.clientWidth);
    const ratio = window.devicePixelRatio || 1;
    canvas.width = width * ratio; canvas.height = height * ratio;
    canvas.style.height = `${height}px`;
    const context = canvas.getContext('2d');
    context.scale(ratio, ratio);

    const margin = 14 + Math.max(...points.map((p) => p.r));
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of points) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    let scaleX = (width - 2 * margin) / (maxX - minX || 1), scaleY = (height - 2 * margin) / (maxY - minY || 1);
    if (equal) scaleX = scaleY = Math.min(scaleX, scaleY);
    const px = (x) => width / 2 + (x - (minX + maxX) / 2) * scaleX;
    const py = (y) => height / 2 - (y - (minY + maxY) / 2) * scaleY;

    context.font = '12px system-ui, sans-serif';
    if (zeroLines) {
        context.strokeStyle = cssColor('--divider-color');
        context.beginPath();
        context.moveTo(px(0), 0); context.lineTo(px(0), height);
        context.moveTo(0, py(0)); context.lineTo(width, py(0));
        context.stroke();
    }
    for (const p of points) {
        context.globalAlpha = p.alpha ?? 0.75;
        context.fillStyle = p.color;
        context.beginPath();
        context.arc(px(p.x), py(p.y), p.r, 0, 2 * Math.PI);
        context.fill();
    }
    context.globalAlpha = 1;
    context.textAlign = 'center';
    context.lineWidth = 3;
    context.lineJoin = 'round';
    context.strokeStyle = cssColor('--bg-color');
    context.fillStyle = cssColor('--text-primary');
    const text = (label, x, y) => { context.strokeText(label, x, y); context.fillText(label, x, y); };
    const labeled = points.filter((p) => p.label);
    const placed = [];
    for (const p of labeled) {
        const half = context.measureText(p.label).width / 2;
        const x = Math.min(width - half - 4, Math.max(half + 4, px(p.x)));
        let y = py(p.y) + 4;
        // Nudge a label down while it would sit on one already drawn.
        for (let tries = 0; tries < 8 && placed.some((q) => Math.abs(q.y - y) < 14 && Math.abs(q.x - x) < q.half + half + 2); tries++) y += 14;
        y = Math.min(height - 6, y);
        placed.push({ x, y, half });
        text(p.label, x, y);
    }
    if (xLabel) { context.textAlign = 'right'; text(xLabel, width - 8, zeroLines ? Math.min(height - 8, Math.max(16, py(0) - 6)) : height - 8); }
    if (yLabel) { context.textAlign = 'left'; text(yLabel, Math.min(width - context.measureText(yLabel).width - 8, Math.max(8, px(0) + 6)), 16); }

    const at = (event) => {
        const box = canvas.getBoundingClientRect();
        const mx = event.clientX - box.left, my = event.clientY - box.top;
        let best = null, bestDistance = Infinity;
        for (const p of points) {
            const distance = Math.hypot(px(p.x) - mx, py(p.y) - my) - p.r;
            if (distance < bestDistance && distance < 8) { best = p; bestDistance = distance; }
        }
        return { best, mx, my };
    };
    canvas.addEventListener('pointermove', (event) => {
        const { best, mx, my } = at(event);
        tip.hidden = !best;
        if (!best) return;
        tip.textContent = best.tip;
        tip.style.left = `${Math.max(0, Math.min(mx + 14, width - tip.offsetWidth - 4))}px`;
        tip.style.top = `${my + 16 + tip.offsetHeight > height ? my - tip.offsetHeight - 10 : my + 16}px`;
    });
    canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
    canvas.addEventListener('click', (event) => { const { best } = at(event); if (best) onPick?.(best); });
}
