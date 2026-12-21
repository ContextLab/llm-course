/** Small drawing helpers. Text always goes in as text, never as HTML. */

/** Build an element: h('p', { className: 'x', onclick }, 'text', child) */
export function h(tag, properties = {}, ...children) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(properties)) {
        if (value === undefined || value === null) continue;
        if (name in element && name !== 'list') element[name] = value;
        else element.setAttribute(name, value);
    }
    element.append(...children.flat().filter((c) => c !== null && c !== undefined));
    return element;
}

const color = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * Draw numbers as one row (or a block) of pixels: orange above zero, blue below, faint near zero.
 * @param {number} limit the size that gets full color
 */
export function strip(numbers, limit, { columns = numbers.length, className = 'strip', label } = {}) {
    const canvas = h('canvas', { className, width: columns, height: Math.ceil(numbers.length / columns), role: 'img', 'aria-label': label });
    const context = canvas.getContext('2d');
    const positive = color('--positive'), negative = color('--negative');
    numbers.forEach((n, i) => {
        context.fillStyle = `rgba(${n > 0 ? positive : negative}, ${Math.min(1, Math.abs(n) / limit)})`;
        context.fillRect(i % columns, Math.floor(i / columns), 1, 1);
    });
    return canvas;
}

/** Color scale limit that ignores the few most extreme values. */
export function limitOf(...lists) {
    const sizes = lists.flat().map(Math.abs).sort((a, b) => a - b);
    return sizes[Math.floor(sizes.length * 0.98)] || 1;
}

/** A square picture of attention weights: rows ask, columns answer. */
export function miniMatrix(rows) {
    const canvas = h('canvas', { width: rows.length, height: rows.length });
    const context = canvas.getContext('2d');
    const heat = color('--heat');
    rows.forEach((row, y) => row.forEach((weight, x) => {
        context.fillStyle = `rgba(${heat}, ${x > y ? 0 : 0.06 + 0.94 * weight})`;
        context.fillRect(x, y, 1, 1);
    }));
    return canvas;
}

/** Shade a cell by a share from 0 to 1, keeping its text readable. */
export function shade(element, share) {
    element.style.background = `rgba(var(--heat), ${(0.07 + 0.93 * share).toFixed(3)})`;
    if (share > Number(color('--heat-switch'))) element.style.color = 'var(--heat-text)';
    return element;
}

export const percent = (p) => (p >= 0.0995 ? `${Math.round(p * 100)}%` : p >= 0.001 ? `${(p * 100).toFixed(1)}%` : '<0.1%');

/** Arrow keys move between the buttons of a table; Tab enters and leaves it. */
export function arrowKeys(table) {
    const buttons = [...table.querySelectorAll('button')];
    const start = table.querySelector('button.picked') || buttons[0];
    for (const button of buttons) button.tabIndex = button === start ? 0 : -1;
    table.addEventListener('keydown', (event) => {
        const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
        const cell = event.target.closest('td');
        if (!move || !cell) return;
        event.preventDefault();
        const next = table.rows[cell.parentElement.rowIndex + move[0]]?.cells[cell.cellIndex + move[1]]?.querySelector('button');
        if (!next) return;
        event.target.tabIndex = -1;
        next.tabIndex = 0;
        next.focus();
    });
    return table;
}

/** Lines over the 13 states, one per guess, labeled in a legend by color and name. */
export function riseChart(series) {
    const ns = 'http://www.w3.org/2000/svg';
    const width = 480, height = 230, left = 40, right = 12, top = 12, bottom = 40;
    const last = series[0].values.length - 1;
    const highest = Math.max(...series.flatMap((s) => s.values));
    const ceiling = [0.05, 0.1, 0.25, 0.5, 1].find((c) => c >= highest) || 1;
    const x = (i) => left + (i / last) * (width - left - right);
    const y = (p) => top + (1 - p / ceiling) * (height - top - bottom);
    const make = (tag, attributes, text) => {
        const element = document.createElementNS(ns, tag);
        for (const [k, v] of Object.entries(attributes)) element.setAttribute(k, v);
        if (text !== undefined) element.textContent = text;
        return element;
    };
    const svg = make('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart', role: 'img', 'aria-label': 'Probability of the final guesses after each block' });
    for (const fraction of [0, 0.5, 1]) {
        const at = y(fraction * ceiling);
        svg.append(make('line', { x1: left, x2: width - right, y1: at, y2: at, class: 'grid-line' }),
            make('text', { x: left - 6, y: at + 4, 'text-anchor': 'end' }, `${+(fraction * ceiling * 100).toFixed(1)}%`));
    }
    for (let i = 0; i <= last; i++) svg.append(make('text', { x: x(i), y: height - bottom + 18, 'text-anchor': 'middle' }, i));
    svg.append(make('text', { x: (left + width - right) / 2, y: height - 4, 'text-anchor': 'middle' }, 'Blocks completed (0 = embeddings only)'));
    series.forEach((s, n) => {
        const stroke = `var(--line-${n + 1})`;
        svg.append(make('polyline', { points: s.values.map((p, i) => `${x(i)},${y(p)}`).join(' '), fill: 'none', style: `stroke:${stroke};stroke-width:2.5`, 'stroke-dasharray': ['', '7 4', '2 4'][n] }));
        s.values.forEach((p, i) => {
            const point = make('circle', { cx: x(i), cy: y(p), r: 4, style: `fill:${stroke}` });
            point.append(make('title', {}, `${s.name}: ${percent(p)} after ${i} blocks`));
            svg.append(point);
        });
    });
    return svg;
}
