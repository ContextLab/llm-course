/** Activity 3: the same start, once with the top token every time and three times with different luck. */
import { h, percent } from '../draw.js';
import { applySettings, pick, random, repeated } from '../sampling.js';
import { describe } from '../settings.js';

const LENGTH = 40;

export function triesView(page) {
    let tries = [], shownFor = null;
    const cards = h('div', { className: 'cards' });
    const caption = h('p', { className: 'source' });
    const start = page.action(() => 'Write four versions', () => page.writer, write);
    const element = h('div', {}, h('div', { className: 'actions' }, start, page.stopButton()), cards, caption);

    async function write(model, run) {
        const text = page.text();
        const prompt = page.encode(model, text);
        const { seed } = page;
        const settings = { ...page.settings };
        tries = [
            { name: 'Greedy', note: describe({ ...settings, temperature: 0 }), settings: { ...settings, temperature: 0 }, seed: 0 },
            ...[0, 1, 2].map((n) => ({ name: `Seed ${seed + n}`, note: describe(settings), settings, seed: seed + n }))
        ].map((t) => ({ ...t, ids: [], done: false }));
        shownFor = { text, model };
        for (let step = 0; step < LENGTH && !run.stopped && tries.some((t) => !t.done); step++) {
            const scores = await model.next(tries.map((t) => [...prompt, ...t.ids]));
            tries.forEach((t, i) => {
                // A finished text still needs a token to keep the four rows equally long; it is not shown.
                const id = pick(applySettings(scores[i], t.settings, [...prompt.slice(1), ...t.ids]), random(t.seed, step)).id;
                t.ids.push(id);
                if (!t.done) t.length = t.ids.length;
                t.done ||= model.isEnd(id);
            });
            render();
        }
    }

    function render() {
        const current = shownFor && shownFor.text === page.prompt && shownFor.model.spec === page.writer;
        cards.hidden = !current;
        caption.textContent = current ? 'Orange marks runs of four or more tokens that this version has already written once.'
            : 'Four versions of the same text will appear here, side by side.';
        if (!current) return;
        const { text, model } = shownFor;
        cards.replaceChildren(...tries.map((t) => {
            const ids = t.ids.slice(0, t.length).filter((id) => !model.isEnd(id));
            const marks = repeated(ids);
            const spans = [];
            for (let i = 0; i < ids.length;) {
                let end = i;
                while (end < ids.length && marks[end] === marks[i]) end++;
                const piece = model.decode(ids.slice(i, end));
                spans.push(marks[i] ? h('mark', { className: 'again' }, piece) : piece);
                i = end;
            }
            const share = ids.length ? marks.filter(Boolean).length / ids.length : 0;
            return h('article', { className: 'card-text' }, h('h3', {}, t.name), h('small', {}, t.note),
                h('p', { className: 'prose' }, h('span', { className: 'given' }, text), spans, t.done ? h('span', { className: 'given' }, ' ⏹') : null),
                h('small', {}, `${ids.length} tokens, ${share ? percent(share) : 'none'} repeated`));
        }));
    }

    render();
    return { element, refresh: render };
}
