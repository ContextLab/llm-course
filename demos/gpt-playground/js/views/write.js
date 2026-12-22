/** Activity 2: write one token at a time, change any token, and compare the branches. */
import { bar, brokenNote, h, percent, token, visible } from '../draw.js';
import { MAX_TOKENS } from '../models.js';
import { applySettings, pick, random } from '../sampling.js';
import { describe } from '../settings.js';

const CHOICES = 10;
const RUN = 20;

export function writeView(page) {
    /** steps: tokens written so far, each with the choices that were open; ahead: the choices for the next token */
    let text = null, model = null, start = [], steps = [], ahead = null, selected = 0;
    let branches = [];

    const output = h('div', { className: 'view' });
    const next = page.action(() => (steps.length || ahead ? 'Next token' : 'Start writing'), () => page.writer, (m, run) => write(m, run, 1));
    const more = page.action(() => `Write ${RUN} tokens`, () => page.writer, (m, run) => write(m, run, RUN), 'btn-secondary');
    const undo = h('button', { type: 'button', className: 'btn btn-secondary', onclick: () => cut(steps.length - 1) }, 'Undo last token');
    const clear = h('button', { type: 'button', className: 'btn btn-secondary', onclick: () => { reset(); render(); } }, 'Start over');
    const element = h('div', {}, h('div', { className: 'actions' }, next, more, undo, clear, page.stopButton()), output);

    const ids = () => [...start, ...steps.map((s) => s.id)];
    const ended = () => steps.length > 0 && model.isEnd(steps.at(-1).id);

    function reset() {
        text = null;
        steps = [];
        ahead = null;
        branches = [];
        selected = 0;
    }

    async function open(m) {
        if (text !== page.text() || model !== m) {
            reset();
            start = page.encode(m, page.text());
            text = page.text();
            model = m;
        }
    }

    /** Ask the model what could come next, unless we already know. */
    async function look() {
        const [logits] = await model.next([ids()]);
        ahead = { logits, seen: ids().slice(1) };
        choices();
    }

    /** Work out the next token's choices under the current settings. */
    function choices() {
        const result = applySettings(ahead.logits, page.settings, ahead.seen);
        const point = random(page.seed, steps.length);
        const drawn = pick(result, point).id;
        const top = Array.from(applySettings(ahead.logits, { temperature: 1, topK: 0, topP: 1, penalty: 1 }).order.subarray(0, CHOICES));
        if (!top.includes(drawn)) top.push(drawn);
        Object.assign(ahead, { result, point, drawn, how: describe(page.settings), options: top.map((id) => ({ id, before: result.before[id], after: result.after[id] })) });
    }

    function add(id, byHand = false) {
        const { result, point, options, drawn, how } = ahead;
        const list = options.some((o) => o.id === id) ? options : [...options, { id, before: result.before[id], after: result.after[id] }];
        steps.push({ id, byHand, point, drawn, how, options: list, before: result.before[id] });
        ahead = null;
        selected = steps.length;
    }

    async function write(m, run, count) {
        await open(m);
        for (let i = 0; i < count && !run.stopped; i++) {
            if (start.length + steps.length >= MAX_TOKENS) return page.say(`This page stops at ${MAX_TOKENS} tokens. Start over, or shorten the text.`);
            if (ended()) return page.say('The model ended the text here. Undo the last token to try another way on.');
            if (!ahead) await look();
            if (run.stopped) break;
            add(ahead.drawn);
            render();
        }
        if (!ahead && !ended()) await look();
        render();
    }

    /** Remember the current text so that the student can come back to it. */
    function keep() {
        const key = (list) => list.map((s) => `${s.id},`).join(''); // the comma keeps 5,1 from matching the start of 5,12
        const mine = key(steps);
        branches = branches.filter((b) => !mine.startsWith(key(b)));
        if (steps.length && !branches.some((b) => key(b).startsWith(mine))) branches.push([...steps]);
        if (branches.length > 6) branches.shift();
    }

    function cut(length) {
        page.run(page.writer, async () => {
            keep();
            steps = steps.slice(0, length);
            ahead = null;
            await look();
            selected = steps.length;
            render();
        });
    }

    /** Put another token at a position, then write on for as long as the old text was. */
    function choose(at, id) {
        page.run(page.writer, async (m, run) => {
            const oldLength = steps.length;
            if (at < steps.length) {
                keep();
                steps = steps.slice(0, at);
                await look();
            }
            add(id, true);
            await write(m, run, Math.max(0, oldLength - steps.length));
            selected = at;
            render();
        });
    }

    function chip(step, i) {
        const label = model.word(step.id);
        const chipText = model.isEnd(step.id) ? '⏹ end of text' : label.includes('\n') ? visible(label) : label;
        const button = h('button', { type: 'button', className: `written${step.byHand ? ' by-hand' : ''}`, 'aria-pressed': String(i === selected), disabled: page.busy,
            title: `${visible(label)}: the model gave it ${percent(step.before)}${step.byHand ? ', chosen by you' : ''}`, onclick: () => { selected = i; render(); output.querySelector('[aria-pressed="true"]')?.focus(); } }, chipText);
        button.style.setProperty('--share', Math.sqrt(step.before).toFixed(3));
        return button;
    }

    function choiceTable(at) {
        const place = at < steps.length ? steps[at] : ahead;
        if (!place) return null;
        const chosen = at < steps.length ? place.id : null;
        const highest = Math.max(...place.options.flatMap((o) => [o.before, o.after]));
        return h('div', {},
            h('h3', {}, at < steps.length ? 'What else could have come here?' : 'What could come next?'),
            h('p', {}, at < steps.length ? 'Click another token to rewrite the text from this point. ' : 'Click a token to choose it yourself, or press “Next token” to pick at random. ', `Settings: ${place.how}.`),
            h('div', { className: 'choices' }, place.options.map((o) => h('button', { type: 'button', className: 'choice', disabled: page.busy || o.id === chosen, 'aria-pressed': String(o.id === chosen), onclick: () => choose(at, o.id) },
                h('span', {}, model.isEnd(o.id) ? '⏹ end of text' : token(model.word(o.id)), o.id === chosen ? h('small', {}, place.byHand ? ' your choice' : ' picked') : null),
                h('span', { className: 'pair' }, bar(o.before / highest, 'was'), bar(o.after / highest)),
                h('span', { className: 'numbers' }, `${percent(o.before)} → ${o.after === 0 ? 'cut' : percent(o.after)}`)))));
    }

    function render() {
        const current = text !== null && text === page.prompt && model && !model.closed && model.spec === page.writer;
        undo.disabled = page.busy || !current || !steps.length;
        clear.disabled = page.busy || !current;
        if (!current) {
            output.replaceChildren(h('p', { className: 'waiting' }, 'The text will appear here, one token at a time. Click any token to see what else could have come there.'));
            return;
        }
        const branchRow = (branch) => {
            const parts = branch.findIndex((s, i) => s.id !== steps[i]?.id);
            return h('button', { type: 'button', className: 'branch', disabled: page.busy, onclick: () => page.run(page.writer, async () => {
                keep();
                branches = branches.filter((b) => b !== branch);
                steps = [...branch];
                ahead = null;
                if (!ended()) await look();
                selected = steps.length;
                render();
            }) }, h('span', { className: 'shared' }, `… ${model.decode(branch.slice(Math.max(0, parts - 6), parts).map((s) => s.id))}`), h('strong', {}, model.decode(branch.slice(parts).map((s) => s.id))));
        };
        // A branch that the current text has grown past again is no longer another branch.
        const others = branches.filter((b) => b.some((s, i) => s.id !== steps[i]?.id));
        output.replaceChildren(
            h('div', { className: 'page-of-text' }, h('span', { className: 'given' }, text), steps.map((s, i) => chip(s, i)),
                ended() ? null : h('button', { type: 'button', className: 'written upcoming', 'aria-pressed': String(selected === steps.length), 'aria-label': 'The next token', disabled: page.busy, onclick: () => { selected = steps.length; render(); } }, '?')),
            h('p', { className: 'key' }, 'Stronger color: the model thought this token more likely. Underlined: chosen by you.'),
            brokenNote(steps.map((s) => model.word(s.id))) ?? '', choiceTable(selected) ?? '',
            others.length ? h('div', {}, h('h3', {}, 'Other branches'), h('p', {}, 'Click one to go back to it.'), h('div', { className: 'branches' }, others.map(branchRow))) : '');
    }

    function refresh() {
        if (ahead && !page.busy) choices();
        render();
    }

    render();
    return { element, refresh };
}
