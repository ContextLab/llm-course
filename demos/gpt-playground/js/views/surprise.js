/** Activity 6: how well a model predicts a text that a person wrote. */
import { brokenNote, h, percent, pills, token, visible, whole } from '../draw.js';
import { MAX_TOKENS } from '../models.js';
import { loss, perplexity } from '../sampling.js';

const TEXTS = [
    ['Everyday sentence', 'The dog chased the ball across the yard and brought it back to the boy.'],
    ['Same words, shuffled', 'Boy the ball yard it across brought the back the dog and the to chased.'],
    ['Famous speech', 'Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal.'],
    ['Grammatical nonsense', 'Colorless green ideas sleep furiously.'],
    ['Late surprise', 'She spread the warm bread with butter and socks.']
];

export function surpriseView(page) {
    const box = h('textarea', { id: 'own-text', className: 'form-input', rows: 3, value: TEXTS[0][1] });
    const view = h('div', { className: 'view' });
    const history = [];
    let result = null, selected = 0;
    const start = page.action(() => 'Measure the surprise', () => page.writer, measure);

    async function measure(model) {
        const text = box.value.trim();
        const ids = page.encode(model, text);
        if (ids.length < 3) return page.say('Write at least two words. The first token is not judged, because nothing comes before it.');
        // Place 0 is the start marker and place 1 the first token of the text.
        const judged = await model.judge(ids, 2);
        const tokens = judged.map((j) => ({ word: model.word(j.id), probability: j.probability, loss: loss(j.probability), expected: j.expected.map((e) => ({ word: model.word(e.id), probability: e.probability })) }));
        const losses = tokens.map((t) => t.loss);
        result = { text, model: model.spec.name, first: model.word(ids[1]), tokens, perplexity: perplexity(losses), average: losses.reduce((a, b) => a + b, 0) / losses.length };
        selected = losses.indexOf(Math.max(...losses));
        const old = history.findIndex((r) => r.text === text && r.model === result.model);
        if (old >= 0) history.splice(old, 1);
        history.unshift(result);
        history.length = Math.min(history.length, 8);
        render();
    }

    function render() {
        if (!result) {
            view.replaceChildren(h('p', { className: 'waiting' }, 'Each token will be colored by how surprised the model was to see it.'));
            return;
        }
        const t = result.tokens[selected];
        const chips = result.tokens.map((entry, i) => {
            const button = h('button', { type: 'button', className: 'written surprise', 'aria-pressed': String(i === selected), title: `${visible(entry.word)}: probability ${percent(entry.probability)}, loss ${entry.loss.toFixed(1)}`,
                onclick: () => { selected = i; render(); view.querySelector('[aria-pressed="true"]').focus(); } }, entry.word.includes('\n') ? visible(entry.word) : entry.word);
            button.style.setProperty('--share', Math.min(1, entry.loss / 12).toFixed(3));
            return button;
        });
        view.replaceChildren(
            h('div', { className: 'page-of-text' }, h('span', { className: 'given' }, result.first), chips),
            h('p', { className: 'key' }, 'Stronger orange: more surprising. The first token is not judged. Click any other token.'), brokenNote(result.tokens.map((entry) => entry.word)) ?? '',
            h('div', { className: 'two' },
                h('div', {}, h('h3', {}, 'At ', token(t.word)),
                    h('p', {}, `${result.model} gave it a probability of `, h('strong', {}, t.probability < 0.001 ? `${(t.probability * 100).toPrecision(2)}%` : percent(t.probability)), `, so the loss is −ln(${t.probability < 0.001 ? t.probability.toExponential(1) : t.probability.toFixed(3)}) = `, h('strong', {}, t.loss.toFixed(2)), '.'),
                    h('p', {}, 'It expected: ', t.expected.flatMap((e, i) => [i ? ', ' : '', token(e.word), ` ${percent(e.probability)}`]), '.')),
                h('div', {}, h('h3', {}, 'The whole text'),
                    h('p', {}, `Average loss over ${result.tokens.length} tokens: ${result.average.toFixed(2)}. Perplexity: e^${result.average.toFixed(2)} = `, h('strong', {}, result.perplexity < 100 ? result.perplexity.toFixed(1) : whole(result.perplexity)), '.'),
                    h('p', {}, `On average the model was as unsure as if it were choosing among ${result.perplexity < 10 ? result.perplexity.toFixed(1) : whole(result.perplexity)} equally likely tokens.`))),
            h('h3', {}, 'Texts measured so far'),
            h('div', { className: 'scroll' }, h('table', { className: 'plain' },
                h('thead', {}, h('tr', {}, ['Text', 'Model', 'Tokens', 'Perplexity'].map((c) => h('th', { scope: 'col' }, c)))),
                h('tbody', {}, history.map((r) => h('tr', {}, h('td', {}, r.text.length > 90 ? `${r.text.slice(0, 90)}…` : r.text), h('td', {}, r.model), h('td', {}, String(r.tokens.length)), h('td', {}, r.perplexity < 100 ? r.perplexity.toFixed(1) : whole(r.perplexity))))))));
    }

    render();
    const element = h('div', {}, h('label', { htmlFor: 'own-text', className: 'heading-label' }, `Your text (up to ${MAX_TOKENS} tokens)`), box, pills(TEXTS, (text) => { box.value = text; }, 'Example texts'),
        h('div', { className: 'actions' }, start, page.stopButton()), view);
    return { element, refresh: render };
}
