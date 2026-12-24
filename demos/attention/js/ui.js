/** Drawing helpers shared by the parts of this page. Text always goes in as text, never as HTML. */
import { arrowKeys, h, shade } from '../../transformer/js/draw.js';
import { visibleToken } from './maps.js';

export { arrowKeys, h, shade };

/** Whole percentages: the stored maps are rounded to 1/255, so decimals would promise too much. */
export const percent = (share) => (share === 0 ? '0%' : share < 0.005 ? '<1%' : `${Math.round(share * 100)}%`);
export const $ = (id) => document.getElementById(id);
export const headName = (layer, head) => `layer ${layer + 1}, head ${head + 1}`;

/** A row of buttons of which one is chosen. */
export function picker(container, options, chosen, onPick) {
    container.replaceChildren(...options.map(({ key, label }) => h('button', {
        type: 'button', className: 'pill', 'aria-pressed': String(key === chosen), onclick: () => {
            onPick(key);
            [...container.children][options.findIndex((o) => o.key === key)]?.focus();
        }
    }, label)));
}

/** A small picture of one attention map: rows ask, columns answer. */
export function thumbnail(maps, layer, head) {
    const canvas = h('canvas', { width: maps.size, height: maps.size });
    const context = canvas.getContext('2d');
    const heat = getComputedStyle(document.documentElement).getPropertyValue('--heat').trim();
    maps.matrix(layer, head).forEach((row, y) => row.forEach((weight, x) => {
        context.fillStyle = `rgba(${heat}, ${0.05 + 0.95 * weight})`;
        context.fillRect(x, y, 1, 1);
    }));
    return canvas;
}

/** The full map as a table. Clicking a cell or a row label picks the asking token. */
export function mapTable(maps, matrix, asker, onPick, label) {
    const { tokens } = maps;
    const shown = tokens.map(visibleToken);
    const table = h('table', { className: 'cells map-table', 'aria-label': label },
        h('thead', {}, h('tr', {}, h('td'), shown.map((t) => h('th', { scope: 'col' }, h('span', { className: 'tall' }, t))))),
        h('tbody', {}, matrix.map((row, from) => h('tr', { className: from === asker ? 'asking' : '' },
            h('th', { scope: 'row' }, shown[from]),
            row.map((weight, to) => {
                const blocked = maps.causal && to > from;
                const button = h('button', {
                    type: 'button', onclick: () => onPick(from), className: blocked ? 'blocked' : '',
                    title: blocked ? `“${shown[from]}” cannot see “${shown[to]}”: it comes later` : `“${shown[from]}” gives ${percent(weight)} to “${shown[to]}”`,
                    'aria-label': `${shown[from]} to ${shown[to]}: ${blocked ? 'hidden' : percent(weight)}`
                }, !blocked && weight >= 0.095 ? String(Math.round(weight * 100)) : '');
                return h('td', {}, blocked ? button : shade(button, weight));
            })
        )))
    );
    return h('div', { className: 'scroll' }, arrowKeys(table));
}

/** The sentence as chips shaded by how much the asking token attends to each. Click one to make it ask. */
export function readingChips(maps, row, asker, onPick) {
    return h('div', { className: 'chips', role: 'group', 'aria-label': 'Asking token' }, maps.tokens.map((token, i) => {
        const chip = h('button', { type: 'button', className: 'chip share', 'aria-pressed': String(i === asker), onclick: () => onPick(i) },
            h('span', {}, visibleToken(token)), h('small', {}, maps.causal && i > asker ? 'hidden' : percent(row[i])));
        return maps.causal && i > asker ? chip : shade(chip, row[i]);
    }));
}

/** Say what odd-looking tokens are. */
export function tokenNote(maps) {
    const has = (test) => maps.tokens.some(test);
    const notes = [];
    if (!maps.causal) notes.push('[CLS] and [SEP] are markers that the model adds at the start and end.');
    if (has((t) => t.startsWith('##'))) notes.push('## means that the piece belongs to the word before it.');
    if (has((t) => t === '[UNK]')) notes.push('[UNK] stands for a character this model has no entry for.');
    if (has((t) => t.includes('\uFFFD'))) notes.push('� is part of a character that is split over several tokens.');
    if (maps.causal && has((t) => t.startsWith(' '))) notes.push('␣ is a space, which belongs to the token.');
    return notes.length ? h('p', { className: 'small' }, notes.join(' ')) : null;
}

/** A labeled bar from 0 to 100%. */
export const bar = (share, className = '') => {
    const fill = h('i');
    fill.style.width = `${Math.min(100, share * 100)}%`;
    return h('div', { className: `bar ${className}` }, fill);
};

/** SVG element. */
export function svg(tag, attributes = {}, ...children) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    element.append(...children);
    return element;
}
