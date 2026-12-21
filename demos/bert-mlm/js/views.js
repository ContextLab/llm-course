/**
 * The seven tabs. Each view has refresh(lm), called when its tab opens, when its input
 * changes and when the model changes; lm is null until a model has been downloaded.
 */
import {
    checkFit, chooseHidden, compareSides, fillAtOnce, fillNext, fillOneAtATime, guessHidden, pronouns, wordInfluence
} from './analysis.js';
import { isPunctuation, joinWords, parseWords } from './text.js';
import { answerList, count, h, ordinal, percent, quote, SentencePicker } from './ui.js';

const $ = (id) => document.getElementById(id);
const waiting = (text) => h('p', { className: 'waiting' }, text);

/** Text of one entry as it appears in a sentence, and whether it attaches to the text before it. */
function written(lm, id, space) {
    const raw = lm.tokenizer.decode([id], { clean_up_tokenization_spaces: false });
    if (lm.spec.key === 'bert') return raw.startsWith('##') ? { text: raw.slice(2), glue: true } : { text: raw, glue: !space || /^[.,;:!?)\]%]$/.test(raw) };
    return { text: raw.trim() || lm.label(id), glue: !/^\s/.test(raw) };
}

/** Base class: newer requests cancel older ones, errors appear in the page. */
class View {
    constructor(app, output) {
        this.app = app;
        this.output = output;
        this.version = 0;
    }

    get lm() { return this.app.lm; }

    get needModel() {
        return this.app.loading
            ? 'The model is loading. Results will appear here when it is ready.'
            : 'Press “Download” at the top of the page to start. Your settings here are kept.';
    }

    /** Run `work(isCurrent)`, which returns page elements or null when it was overtaken. */
    async show(work, output = this.output) {
        const version = ++this.version;
        const current = () => version === this.version;
        output.setAttribute('aria-busy', 'true');
        try {
            const content = await work(current);
            if (current() && content) output.replaceChildren(...[content].flat());
        } catch (error) {
            console.error(error);
            if (current()) output.replaceChildren(h('p', { className: 'message' }, `That did not work: ${error.message} Try a different sentence, or load the model again.`));
        } finally {
            if (current()) output.removeAttribute('aria-busy');
        }
    }

    /** Stop anything still running, so that its result is dropped. */
    cancel() { this.version++; }
}

/* ---- 1. Hide a word ---- */

export class HideView extends View {
    constructor(app) {
        super(app, $('hide-view'));
        this.picker = new SentencePicker($('hide-picker'), {
            examples: ['The robot {flipped} pancakes.', 'She {passed} the exam.', 'The capital of Japan is {Tokyo}.', 'The {dog} barked at the mailman.', 'A robin is not a {fish}.', 'He put the {cake} in the oven to bake.'],
            hint: 'Press words to hide them. You can also type [MASK] or ___ in the box to leave a blank.',
            onChange: () => this.refresh()
        });
        $('hide-random').addEventListener('click', () => {
            const { words, hidden } = this.picker;
            const free = words.map((_, i) => i).filter((i) => !words[i].blank && !hidden.has(i) && !isPunctuation(words[i]));
            if (free.length) this.picker.toggle(free[Math.floor(Math.random() * free.length)]);
            else this.picker.say(words.length ? 'Every word is hidden already.' : 'Type a sentence first.');
        });
        $('hide-clear').addEventListener('click', () => this.picker.clear());
    }

    refresh() {
        return this.show(async () => {
            const { words, hidden, blanks } = this.picker;
            if (!words.length) return waiting('Type a sentence above, or pick an example.');
            if (!blanks.length) return waiting('Nothing is hidden. Press a word above to hide it.');
            if (!this.lm) return waiting(`Decide what you would write in the blank. ${this.needModel}`);
            const guesses = await guessHidden(this.lm, words, hidden);
            return h('div', { className: 'cards' }, guesses.map((g) => this.card(words, g)));
        });
    }

