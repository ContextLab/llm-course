/** Activity 4: few-shot prompting. Examples in the prompt show the model what to do. */
import { bar, h } from '../draw.js';
import { EXAMPLES, TASKS, answer, prompt } from '../tasks.js';

const COUNTS = [0, 1, 2, 4, 6];
const top = (scores) => {
    let best = 0;
    for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
    return best;
};

export function examplesView(page) {
    let task = TASKS[0], tested = null;
    const answers = [];

    const taskSelect = h('select', { id: 'task' }, TASKS.map((t) => h('option', { value: t.name }, t.name)));
    const count = h('input', { id: 'shots', className: 'form-range', type: 'range', min: 0, max: EXAMPLES, step: 1, value: 3 });
    const countText = h('output', { htmlFor: 'shots' });
    const word = h('input', { id: 'question', className: 'form-input', type: 'text', value: 'cat', maxLength: 60, autocomplete: 'off', spellcheck: false });
    const preview = h('pre', { className: 'prompt-text', 'aria-label': 'The prompt' });
    const replies = h('div', { className: 'view', role: 'status' });
    const chart = h('div', { className: 'view' });

    const askButton = page.action(() => 'Complete the last line', () => page.writer, ask);
    const testButton = page.action(() => 'Test on ten words', () => page.writer, test, 'btn-secondary');
    word.addEventListener('keydown', (event) => { if (event.key === 'Enter') askButton.click(); });

    const current = () => prompt(task.pairs.slice(0, Number(count.value)), word.value.trim());
    const show = () => {
        countText.textContent = count.value;
        preview.textContent = current();
    };
    taskSelect.addEventListener('change', () => { task = TASKS.find((t) => t.name === taskSelect.value); show(); drawTest(); });
    count.addEventListener('input', show);
    word.addEventListener('input', show);

    async function ask(model) {
        if (!word.value.trim()) return page.say('Type a word for the last line first.');
        const row = { word: word.value.trim(), count: Number(count.value), task: task.name, model: model.spec.name };
        row.answer = await answer(model, current(), top);
        answers.unshift(row);
        answers.length = Math.min(answers.length, 6);
        replies.replaceChildren(h('div', { className: 'scroll' }, h('table', { className: 'plain' },
            h('thead', {}, h('tr', {}, ['Model', 'Examples', 'Last line', 'Completion'].map((t) => h('th', { scope: 'col' }, t)))),
            h('tbody', {}, answers.map((a) => h('tr', {}, h('td', {}, a.model), h('td', {}, a.count ? `${a.count} × ${a.task.toLowerCase()}` : 'none'), h('td', {}, `${a.word} ->`), h('td', {}, h('strong', {}, a.answer || '(nothing)'))))))));
    }

    async function test(model, run) {
        const questions = task.pairs.slice(EXAMPLES);
        tested = { task, model: model.spec.name, scores: COUNTS.map((n) => ({ n, rows: [] })), total: questions.length };
        for (const score of tested.scores) {
            for (const [question, right] of questions) {
                if (run.stopped) return;
                const given = await answer(model, prompt(task.pairs.slice(0, score.n), question), top);
                score.rows.push({ question, right, given });
                drawTest();
            }
        }
    }

    function drawTest() {
        const last = tested?.scores.findLast((s) => s.rows.length);
        if (!last || tested.task !== task) return chart.replaceChildren();
        chart.replaceChildren(
            h('h3', {}, `${tested.model}: ${task.name.toLowerCase()} right, out of ${tested.total} words that are not in the examples`),
            h('div', { className: 'bars' }, tested.scores.flatMap(({ n, rows }) => {
                const right = rows.filter((r) => r.given === r.right).length;
                return [h('span', {}, `${n} example${n === 1 ? '' : 's'}`), bar(right / tested.total), h('span', { className: 'percent' }, rows.length ? `${right}${rows.length < tested.total ? '…' : ''}` : '–')];
            })),
            h('details', {}, h('summary', {}, `Its completions with ${last.n} example${last.n === 1 ? '' : 's'}`), h('ul', { className: 'columns' }, last.rows.map((r) =>
                h('li', {}, `${r.question} -> `, h('strong', {}, r.given || '(nothing)'), r.given === r.right ? ' ✓' : ` ✗ (expected ${r.right})`)))));
    }

    show();
    const element = h('div', {},
        h('div', { className: 'two' },
            h('div', { className: 'controls' },
                h('label', { htmlFor: 'task' }, 'Examples of'), taskSelect,
                h('label', { htmlFor: 'shots' }, 'How many examples: ', countText), count,
                h('label', { htmlFor: 'question' }, 'Word on the last line'), word),
            h('div', {}, h('h3', {}, 'What the model receives'), preview)),
        h('div', { className: 'actions' }, askButton, testButton, page.stopButton()), replies, chart);
    return { element, refresh: drawTest };
}
