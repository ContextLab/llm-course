/** Small DOM helpers and the drawing of tokens. Text only ever enters the page as text, never as HTML. */
import { readable, showSpaces, toHex } from './tokenizers.js';

export const $ = (id) => document.getElementById(id);

/** el('p', { className: 'hint' }, 'text', node, …) */
export function el(tag, properties = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(properties)) {
        if (key in node) node[key] = value;
        else node.setAttribute(key, value);
    }
    node.append(...children);
    return node;
}

/** Show text in an element, or hide the element when there is none. */
export function say(node, text) {
    node.textContent = text || '';
    node.hidden = !text;
}

/** Buttons that set one of several values; returns a function that marks the current one. */
export function chooser(container, attribute, onChoose) {
    container.addEventListener('click', (event) => {
        const button = event.target.closest(`[data-${attribute}]`);
        if (button) onChoose(button.dataset[attribute]);
    });
    return (value) => container.querySelectorAll(`[data-${attribute}]`).forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset[attribute] === value));
    });
}

export function chips(container, items, onChoose) {
    container.replaceChildren(...items.map((item) => el('button', { type: 'button', className: 'chip', onclick: () => onChoose(item) }, item.label)));
}

const KIND_CLASS = { unknown: ' unknown', special: ' special', added: ' special' };
const partial = (piece) => piece.parts.some((p) => p.bytes);

export function pieceLabel(piece, view) {
    if (view === 'ids') return String(piece.id);
    if (view === 'raw') return piece.kind === 'unknown' && !/^[<[]unk[>\]]$/i.test(piece.raw) ? `<unk> (${showSpaces(piece.raw)})` : piece.raw;
    return readable(piece);
}

/** What one token is, in words. */
export function describePiece(piece, position, total, tokenizer) {
    const { info, vocabulary } = tokenizer;
    const lines = [`Token ${position + 1} of ${total}: number ${piece.id.toLocaleString('en-US')} in a vocabulary of ${vocabulary.size.toLocaleString('en-US')}.`];
    if (piece.kind === 'unknown') {
        lines.push(`${info.name} has nothing in its vocabulary for this text. The model is told only “unknown”; what was written here is lost.`);
        return lines;
    }
    if (piece.kind !== 'text') {
        lines.push(`${piece.raw} is a special token: a marker with its own number, not a piece of ordinary text.`);
        return lines;
    }
    lines.push(`Written in the vocabulary as ${piece.raw}`);
    if (piece.raw.startsWith('Ġ')) lines.push('Ġ stands for a space in front.');
    if (piece.raw.startsWith('▁')) lines.push(position ? '▁ stands for a space in front.' : '▁ stands for a space in front. T5 adds one at the start of every text.');
    if (info.key === 'bert') lines.push(piece.raw.startsWith('##') ? '## means that it continues the word before it.' : 'No ## in front: a new word or symbol starts here.');
    for (const part of piece.parts) {
        if (part.bytes && part.of !== '\ufffd') lines.push(`It holds ${part.bytes.length} of the ${part.size} bytes of ${part.of} (${toHex(part.bytes)}).`);
        else if (part.bytes) lines.push(`It holds ${part.bytes.length === 1 ? 'a byte' : 'bytes'} (${toHex(part.bytes)}) from the middle of a character.`);
    }
    return lines;
}

const MOST_SHOWN = 400;

/**
 * Draw tokens as buttons that explain themselves when chosen. One tab stop per list;
 * the arrow keys move between tokens.
 */
export function drawTokens(container, pieces, tokenizer, { view = 'text', limit = MOST_SHOWN } = {}) {
    const list = el('div', { className: 'tokens', role: 'group' });
    list.setAttribute('aria-label', `${tokenizer.info.name} tokens`);
    const detail = el('div', { className: 'token-detail', hidden: true });
    detail.setAttribute('aria-live', 'polite');
    const buttons = pieces.slice(0, limit).map((piece, i) => {
        const label = pieceLabel(piece, view);
        const button = el('button', {
            type: 'button',
            className: `token tint-${i % 6}${KIND_CLASS[piece.kind] || ''}${partial(piece) && view === 'text' ? ' partial' : ''}`,
            tabIndex: i ? -1 : 0
        }, label);
        button.setAttribute('aria-pressed', 'false');
        return button;
    });
    list.append(...buttons);

    const choose = (button) => {
        const again = button.getAttribute('aria-pressed') === 'true';
        buttons.forEach((b) => b.setAttribute('aria-pressed', 'false'));
        detail.hidden = again;
        if (again) return;
        button.setAttribute('aria-pressed', 'true');
        const i = buttons.indexOf(button);
        detail.replaceChildren(...describePiece(pieces[i], i, pieces.length, tokenizer).map((line) => el('p', {}, line)));
    };
    list.addEventListener('click', (event) => { const b = event.target.closest('.token'); if (b) choose(b); });
    list.addEventListener('keydown', (event) => {
        const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        const next = move && buttons[buttons.indexOf(event.target) + move];
        if (!move) return;
        event.preventDefault();
        if (!next) return;
        event.target.tabIndex = -1;
        next.tabIndex = 0;
        next.focus();
    });

    container.replaceChildren(list, detail);
    if (pieces.length > limit) {
        list.after(el('button', {
            type: 'button', className: 'link',
            onclick: () => drawTokens(container, pieces, tokenizer, { view, limit: limit * 10 })
        }, `${(pieces.length - limit).toLocaleString('en-US')} more tokens not shown. Show more`));
    }
}

/** Horizontal bars: [{ label, value, quiet }] */
export function drawBars(container, rows) {
    const most = Math.max(1, ...rows.map((r) => r.value));
    container.replaceChildren(...rows.map(({ label, value, quiet }) => {
        const fill = el('span', { className: `fill${quiet ? ' quiet' : ''}` });
        fill.style.width = `${(100 * value) / most}%`;
        return el('div', { className: 'bar' }, el('span', {}, label), el('span', { className: 'track' }, fill), el('span', { className: 'value' }, value.toLocaleString('en-US')));
    }));
}