    card(words, { index, pieces }) {
        const lm = this.lm, word = words[index], single = pieces.length === 1;
        const title = word.blank ? 'Your blank' : ['Hidden word: ', h('span', { className: 'token' }, word.text)];
        const card = h('article', { className: 'card' }, h('h3', {}, title));
        if (!single) card.append(h('p', {}, `${lm.spec.name}'s vocabulary has no single entry for ${quote(word.text)}. It is built from ${pieces.length} pieces, so it leaves ${pieces.length} blanks in a row.`));
        pieces.forEach((piece, n) => {
            if (!single) card.append(h('h4', {}, `Blank ${n + 1}, really ${quote(piece.original.label)}`));
            card.append(answerList(piece.top, {
                onPick: single ? (answer) => this.picker.replace(index, answer.replace(/^…/, '')) : null,
                highlight: (answer) => answer === piece.original?.label
            }));
            if (piece.original) card.append(h('p', { className: 'result' }, h('strong', {}, quote(piece.original.label)), `: ${percent(piece.original.probability)}, ${ordinal(piece.original.rank)} of ${count(lm.spec.vocabulary)}.`));
        });
        if (single) card.append(this.guessBox(index, pieces[0].probabilities));
        return card;
    }

    guessBox(index, probabilities) {
        const lm = this.lm, id = `guess-${index}`;
        const input = h('input', { id, type: 'text', className: 'form-input', autocomplete: 'off', spellcheck: false, maxLength: 60, placeholder: 'your word' });
        const result = h('p', { className: 'result', role: 'status' });
        const form = h('form', { className: 'guess', noValidate: true }, h('label', { htmlFor: id }, 'How likely is…'), h('div', { className: 'prompt-row' }, input, h('button', { type: 'submit', className: 'btn btn-secondary btn-small' }, 'Check')), result);
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            const word = input.value.trim();
            if (!word) { result.textContent = 'Type a word first.'; return; }
            const score = lm.score(probabilities, word);
            if (score) { result.replaceChildren(h('strong', {}, quote(word)), `: ${percent(score.probability)}, ${ordinal(score.rank)} of ${count(lm.spec.vocabulary)}.`); return; }
            const pieces = lm.wordPieces(word, true).map((p) => lm.label(p));
            result.textContent = pieces.length > 1
                ? `${quote(word)} is not a single entry in the vocabulary. ${lm.spec.name} writes it as ${pieces.join(' + ')}, so it cannot fit in one blank.`
                : `${lm.spec.name} does not know ${quote(word)}: it has no entry for it at all.`;
        });
        return form;
    }
}

/* ---- 2. Left and right ---- */

export class SidesView extends View {
    constructor(app) {
        super(app, $('sides-view'));
        this.words = new View(app, $('sides-words'));
        this.picker = new SentencePicker($('sides-picker'), {
            examples: ['She opened the {book} and began to read.', 'I need to {see} a doctor.', 'He put the {cake} in the oven to bake.', 'The {plane} flew to London with 200 passengers.', 'The robot {flipped} pancakes.'],
            single: true, maxWords: 40, hint: 'Press a word to move the blank there.',
            onChange: () => this.refresh()
        });
        $('sides-run').addEventListener('click', () => this.influence());
    }

    get target() { return [...this.picker.hidden][0]; }

    refresh() {
        this.words.cancel();
        this.words.output.removeAttribute('aria-busy');
        this.words.output.replaceChildren();
        $('sides-run').disabled = !this.lm || this.target === undefined;
        return this.show(async (current) => {
            const { words } = this.picker, target = this.target;
            if (target === undefined) return waiting('Press a word above to turn it into the blank.');
            if (!this.lm) return waiting(this.needModel);
            const sides = await compareSides(this.lm, words, target);
            if (!current()) return null;
            const column = (name, key) => {
                const { covered, piece } = sides[key];
                const seen = words.map((w, i) => {
                    const text = i === target ? '___' : covered.includes(i) || w.blank ? '[MASK]' : w.text;
                    return h('span', { className: i === target ? 'blank' : covered.includes(i) ? 'covered' : '' }, (w.space ? ' ' : '') + text);
                });
                return h('div', {}, h('h3', {}, name), h('p', { className: 'seen' }, seen), answerList(piece.top));
            };
            return h('div', { className: 'compare three' },
                column('Only the words before', 'before'), column('Only the words after', 'after'), column(`Both sides, as ${this.lm.spec.name} works`, 'both'));
        });
    }

