/** Activity 5: one prompt for a base model and for the same model after instruction tuning. */
import { h, pills } from '../draw.js';
import { BASE, INSTRUCT, MAX_TOKENS } from '../models.js';
import { applySettings, pick, random } from '../sampling.js';

const LENGTH = 90;
const SETTINGS = { temperature: 0.2, topK: 0, topP: 0.9, penalty: 1 };

const QUESTIONS = [
    'What is the capital of France?',
    'Give me three tips for sleeping better.',
    'Why is the sky blue?',
    'Explain what a language model is to a five-year-old.',
    ['The same question as a pattern', 'Question: What is the capital of Italy?\nAnswer: Rome\nQuestion: What is the capital of France?\nAnswer:']
];

export function compareView(page) {
    const box = h('textarea', { id: 'both-prompt', className: 'form-input', rows: 2, spellcheck: false, value: QUESTIONS[0] });
    let shown = null;
    const columns = h('div', { className: 'cards two-cards' });
    const start = page.action(() => 'Ask both models', () => (page.isLoaded(INSTRUCT) ? INSTRUCT : BASE), begin, 'btn-primary', [BASE, INSTRUCT]);

    async function begin(first, run) {
        const text = box.value.trimEnd();
        if (!text.trim()) return page.say('Type a prompt first.');
        shown = { text, base: { ids: [] }, instruct: { ids: [] } };
        render();
        await write(first, run);
        // Only one model is kept in memory, so the second one replaces the first.
        if (!run.stopped) await write(await page.load(first.spec === BASE ? INSTRUCT : BASE, run), run);
    }

    async function write(model, run) {
        const answer = shown[model.spec.key];
        const chat = model.spec === INSTRUCT ? model.encodeChat(shown.text) : null;
        const prompt = chat ? chat.ids : model.encode(shown.text);
        answer.received = chat ? chat.text : shown.text;
        if (prompt.length > MAX_TOKENS) return page.say(`That is ${prompt.length} tokens. Please use ${MAX_TOKENS} or fewer.`);
        while (answer.ids.length < LENGTH && !run.stopped) {
            const [scores] = await model.next([[...prompt, ...answer.ids]]);
            const id = pick(applySettings(scores, SETTINGS, [...prompt, ...answer.ids]), random(page.seed, answer.ids.length)).id;
            answer.done = model.isEnd(id);
            if (answer.done) break;
            answer.ids.push(id);
            answer.text = model.decode(answer.ids);
            render();
        }
        render();
    }

    function render() {
        const card = (spec, title, note) => {
            const a = shown?.[spec.key];
            return h('article', { className: 'card-text' }, h('h3', {}, title), h('small', {}, note),
                h('p', { className: 'prose' }, a && spec === BASE ? h('span', { className: 'given' }, shown.text) : null, a?.text ?? h('span', { className: 'given' }, a ? ' …' : 'Its reply will appear here.')),
                a?.text ? h('small', {}, a.done ? 'It ended the text itself.' : `${a.ids.length} tokens; this page stops at ${LENGTH}.`) : null,
                a?.received && spec === INSTRUCT ? h('details', {}, h('summary', {}, 'What it really received'), h('pre', { className: 'prompt-text' }, a.received)) : null);
        };
        columns.replaceChildren(card(BASE, 'Base model', 'SmolLM2: continues any text'), card(INSTRUCT, 'Instruct model', 'SmolLM2 Instruct: the same network, trained further on conversations'));
    }

    render();
    const element = h('div', {}, h('label', { htmlFor: 'both-prompt', className: 'heading-label' }, 'Prompt for both'), box, pills(QUESTIONS, (q) => { box.value = q; }, 'Example prompts'),
        h('div', { className: 'actions' }, start, page.stopButton()), columns,
        h('p', { className: 'source' }, 'Both use temperature 0.2, top-p 0.9 and the random seed below.'));
    return { element, refresh: render };
}
