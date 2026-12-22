/** Tab 4: what each method is good for. */
import { averageGlove, METHODS, methodById } from './methods.js';
import { spearman } from './stats.js';
import { $, h, two } from './ui.js';

const FACTS = {
    tfidf: { one: 'word count table per text', learned: 'Nothing about meaning, only how common each word is', order: 'No', context: 'No',
        use: 'Exact names, codes and rare terms. A quick baseline that anyone can check by hand. Often combined with a sentence model for search.' },
    glove: { one: 'vector per word, averaged', learned: 'Which words occur near each other in 6 billion words (2014)', order: 'No', context: 'No',
        use: 'Questions about single words: similar words, analogies, bias. Tiny devices, since a lookup needs no neural network.' },
    bert: { one: 'vector per token, in its sentence', learned: 'To guess hidden words from both sides (2018)', order: 'Yes', context: 'Yes',
        use: 'Questions about a word in its sentence, such as which meaning is used. A starting point for training your own classifier. Not for comparing whole sentences by averaging.' },
    minilm: { one: 'vector per sentence', learned: 'To match pairs of texts that belong together, over 1 billion pairs (2021)', order: 'Yes', context: 'Yes',
        use: 'Comparing sentences and short passages: search, grouping, finding duplicates. It was made for up to 256 tokens (roughly 200 words), so split longer texts.' }
};

/** Milliseconds per sentence, averaged over 300 sentences. */
function lookupTime(embed, texts) {
    const start = performance.now();
    for (const text of texts.slice(0, 300)) embed(text);
    return Math.max(0.001, (performance.now() - start) / 300);
}

export class ChooseView {
    constructor({ store, live }) {
        Object.assign(this, { store, live });
        this.human = store.pairs.map((p) => p[2]);
    }

    refresh() {
        const time = (id) => {
            const t = id === 'tfidf' ? lookupTime((text) => this.store.tfidf.vector(text), this.store.texts)
                : id === 'glove' ? this.live.ready('glove') && lookupTime((text) => averageGlove(this.live.glove, text), this.store.texts) : this.live.speed(id);
            return t ? `${t < 0.1 ? 'Under 0.1' : t < 10 ? t.toFixed(1) : Math.round(t)} milliseconds on this computer`
                : id === 'glove' ? 'Load it below to measure' : 'Load it below and try your own sentences to measure';
        };
        $('options').replaceChildren(...METHODS.map((m) => {
            const f = FACTS[m.id];
            const facts = [
                ['Gives you', `One ${f.one}${m.length ? ` (${m.length} numbers)` : ''}`], ['Learned', f.learned],
                ['Sees word order', f.order], ['“bank” depends on context', f.context],
                ['Agreement with people', `${two(spearman(this.store.scores(m.id), this.human))} (tab 3)`],
                ['Download here', m.id === 'tfidf' ? 'None' : typeof m.megabytes === 'number' ? `${m.megabytes} MB` : `${m.megabytes.wasm} or ${m.megabytes.webgpu} MB`],
                ['Time per sentence', time(m.id)]
            ];
            return h('article', { className: `option ${m.color}` }, h('h3', {}, methodById[m.id].name), h('p', {}, h('strong', {}, 'Good for: '), f.use),
                h('dl', {}, facts.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))));
        }));
    }
}