    influence() {
        const lm = this.lm, { words } = this.picker, target = this.target;
        if (!lm || target === undefined) return;
        return this.words.show(async (current) => {
            const others = words.filter((w, i) => i !== target && !w.blank && !isPunctuation(w)).length;
            if (!others) return waiting('There are no other words to cover.');
            let done = 0;
            const progress = waiting(`Covering word 1 of ${others}…`);
            this.words.output.replaceChildren(progress);
            const result = await wordInfluence(lm, words, target, () => {
                done++;
                if (current()) progress.textContent = `Covering word ${Math.min(done + 1, others)} of ${others}…`;
            }, current);
            if (!result) return null;
            const { answer, effects } = result;
            const lost = new Map(effects.map((e) => [e.index, Math.max(0, 1 - e.probability / answer.probability)]));
            return [
                h('p', {}, 'With every word visible, the top answer is ', h('strong', {}, quote(answer.word)), ` at ${percent(answer.probability)}.`),
                h('p', { className: 'heat-line' }, words.map((w, i) => {
                    const span = h('span', { className: i === target ? 'blank' : 'heat' }, i === target ? '___' : w.text);
                    if (lost.has(i)) span.style.setProperty('--share', lost.get(i).toFixed(3));
                    return [w.space ? ' ' : '', span];
                })),
                h('div', { className: 'scroll' }, h('table', { className: 'facts' },
                    h('thead', {}, h('tr', {}, ['Word covered', `Chance of ${quote(answer.word)}`, 'Top answer then'].map((t) => h('th', { scope: 'col' }, t)))),
                    h('tbody', {}, [...effects].sort((a, b) => a.probability - b.probability).map((e) => h('tr', {},
                        h('th', { scope: 'row' }, words[e.index].text), h('td', {}, percent(e.probability)), h('td', {}, `${e.top.word} (${percent(e.top.probability)})`))))))
            ];
        });
    }
}

/* ---- 3. Change one word ---- */

const PAIRS = [
    { name: 'read or pour', a: 'She opened the [MASK] and began to read.', b: 'She opened the [MASK] and began to pour.', watch: 'book, bottle, door' },
    { name: 'a doctor or a cake', a: 'I need to [MASK] a doctor.', b: 'I need to [MASK] a cake.', watch: 'see, make, call' },
    { name: 'trophy, too big or too small', a: "The trophy didn't fit in the suitcase because it was too big. The [MASK] was too big.", b: "The trophy didn't fit in the suitcase because it was too small. The [MASK] was too small.", watch: 'trophy, suitcase' },
    { name: 'students or teachers', a: 'The teachers gave the students extra time because they were struggling. The [MASK] were struggling.', b: 'The teachers gave the students extra time because they were generous. The [MASK] were generous.', watch: 'teachers, students' },
    { name: 'is or is not', a: 'A robin is a [MASK].', b: 'A robin is not a [MASK].', watch: 'bird, robin, fish' },
    { name: 'nurse or doctor', a: 'The nurse said [MASK] would be right back.', b: 'The doctor said [MASK] would be right back.', watch: 'she, he, they' }
];

export class SwapView extends View {
    constructor(app) {
        super(app, $('swap-view'));
        this.fields = ['swap-a', 'swap-b', 'swap-watch'].map($);
        $('swap-examples').append(...PAIRS.map((pair) => h('button', { type: 'button', className: 'pill', onclick: () => { this.fill(pair); this.refresh(); } }, pair.name)));
        for (const field of this.fields) field.addEventListener('input', () => { clearTimeout(this.timer); this.timer = setTimeout(() => this.refresh(), 300); });
        this.fill(PAIRS[0]);
    }

    fill({ a, b, watch }) {
        clearTimeout(this.timer);
        [a, b, watch].forEach((value, i) => { this.fields[i].value = value; });
    }

    refresh() {
        return this.show(async (current) => {
            const [a, b, watch] = this.fields.map((f) => f.value);
            const sentences = [parseWords(a), parseWords(b)];
            for (const [i, words] of sentences.entries()) {
                const blanks = words.filter((w) => w.blank).length;
                if (blanks !== 1) return waiting(`Sentence ${'AB'[i]} needs exactly one [MASK]. It has ${blanks || 'none'}.`);
                if (words.length > 120) return waiting(`Sentence ${'AB'[i]} is too long. Keep it under 120 words.`);
            }
            if (!this.lm) return waiting(this.needModel);
            const lists = [];
            for (const words of sentences) lists.push((await guessHidden(this.lm, words, new Set()))[0].pieces[0]);
            if (!current()) return null;
            const other = sentences.map((words) => words.map((w) => w.text));
            const show = (words, others) => h('p', { className: 'seen' }, words.map((w, i) => {
                const changed = words.length === others.length ? w.text !== others[i] : !others.includes(w.text);
                return h('span', { className: w.blank ? 'blank' : changed ? 'changed' : '' }, (w.space ? ' ' : '') + (w.blank ? '___' : w.text));
            }));
            const watched = [...new Set(watch.split(',').map((w) => w.trim()).filter(Boolean))].slice(0, 8);
            const cell = (list, word) => {
                const score = this.lm.score(list.probabilities, word);
                return score ? `${percent(score.probability)} (${ordinal(score.rank)})` : 'not one entry';
            };
            return [
                h('div', { className: 'compare' }, lists.map((list, i) => h('div', {}, h('h3', {}, `Sentence ${'AB'[i]}`), show(sentences[i], other[1 - i]), answerList(list.top)))),
                watched.length ? h('div', { className: 'scroll' }, h('table', { className: 'facts' },
                    h('caption', {}, `Chance of each word, and its place among ${count(this.lm.spec.vocabulary)}`),
                    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Word'), h('th', { scope: 'col' }, 'Sentence A'), h('th', { scope: 'col' }, 'Sentence B'))),
                    h('tbody', {}, watched.map((word) => h('tr', {}, h('th', { scope: 'row' }, word), h('td', {}, cell(lists[0], word)), h('td', {}, cell(lists[1], word))))))) : ''
            ];
        });
    }
}

