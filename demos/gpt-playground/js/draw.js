/** Small helpers for building the page. Text always goes in as text, never as HTML. */

/** Build an element: h('p', { className: 'x', onclick }, 'text', child) */
export function h(tag, properties = {}, ...children) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(properties)) {
        if (value === undefined || value === null) continue;
        if (name in element && name !== 'list') element[name] = value;
        else element.setAttribute(name, value);
    }
    element.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return element;
}

export function percent(p) {
    if (p === 0) return '0%';
    if (p >= 0.9995 && p < 1) return '>99.9%';
    return p >= 0.0995 ? `${Math.round(p * 100)}%` : p >= 0.001 ? `${(p * 100).toFixed(1)}%` : '<0.1%';
}

export const whole = (n) => Math.round(n).toLocaleString('en-US');

/** Show the spaces and line breaks that belong to a token. */
export const visible = (text) => text.replaceAll(' ', '␣').replaceAll('\n', '↵').replaceAll('\t', '⇥').replaceAll('\u00A0', '[no-break-space]')
    .replace(/[\p{Z}\p{C}]/gu, (c) => `[U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}]`) || '(empty)';

/** Shown when a list contains tokens that are only part of a character. */
export const brokenNote = (texts) => (texts.some((t) => t.includes('\uFFFD'))
    ? h('p', { className: 'source' }, '� is part of a character. Emoji and many non-English letters are spelled with several tokens, which make no sense alone.') : null);

export const token = (text) => h('span', { className: 'token' }, visible(text));

export function bar(share, className = '') {
    const fill = h('i');
    fill.style.width = `${share * 100}%`;
    return h('div', { className: `bar ${className}` }, fill);
}

/** A row of example buttons. */
export function pills(texts, choose, label) {
    return h('div', { className: 'examples', role: 'group', 'aria-label': label }, texts.map((text) => {
        const [short, value] = Array.isArray(text) ? text : [text, text];
        return h('button', { type: 'button', className: 'pill', onclick: () => choose(value) }, short);
    }));
}
