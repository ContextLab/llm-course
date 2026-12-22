/** Tab 1: which of two sentences is closer to the first, according to each method. */
import { cosine, METHODS } from './methods.js';
import { OWN, TRIPLES } from './examples.js';
import { shareBelow } from './stats.js';
import { $, choices, h, quote, two } from './ui.js';

const LOW = -0.2, HIGH = 1; // ends of the drawn scale
const place = (v) => `${((Math.min(HIGH, Math.max(LOW, v)) - LOW) / (HIGH - LOW)) * 100}%`;

/** Scores this close print the same and count as a tie. */
export const TIE = 0.0005;
export const pick = (a, b) => (Math.abs(a - b) < TIE ? 'tie' : a > b ? 'a' : 'b');

export class CloserView {
    constructor({ store, live, offer }) {
        Object.assign(this, { store, live, offer, run: 0 });
        this.mark = choices($('triples'), TRIPLES, (id) => this.show(id));
        this.inputs = [$('start'), $('a'), $('b')];
        for (const input of this.inputs) input.addEventListener('input', () => this.edited());
        $('own').addEventListener('click', () => {
            [OWN.start, OWN.first, OWN.second].forEach((text, i) => { this.inputs[i].value = text; });
            this.edited(0);
            $('start').focus();
            $('start').select();
        });
        this.show(TRIPLES[0].id);
    }

    show(id) {
        clearTimeout(this.timer);
        this.example = TRIPLES.find((t) => t.id === id);
        const { start, same, other, first } = this.example;
        this.right = first === 'same' ? 'a' : 'b';
        [start, ...(first === 'same' ? [same, other] : [other, same])].forEach((text, i) => { this.inputs[i].value = text; });
        this.mark(id);
        this.refresh();
    }