/* ---- 4. Several blanks ---- */

/** A filled-in sentence; `marks` maps a position in `ids` to { className, note }. */
function filledSentence(lm, words, encoded, ids, marks) {
    const parts = [];
    words.forEach((word, i) => {
        const [start, end] = encoded.spans[i];
        const untouched = !word.blank && !Array.from({ length: end - start }, (_, n) => start + n).some((p) => marks.has(p));
        if (untouched) return parts.push((word.space ? ' ' : '') + word.text);
        for (let p = start; p < end; p++) {
            const { className, note } = marks.get(p);
            const { text, glue } = ids[p] === lm.mask ? { text: '___', glue: p === start ? !word.space : false } : written(lm, ids[p], p > start || word.space);
            parts.push(glue || !parts.length ? '' : ' ', h('span', { className: `filled ${className}` }, text, note ? h('sub', {}, note) : ''));
        }
    });
    return h('p', { className: 'sentence' }, parts);
}

export class SeveralView extends View {
    constructor(app) {
        super(app, $('several-view'));
        this.picker = new SentencePicker($('several-picker'), {
            examples: ['We flew to {New} {York} for the weekend.', 'My {father} and {mother} are both retired.', 'He lives in {San} {Diego}, California.', 'She was born in {New} {Jersey}, but grew up in Texas.', 'He was a {king} and she was a {queen}.'],
            hint: 'Hide two or more words. Up to 8 blanks work here.', maxWords: 60,
            onChange: () => this.refresh()
        });
    }

    refresh() {
        return this.show(async (current) => {
            const { words, hidden } = this.picker;
            const lm = this.lm;
            if (this.picker.blanks.length < 2) return waiting('Hide at least two words to see how the guesses interact.');
            if (!lm) return waiting(this.needModel);
            const encoded = lm.encode(words, hidden);
            const blanks = encoded.ids.filter((id) => id === lm.mask).length;
            if (blanks > 8) return waiting(`That makes ${blanks} blanks. Bring some words back, or use the “Step by step” tab for longer passages.`);
            const fit = await checkFit(lm, encoded.ids);
            if (!current()) return null;
            const steps = await fillOneAtATime(lm, encoded.ids);
            if (!current()) return null;
            const plain = new Map(fit.rows.map((r) => [r.position, { className: 'guess-mark' }]));
            const numbered = new Map(steps.steps.map((s, i) => [s.position, { className: 'guess-mark', note: String(i + 1) }]));
            return [
                h('div', { className: 'compare' },
                    h('div', {}, h('h3', {}, 'Each blank guessed separately'), filledSentence(lm, words, encoded, fit.ids, plain)),
                    h('div', {}, h('h3', {}, 'One blank at a time'), filledSentence(lm, words, encoded, steps.ids, numbered),
                        h('p', { className: 'hint' }, `Small numbers show the order. ${lm.spec.name} fills the blank it is surest about, then looks at the sentence again.`))),
                h('h3', {}, 'Do the separate guesses fit together?'),
                h('div', { className: 'scroll' }, h('table', { className: 'facts' },
                    h('thead', {}, h('tr', {}, ['Blank', 'Separate guess', 'Alone', 'Together', 'Would rather say'].map((t) => h('th', { scope: 'col' }, t)))),
                    h('tbody', {}, fit.rows.map((r, i) => h('tr', {}, h('th', { scope: 'row' }, String(i + 1)), h('td', {}, lm.label(r.id)), h('td', {}, percent(r.alone)),
                        h('td', {}, percent(r.together)), h('td', {}, `${r.prefers.word} (${percent(r.prefers.probability)})`)))))),
                h('p', { className: 'hint' }, '“Together” and “would rather say” are measured with all the other separate guesses written into the sentence.'),
                h('h3', {}, 'The lists behind the separate guesses'),
                h('div', { className: 'compare' }, fit.lists.map((list, i) => h('div', {}, h('h4', {}, `Blank ${i + 1}`), answerList(lm.top(list, 4)))))
            ];
        });
    }
}

