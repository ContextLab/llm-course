/** Page building blocks shared by the tabs. */
import { carryHidden, joinWords, MAX_WORDS, parseWords } from './text.js';

/** Create an element. Text children are always added as text, never as HTML. */
export function h(tag, properties = {}, ...children) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(properties)) {
        if (name.includes('-') || name === 'role') element.setAttribute(name, value);
        else element[name] = value;
    }
    element.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
    return element;
}

export function percent(p) {
    if (p <= 0) return '0%';
    if (p < 0.0001) return 'under 0.01%';
    if (p < 0.001) return `${(p * 100).toFixed(2)}%`;
    if (p > 0.999) return 'over 99.9%';
    return `${(p * 100).toFixed(1)}%`;
}

export const count = (n) => n.toLocaleString('en-US');
export const ordinal = (n) => {
    const ending = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
    return `${count(n)}${ending}`;
};
export const quote = (text) => `“${text}”`;

/** Answers with bars on a fixed 0 to 100% scale, so that lists can be compared by eye. */
export function answerList(answers, { onPick, highlight } = {}) {
    return h('ol', { className: 'answers' }, answers.map(({ word, probability }) => {
        const fill = h('i');
        fill.style.width = `${probability * 100}%`;
        const content = [h('span', { className: 'word' }, word), h('span', { className: 'bar' }, fill), h('span', { className: 'percent' }, percent(probability))];
        const row = onPick
            ? h('button', { type: 'button', className: 'answer', title: `Write ${quote(word)} in the sentence`, onclick: () => onPick(word) }, content)
            : h('div', { className: 'answer' }, content);
        if (highlight?.(word)) row.classList.add('match');
        return h('li', {}, row);
    }));
}

/**
 * A sentence whose words can be hidden: a text box, example sentences, and one button per word.
 * Examples mark the hidden words with braces: "The robot {flipped} pancakes."
 */
export class SentencePicker {
    constructor(root, { examples, single = false, label = 'Your sentence', hint, maxWords = MAX_WORDS, onChange }) {
        Object.assign(this, { root, single, maxWords, onChange, words: [], hidden: new Set() });
        const id = `${root.id}-text`;
        this.input = h('input', { id, type: 'text', className: 'form-input', autocomplete: 'off', spellcheck: false, maxLength: 2000 });
        this.input.addEventListener('input', () => {
            clearTimeout(this.timer);
            this.timer = setTimeout(() => this.edit(), 250);
        });
        this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(this.timer); this.edit(); } });
        this.chips = h('div', { className: 'chips', role: 'group', 'aria-label': 'Words. Press one to hide it or show it again.' });
        this.note = h('p', { className: 'message', role: 'status', hidden: true });
        root.append(
            h('div', { className: 'examples', role: 'group', 'aria-label': 'Example sentences' }, examples.map((text) =>
                h('button', { type: 'button', className: 'pill', onclick: () => this.example(text) }, text.replace(/\{([^}]*)\}/g, '$1')))),
            h('label', { htmlFor: id }, label), this.input,
            h('p', { className: 'hint' }, hint), this.chips, this.note);
        this.example(examples[0], false);
    }

    example(text, notify = true) {
        clearTimeout(this.timer);
        const plain = text.replace(/[{}]/g, '');
        const before = parseWords(text.replace(/\{([^}]*)\}/g, (_, words) => words.replace(/\S+/g, '\u0001$&')));
        this.words = parseWords(plain);
        this.hidden = new Set(before.flatMap((w, i) => (w.text.startsWith('\u0001') ? [i] : [])));
        this.input.value = plain;
        this.limit();
        this.draw();
        if (notify) this.onChange();
    }

    edit() {
        const words = parseWords(this.input.value);
        this.hidden = carryHidden(this.words, words, this.hidden);
        this.words = words;
        this.limit();
        this.draw();
        this.onChange();
    }

    limit() {
        const extra = this.words.length - this.maxWords;
        if (extra > 0) {
            this.words = this.words.slice(0, this.maxWords);
            this.hidden = new Set([...this.hidden].filter((i) => i < this.maxWords));
        }
        this.say(extra > 0 ? `This tab uses the first ${this.maxWords} words and marks. The last ${extra} are left out.` : '');
        if (this.single) this.keepOne();
    }

    /** With one blank allowed, keep the first and drop the rest. */
    keepOne() {
        const first = this.words.findIndex((w, i) => w.blank || this.hidden.has(i));
        const typed = this.words.filter((w) => w.blank).length;
        if (typed > 1) this.say('This tab works on one blank at a time. It uses the first; the others stay hidden from the model.');
        this.hidden = new Set(first >= 0 ? [first] : []);
    }

    say(text) {
        this.note.textContent = text;
        this.note.hidden = !text;
    }

    toggle(i) {
        this.say('');
        if (this.words[i].blank) {
            if (this.single && !this.hidden.has(i)) this.hidden = new Set([i]);
            else return this.say('You typed this blank yourself, so there is no word under it. Pick one of the answers, or type a word in the box above.');
        } else if (this.hidden.has(i)) this.hidden.delete(i);
        else {
            if (this.single) this.hidden.clear();
            this.hidden.add(i);
        }
        this.draw(i);
        this.onChange();
    }

    /** Write an answer into a blank. */
    replace(i, text) {
        this.say('');
        this.words[i] = { text, space: this.words[i].space, blank: false };
        this.hidden.delete(i);
        this.input.value = joinWords(this.words);
        this.words = parseWords(this.input.value);
        this.draw(i);
        this.onChange();
    }

    clear() {
        this.hidden.clear();
        this.draw();
        this.onChange();
    }

    /** All positions the model cannot see. */
    get blanks() {
        return this.words.map((_, i) => i).filter((i) => this.words[i].blank || this.hidden.has(i));
    }

    draw(focus = null) {
        if (!this.words.length) {
            this.chips.replaceChildren(h('span', { className: 'hint' }, 'Type a sentence above, or pick an example.'));
            return;
        }
        this.chips.replaceChildren(...this.words.map((word, i) => {
            const covered = word.blank || this.hidden.has(i);
            return h('button', {
                type: 'button', className: 'chip', 'aria-pressed': String(covered),
                'aria-label': covered ? `Hidden: ${word.blank ? 'typed blank' : word.text}` : word.text,
                title: covered ? (word.blank ? 'A blank you typed' : `Hidden word: ${word.text}. Press to show it.`) : `Press to hide ${quote(word.text)}`,
                onclick: () => this.toggle(i)
            }, covered ? '[MASK]' : word.text);
        }));
        if (focus !== null) this.chips.children[focus]?.focus({ preventScroll: true });
    }
}