    edited(wait = 350) {
        const texts = this.texts;
        // Typing an example back in makes it an example again.
        this.example = TRIPLES.find((t) => t.start === texts[0] && [t.same, t.other].every((s) => texts.includes(s)));
        this.right = this.example && (texts[1] === this.example.same ? 'a' : 'b');
        this.mark(this.example?.id);
        if (!this.example && this.live.state.glove === 'off' && !this.askedGlove) {
            this.askedGlove = true;
            this.live.load('glove'); // 9 MB, once
        }
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.refresh(), wait);
    }

    get texts() { return this.inputs.map((input) => input.value.trim()); }

    async refresh() {
        const run = ++this.run, texts = this.texts;
        this.drawScoreboard();
        $('why').hidden = !this.example;
        if (this.example) $('why').replaceChildren(h('strong', {}, 'Notice: '), this.example.note);
        if (texts.some((t) => !t)) {
            $('picks').replaceChildren(h('p', { className: 'waiting' }, 'Fill in all three sentences.'));
            return;
        }
        const rows = METHODS.map((method) => ({ method, element: h('div', { className: 'pick' }, this.name(method), h('p', { className: 'pick-need' }, 'Computing…')) }));
        const draw = async ({ method, element }) => {
            let content;
            try {
                content = this.row(method, await this.measure(method, texts));
            } catch (error) {
                console.error(error);
                content = [this.name(method), h('p', { className: 'message' }, `${method.short} could not read this: ${error.message}`)];
            }
            element.replaceChildren(...content);
        };
        if ($('picks').children.length !== rows.length || this.example) {
            const waiting = rows.map(draw);
            await Promise.all(this.example ? waiting : waiting.slice(0, 2));
            if (run === this.run) $('picks').replaceChildren(...rows.map((r) => r.element));
        } else {
            // Keep the old rows in place until each new one is ready, so the page does not jump.
            const old = [...$('picks').children];
            old.forEach((e) => e.setAttribute('aria-busy', 'true'));
            await Promise.all(rows.map(async (r, i) => { await draw(r); if (run === this.run) old[i].replaceWith(r.element); }));
        }
    }

    /** @returns {Promise<{scores?: number[], missing?: string[], problem?: string}|null>} null: a download is needed */
    async measure(method, [start, a, b]) {
        if (method.id === 'tfidf') return { scores: [a, b].map((t) => this.store.tfidf.similarity(start, t)) };
        const all = await Promise.all([start, a, b].map((t) => this.live.vector(method.id, t)));
        if (all.includes(null)) return null;
        const missing = [...new Set(all.flatMap((r) => r.missing ?? []))];
        if (all.some((r) => !r.vector)) return { missing, problem: 'GloVe has no vector for any word in at least one of these sentences, so there is nothing to average.' };
        return { scores: [1, 2].map((i) => cosine(all[0].vector, all[i].vector)), missing, unknown: all.some((r) => r.unknown) };
    }

    name(method) { return h('div', { className: 'pick-name' }, h('i', { className: `swatch ${method.color}` }), method.name); }

    row(method, result) {
        const name = this.name(method);
        if (!result) return [name, h('div', { className: 'pick-need' }, this.offer(method.id))];
        if (result.problem) return [name, h('p', { className: 'pick-need' }, result.problem)];
        const [a, b] = result.scores, choice = pick(a, b), chance = this.store.chance(method.id);
        const says = choice === 'tie' ? 'Tie' : `Picks ${choice.toUpperCase()}`;
        const verdict = this.right && (choice === this.right ? ' ✓' : ' ✗');
        const mark = (letter, v) => h('span', { className: `mark ${letter}`, style: { left: place(v) }, title: `${letter.toUpperCase()}: ${two(v)}` }, letter.toUpperCase());
        const above = (v) => { const p = shareBelow(chance.sorted, v) * 100; return p > 99.5 ? 'nearly all' : p < 0.5 ? 'almost none' : `${Math.round(p)}%`; };
        return [
            name,
            h('div', { className: 'track', role: 'img', 'aria-label': `${method.name}: A scores ${two(a)}, B scores ${two(b)}. Most random pairs score between ${two(chance.low)} and ${two(chance.high)}.` },
                h('i', { className: 'band', style: { left: place(chance.low), width: `calc(${place(chance.high)} - ${place(chance.low)})` } }),
                h('i', { className: 'zero', style: { left: place(0) } }),
                Math.abs(a - b) < 0.035 ? [h('span', { className: 'stack up', style: { left: place(a) } }, mark('a', LOW)), h('span', { className: 'stack down', style: { left: place(b) } }, mark('b', LOW))] : [mark('a', a), mark('b', b)]),
            h('div', { className: 'pick-numbers' }, h('span', {}, `A ${two(a)}`), h('span', {}, `B ${two(b)}`)),
            h('div', { className: `verdict ${verdict === ' ✓' ? 'right' : verdict ? 'wrong' : ''}` }, says, verdict && h('span', { 'aria-label': verdict === ' ✓' ? 'right' : 'wrong' }, verdict)),
            h('p', { className: 'pick-note' }, `A scores above ${above(a)} of random pairs, B above ${above(b)}.`,
                result.missing?.length ? ` Left out, not in the GloVe word list: ${result.missing.slice(0, 6).join(', ')}${result.missing.length > 6 ? ', …' : ''}.` : '',
                result.unknown ? ` ${method.short.split(' ')[0]} has no token for some of these characters. It replaces them all with the same “unknown” token, so do not trust this score.` : '')
        ];
    }

    drawScoreboard() {
        const cell = (t, m) => {
            const s = this.store.similarity(m.id, t.start, t.same), o = this.store.similarity(m.id, t.start, t.other), ok = pick(s, o) === 'a';
            return h('td', { className: ok ? 'right' : 'wrong', title: `Right answer ${two(s)}, wrong answer ${two(o)}`, 'aria-label': ok ? 'right' : 'wrong' }, ok ? '✓' : '✗');
        };
        const total = (m) => TRIPLES.filter((t) => pick(this.store.similarity(m.id, t.start, t.same), this.store.similarity(m.id, t.start, t.other)) === 'a').length;
        $('scoreboard').replaceChildren(h('table', { className: 'board' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Example'), METHODS.map((m) => h('th', { scope: 'col' }, m.short)))),
            h('tbody', {}, TRIPLES.map((t) => h('tr', { className: t === this.example ? 'current' : '' },
                h('th', { scope: 'row' }, h('button', { type: 'button', className: 'link', 'aria-label': `Open example ${quote(t.title)}`, onclick: () => { this.show(t.id); $('triples').scrollIntoView({ block: 'center' }); } }, t.title)),
                METHODS.map((m) => cell(t, m)))),
            h('tr', { className: 'total' }, h('th', { scope: 'row' }, 'Right answers'), METHODS.map((m) => h('td', {}, `${total(m)} of ${TRIPLES.length}`))))));
    }
}