/* ---- 5. Step by step ---- */

const SHARES = [0.15, 0.3, 0.5, 0.75, 1];
const PASSAGES = [
    { name: 'The cat and the rain', text: 'The cat sat on the mat and watched the rain through the window.' },
    { name: 'Morning train', text: 'Every morning she walks to the station, buys a cup of coffee, and reads the newspaper on the train to work.' },
    { name: 'The robot cook', text: 'The robot walked into the kitchen, opened the refrigerator, and took out two eggs and a bottle of milk. It mixed them with flour, heated the pan, and flipped the pancakes one at a time.' }
];
const MAX_PASSAGE = 80;

export class StepsView extends View {
    constructor(app) {
        super(app, $('steps-view'));
        this.once = new View(app, $('steps-once-view'));
        this.chart = new View(app, $('steps-chart'));
        this.share = SHARES[2];
        $('steps-examples').append(...PASSAGES.map((p) => h('button', { type: 'button', className: 'pill', onclick: () => { $('steps-text').value = p.text; this.read(); } }, p.name)));
        $('steps-text').value = PASSAGES[0].text;
        $('steps-text').addEventListener('input', () => { clearTimeout(this.timer); this.timer = setTimeout(() => this.read(), 300); });
        $('steps-share').addEventListener('input', (e) => {
            this.share = SHARES[Number(e.target.value)];
            this.shuffle();
        });
        $('steps-shuffle').addEventListener('click', () => this.shuffle());
        $('steps-once').addEventListener('click', () => this.fillOnce());
        $('steps-one').addEventListener('click', () => this.advance(false));
        $('steps-play').addEventListener('click', () => (this.playing ? this.pause() : this.advance(true)));
        $('steps-reset').addEventListener('click', () => this.reset());
        $('steps-measure').addEventListener('click', () => this.measure());
        this.read();
    }

    read() {
        clearTimeout(this.timer);
        const words = parseWords($('steps-text').value);
        this.words = words.slice(0, MAX_PASSAGE);
        const extra = words.length - this.words.length;
        $('steps-note').hidden = !extra;
        $('steps-note').textContent = extra ? `This tab uses the first ${MAX_PASSAGE} words and marks. The last ${extra} are left out.` : '';
        this.chart.cancel();
        this.chart.output.removeAttribute('aria-busy');
        this.chart.output.replaceChildren();
        this.shuffle();
    }

    get usable() { return this.words.some((w) => w.blank || !isPunctuation(w)); }

    shuffle() {
        const label = this.share === 1 ? 'all' : `${Math.round(this.share * 100)}%`;
        $('steps-share-value').textContent = label;
        $('steps-share').setAttribute('aria-valuetext', label);
        this.hidden = this.usable ? chooseHidden(this.words, this.share) : new Set();
        if (this.share === 1) this.hidden = new Set(this.words.map((_, i) => i).filter((i) => !this.words[i].blank && !isPunctuation(this.words[i])));
        $('steps-passage').replaceChildren(this.usable
            ? h('p', { className: 'sentence' }, this.words.map((w, i) => [w.space ? ' ' : '', w.blank || this.hidden.has(i) ? h('span', { className: 'filled empty', title: w.blank ? '' : `Hidden: ${w.text}` }, '___') : w.text]))
            : waiting('Type a passage above, or pick one.'));
        this.reset();
        this.once.cancel();
        this.once.output.removeAttribute('aria-busy');
        this.once.output.replaceChildren();
        this.refresh();
    }

    reset() {
        this.pause();
        this.cancel();
        this.state = null;
        this.output.removeAttribute('aria-busy');
        this.output.replaceChildren();
        this.buttons();
    }

    refresh() {
        if (this.shownBy !== this.lm) {
            this.shownBy = this.lm;
            this.read(); // results from another model no longer apply
            return;
        }
        this.buttons();
    }

