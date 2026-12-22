/** Page building blocks. */

/** Create an element. Text children are always added as text, never as HTML. */
export function h(tag, properties = {}, ...children) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(properties)) {
        if (name === 'style') for (const [key, v] of Object.entries(value)) element.style.setProperty(key, v);
        else if (name.includes('-') || name === 'role') element.setAttribute(name, value);
        else element[name] = value;
    }
    element.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
    return element;
}

export function svg(tag, attributes = {}, ...children) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    element.append(...children.flat(Infinity).filter(Boolean));
    return element;
}

export const $ = (id) => document.getElementById(id);
export const quote = (text) => `“${text}”`;
/** Two decimals, with a real minus sign and no "-0.00". */
export const two = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2).replace('-', '\u2212');

/** A row of buttons of which one is on. */
export function choices(root, items, onPick) {
    const buttons = items.map(({ id, title }) => h('button', { type: 'button', className: 'pill', 'aria-pressed': 'false', onclick: () => onPick(id) }, title));
    root.replaceChildren(...buttons);
    return (id) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(items[i].id === id)));
}