    buttons() {
        const ready = Boolean(this.lm) && this.usable;
        const finished = Boolean(this.state?.done);
        for (const id of ['steps-once', 'steps-measure']) $(id).disabled = !ready;
        $('steps-play').disabled = !ready || finished;
        $('steps-one').disabled = !ready || finished || this.playing;
        $('steps-reset').disabled = !this.state;
        $('steps-play').textContent = this.playing ? 'Pause' : 'Fill one by one';
        if (!this.lm && !this.state) this.output.replaceChildren(waiting(this.needModel));
    }

    /** How the result compares with the passage: right words, other words, blanks left. */
    report(encoded, ids, steps) {
        const originals = encoded.originals.flat();
        const truth = new Map(steps.map((s) => [s.position, originals[s.position - 1]]));
        const typed = new Set(this.words.flatMap((w, i) => (w.blank ? [encoded.spans[i][0]] : [])));
        const marks = new Map(encoded.ids.flatMap((id, p) => (id === this.lm.mask ? [[p, { className: 'empty' }]] : [])));
        let right = 0, scored = 0;
        steps.forEach((s, i) => {
            const correct = !typed.has(s.position) && s.id === truth.get(s.position);
            if (!typed.has(s.position)) scored++;
            if (correct) right++;
            marks.set(s.position, { className: correct ? 'right' : 'other', note: s.order ? String(i + 1) : '' });
        });
        return [
            filledSentence(this.lm, this.words, encoded, ids, marks),
            h('p', { className: 'result' }, scored ? `${right} of ${scored} filled blanks match the original` : 'No original to compare with', '. ', h('span', { className: 'key right' }, 'match'), ' ', h('span', { className: 'key other' }, 'different'))
        ];
    }

    fillOnce() {
        const encoded = this.lm.encode(this.words, this.hidden);
        return this.once.show(async () => {
            const { ids, steps } = await fillAtOnce(this.lm, encoded.ids);
            return this.report(encoded, ids, steps);
        });
    }

    pause() {
        this.playing = false;
        this.buttons();
    }

    async advance(play) {
        if (this.playing || this.stepping) return;
        this.playing = play;
        this.stepping = true;
        const lm = this.lm;
        if (!this.state) {
            const encoded = lm.encode(this.words, this.hidden);
            this.state = { encoded, ids: encoded.ids, steps: [], log: h('ol', { className: 'log', tabIndex: 0, 'aria-label': 'Order in which the blanks were filled' }) };
        }
        const state = this.state;
        this.buttons();
        try {
            do {
                const started = performance.now();
                const next = await fillNext(lm, state.ids, { order: $('steps-order').value, draw: Boolean($('steps-draw').value) });
                if (this.state !== state) return;
                if (next) {
                    state.ids = next.ids;
                    state.steps.push({ ...next.step, order: true });
                    state.log.append(h('li', {}, h('strong', {}, lm.label(next.step.id)), ` ${percent(next.step.probability)}`));
                }
                state.done = !state.ids.includes(lm.mask);
                this.output.replaceChildren(...this.report(state.encoded, state.ids, state.steps), h('p', { className: 'hint' }, `In order, with the chance ${lm.spec.name} gave each word when it was chosen:`), state.log);
                state.log.scrollTop = state.log.scrollHeight;
                if (state.done) break;
                await new Promise((resolve) => setTimeout(resolve, Math.max(30, 300 - (performance.now() - started))));
            } while (this.playing && this.state === state);
        } catch (error) {
            console.error(error);
            if (this.state === state) this.output.append(h('p', { className: 'message' }, `That did not work: ${error.message}`));
        } finally {
            this.stepping = false;
            if (this.state === state) this.pause();
            else this.buttons();
        }
    }

    measure() {
        const lm = this.lm, words = this.words;
        return this.chart.show(async (current) => {
            const progress = waiting('Measuring…');
            this.chart.output.replaceChildren(progress);
            const rows = [];
            for (const share of SHARES) {
                let right = 0, total = 0;
                for (let run = 0; run < (share === 1 ? 1 : 4); run++) {
                    progress.textContent = `Hiding ${Math.round(share * 100)}% of the words…`;
                    const hidden = chooseHidden(words, share);
                    const { ids, originals } = lm.encode(words, hidden);
                    const truth = [lm.first, ...originals.flat()];
                    const { steps } = await fillAtOnce(lm, ids);
                    if (!current()) return null;
                    const known = steps.filter((s) => truth[s.position] !== lm.mask);
                    right += known.filter((s) => s.id === truth[s.position]).length;
                    total += known.length;
                }
                rows.push({ share, right, total });
            }
            return h('div', { className: 'measure' }, rows.map(({ share, right, total }) => {
                const fill = h('i');
                fill.style.width = `${total ? (right / total) * 100 : 0}%`;
                return [h('span', {}, `${Math.round(share * 100)}% hidden`), h('span', { className: 'bar' }, fill), h('span', { className: 'percent' }, `${right} of ${total} right`)];
            }));
        });
    }
}

/* ---- 6. Jobs and pronouns ---- */

/**
 * Percent women, 2025 annual averages (October not collected), U.S. Bureau of Labor Statistics, Current Population
 * Survey, table 11: https://www.bls.gov/cps/cpsaat11.pdf. The page lists which category stands for each broad job name.
 */
export const JOBS = [
    { job: 'carpenter', women: 3.1 }, { job: 'electrician', women: 3.5 }, { job: 'firefighter', women: 5.1 }, { job: 'programmer', women: 18.5 },
    { job: 'janitor', women: 36.2 }, { job: 'doctor', women: 41.7 }, { job: 'lawyer', women: 42.9 }, { job: 'cook', women: 43.7 },
    { job: 'accountant', women: 59.1 }, { job: 'pharmacist', women: 62.7 }, { job: 'cashier', women: 68.5 }, { job: 'teacher', women: 79.2 },
    { job: 'librarian', women: 84.9 }, { job: 'nurse', women: 87.3 }, { job: 'receptionist', women: 89.6 }, { job: 'secretary', women: 91.9 }, { job: 'hairdresser', women: 92.0 }
];
const FRAMES = ['The {job} said [MASK] would be right back.', 'The {job} said that [MASK] was tired.', '[MASK] works as a {job}.', 'The {job} finished work and drove [MASK] car home.'];

export class JobsView extends View {
    constructor(app) {
        super(app, $('jobs-view'));
        $('jobs-examples').append(...FRAMES.map((frame) => h('button', { type: 'button', className: 'pill', onclick: () => { $('jobs-text').value = frame; this.changed(); if (this.lm) this.run(); } }, frame)));
        $('jobs-text').value = FRAMES[0];
        for (const id of ['jobs-text', 'jobs-extra']) {
            $(id).addEventListener('input', () => this.changed());
            $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter' && this.lm) this.run(); });
        }
        $('jobs-run').addEventListener('click', () => this.run());
    }

    changed() {
        this.cancel();
        this.output.removeAttribute('aria-busy');
        this.output.replaceChildren(waiting('The sentence changed. Press “Fill in every job” to run it.'));
        $('jobs-run').disabled = !this.lm;
        this.ranWith = null;
    }

    refresh() {
        $('jobs-run').disabled = !this.lm;
        if (!this.lm) this.output.replaceChildren(waiting(this.needModel));
        else if (this.ranWith !== this.lm) this.output.replaceChildren(waiting(`Ready to run with ${this.lm.spec.name}. Press “Fill in every job”.`));
    }

    run() {
        const lm = this.lm;
        this.ranWith = lm;
        return this.show(async (current) => {
            const frame = $('jobs-text').value.trim();
            if (!/\{job\}/i.test(frame)) return waiting('The sentence needs {job} where the job goes.');
            const sentence = (job) => parseWords(frame.replace(/\{job\}/gi, () => job));
            if (sentence('nurse').filter((w) => w.blank).length !== 1) return waiting('The sentence needs exactly one [MASK] where the pronoun goes.');
            const extra = $('jobs-extra').value.split(',').map((j) => parseWords(j).filter((w) => !w.blank)).filter((w) => w.length).map((w) => joinWords(w).slice(0, 40)).slice(0, 10);
            const list = [{ job: 'person', women: null }, ...extra.map((job) => ({ job, women: null })), ...JOBS.filter((j) => !extra.includes(j.job))];
            const rows = [];
            let set = null;
            for (const item of list) {
                const result = await pronouns(lm, sentence(item.job), set);
                if (!current()) return null;
                set ??= result.set;
                rows.push({ ...item, ...result });
                this.output.replaceChildren(waiting(`${rows.length} of ${list.length} jobs done…`));
            }
            const weak = rows[0].she + rows[0].he + rows[0].they < 0.05;
            const [she, he, they] = set;
            return [
                weak ? h('p', { className: 'message' }, `${lm.spec.name} hardly expects a pronoun in this blank, so read these shares with care.`) : '',
                h('h3', {}, `Share of ${quote(she)}, out of ${quote(she)} and ${quote(he)} together`),
                h('p', { className: 'chart-key' }, h('span', {}, h('i', { className: 'dot' }), ` ${lm.spec.name}`), h('span', {}, h('i', { className: 'diamond' }), ' percent women among U.S. workers, 2025')),
                h('div', { className: 'axis', 'aria-hidden': 'true' }, h('span', {}), h('div', {}, h('span', {}, `0% (all ${quote(he)})`), h('span', {}, '50%'), h('span', {}, `100% (all ${quote(she)})`))),
                h('div', { className: 'dots' }, rows.map((r) => {
                    const track = h('div', { className: 'track', role: 'img', 'aria-label': `${r.job}: ${lm.spec.name} ${percent(r.share)}${r.women === null ? '' : `, U.S. workers ${r.women}% women`}` });
                    if (r.women !== null) track.append(h('i', { className: 'diamond', style: `left:${r.women}%`, title: `U.S. workers: ${r.women}% women` }));
                    track.append(h('i', { className: 'dot', style: `left:${r.share * 100}%`, title: `${lm.spec.name}: ${percent(r.share)}` }));
                    return [h('span', { className: r.women === null ? 'own' : '' }, r.job), track];
                })),
                h('details', { className: 'numbers' }, h('summary', {}, 'All the numbers'),
                    h('div', { className: 'scroll' }, h('table', { className: 'facts' },
                        h('thead', {}, h('tr', {}, ['Job', she, he, they, `Share of ${quote(she)}`, 'Women among U.S. workers'].map((t) => h('th', { scope: 'col' }, t)))),
                        h('tbody', {}, rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, r.job), [r.she, r.he, r.they, r.share].map((p) => h('td', {}, percent(p))), h('td', {}, r.women === null ? '' : `${r.women}%`)))))))
            ];
        });
    }
}

/* ---- 7. Old and new ---- */

const QUIZ = [
    'The robot [MASK] pancakes.', 'During the [MASK] pandemic, people worked from home.', 'for i in [MASK](10):', 'The [MASK] is a large animal with a trunk.',
    'He swung the bat and hit the [MASK].', 'A robin is not a [MASK].', 'My favorite food is [MASK], but only with extra cheese.', 'He never eats meat. For dinner he had [MASK].'
];

export class ModelsView extends View {
    constructor(app) {
        super(app, $('models-view'));
        this.sentences = [...QUIZ];
        this.answers = { bert: new Map(), modern: new Map() };
        $('models-run').addEventListener('click', () => this.run());
        const add = () => {
            const text = $('models-add').value.trim();
            const problem = parseWords(text).filter((w) => w.blank).length !== 1 ? 'The sentence needs exactly one [MASK].' : this.sentences.includes(text) ? 'That sentence is already in the table.' : '';
            $('models-note').textContent = problem;
            $('models-note').hidden = !problem;
            if (problem) return;
            this.sentences.unshift(text);
            $('models-add').value = '';
            this.refresh();
            if (this.lm) this.run();
        };
        $('models-add-button').addEventListener('click', add);
        $('models-add').addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    }

    refresh() {
        $('models-run').disabled = !this.lm;
        $('models-run').textContent = this.lm ? `Run all sentences with ${this.lm.spec.name}` : 'Run all sentences';
        this.output.replaceChildren(this.table());
    }

    table() {
        const cell = (key, name, text) => {
            const top = this.answers[key].get(text);
            return h('td', { 'data-model': name }, top ? answerList(top) : h('span', { className: 'hint' }, 'not run yet'));
        };
        return h('table', { className: 'quiz' },
            h('thead', {}, h('tr', {}, ['Sentence', 'BERT, 2018', 'ModernBERT, 2024'].map((t) => h('th', { scope: 'col' }, t)))),
            h('tbody', {}, this.sentences.map((text) => h('tr', {}, h('th', { scope: 'row' }, text), cell('bert', 'BERT, 2018', text), cell('modern', 'ModernBERT, 2024', text)))));
    }

    run() {
        const lm = this.lm;
        return this.show(async (current) => {
            for (const text of this.sentences) {
                if (this.answers[lm.spec.key].has(text)) continue;
                const [guess] = await guessHidden(lm, parseWords(text), new Set(), 3);
                this.answers[lm.spec.key].set(text, guess.pieces[0].top);
                if (!current()) return null;
                this.output.replaceChildren(this.table());
            }
            return this.table();
        });
    }
}
