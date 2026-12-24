/** Tab 2: the same word in several sentences, at every layer of BERT. */
import { BERT, cosine } from './methods.js';
import { OWN_WORD, SENSES } from './examples.js';
import { $, choices, h, quote, svg, two } from './ui.js';

const LAYERS = Array.from({ length: BERT.layers + 1 }, (_, i) => i);

/** Lines over the 13 layers. lines: [{values, name, color}] */
export function layerChart(lines, layer, label) {
    const W = 420, H = 230, left = 34, right = 10, top = 12, bottom = 34;
    const x = (l) => left + (l / BERT.layers) * (W - left - right), y = (v) => top + (1 - v) * (H - top - bottom);
    return h('div', {}, svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': label },
        [0, 0.25, 0.5, 0.75, 1].map((v) => [svg('line', { x1: left, x2: W - right, y1: y(v), y2: y(v), class: 'grid' }), svg('text', { x: left - 6, y: y(v) + 4, 'text-anchor': 'end' }, two(v).replace('.00', ''))]),
        [0, 3, 6, 9, 12].map((l) => svg('text', { x: x(l), y: H - 18, 'text-anchor': 'middle' }, String(l))),
        svg('text', { x: x(6), y: H - 3, 'text-anchor': 'middle' }, 'BERT layer'),
        layer === null ? null : svg('line', { x1: x(layer), x2: x(layer), y1: top, y2: H - bottom, class: 'now' }),
        lines.map(({ values, color, dash }) => [
            svg('polyline', { points: values.map((v, l) => `${x(l)},${y(v)}`).join(' '), class: `line ${color}${dash ? ' dash' : ''}` }),
            dash ? null : values.map((v, l) => svg('circle', { cx: x(l), cy: y(v), r: l === layer ? 5 : 2.5, class: `point ${color}` }, svg('title', {}, `Layer ${l}: ${two(v)}`)))])),
    h('p', { className: 'chart-key' }, lines.map(({ name, color }) => h('span', {}, h('i', { className: `swatch ${color}` }), name))));
}

export class WordView {
    constructor({ words, store, live, offer }) {
        Object.assign(this, { words, store, live, offer, layer: 0 });
        this.mark = choices($('senses'), SENSES.map((s) => ({ id: s.word, title: s.word })), (word) => this.show(word));
        $('layer').addEventListener('input', () => { this.stop(); this.setLayer(Number($('layer').value)); });
        $('play').addEventListener('click', () => (this.playing ? this.stop() : this.play()));
        // Keep what was typed while the stored vectors were still on their way.
        if (['word-text', 'word-a', 'word-b'].every((id) => !$(id).value)) {
            [$('word-text').value, $('word-a').value, $('word-b').value] = [OWN_WORD.word, OWN_WORD.a, OWN_WORD.b];
        }
        $('own-word').addEventListener('submit', (event) => { event.preventDefault(); this.compare(); });
        for (const id of ['word-text', 'word-a', 'word-b']) $(id).addEventListener('input', () => { this.asked = (this.asked ?? 0) + 1; $('word-result').replaceChildren(); });
        this.show(SENSES[0].word);
    }

    show(word) {
        this.word = word;
        this.sense = SENSES.find((s) => s.word === word);
        this.mark(word);
        $('static-title').textContent = `The one GloVe vector for ${quote(word)}`;
        $('static').replaceChildren(
            h('p', {}, 'It has to serve every meaning at once. How similar is it to a word for each one?'),
            h('div', { className: 'bars' }, this.sense.groups.map(({ probe }, i) => {
                const v = this.store.probes[word][i];
                return [h('span', {}, probe), h('span', { className: 'bar' }, h('i', { className: 'violet', style: { width: `${Math.max(0, v) * 100}%` } })), h('span', { className: 'number' }, two(v))];
            })));
        this.setLayer(this.layer);
    }

    setLayer(layer) {
        this.layer = layer;
        $('layer').value = layer;
        const name = layer === 0 ? '0 (before any layer)' : layer === BERT.layers ? '12 (the last)' : String(layer);
        $('layer-name').textContent = name;
        $('layer').setAttribute('aria-valuetext', name);
        const uses = this.words.words.get(this.word), matrix = this.words.matrix(this.word, layer), near = this.words.nearest(this.word, layer);
        const found = near.filter((j, i) => uses[i].group === uses[j].group).length;
        const curves = this.curves?.word === this.word ? this.curves : (this.curves = { word: this.word, ...this.words.curves(this.word) });
        $('matrix-title').textContent = `Similarity of ${quote(this.word)} between sentences, layer ${layer}`;
        $('layer-says').replaceChildren('Same meaning: ', h('strong', {}, two(curves.same[layer])), ' on average. Different meanings: ', h('strong', {}, two(curves.different[layer])),
            `. For ${found} of the ${uses.length} sentences, the most similar other “${this.word}” has the same meaning.`);
        // Stretch the colors over the range that occurs in any layer, so that layers can be compared.
        const shade = (v) => Math.max(0, Math.min(1, (v - 0.3) / 0.7));
        $('matrix').replaceChildren(
            h('ol', { className: 'uses' }, uses.map((u) => h('li', {}, this.highlight(u.text), ' ', h('span', { className: `tag g${u.group}` }, u.name)))),
            h('table', { className: 'matrix' },
                h('thead', {}, h('tr', {}, h('td', {}), uses.map((u, j) => h('th', { scope: 'col', className: `g${u.group}` }, String(j + 1))))),
                h('tbody', {}, uses.map((u, i) => h('tr', {}, h('th', { scope: 'row', className: `g${u.group}` }, String(i + 1)), uses.map((v, j) =>
                    h('td', { className: `${i === j ? 'self' : ''} ${u.group === v.group ? 'same' : ''}`, style: { '--share': shade(matrix[i][j]) }, title: i === j ? 'The same sentence' : `${u.text}\n${v.text}\n${two(matrix[i][j])}` }, i === j ? '' : two(matrix[i][j]).replace(/^0/, ''))))))),
            h('p', { className: 'hint' }, 'Stronger color means more similar. Outlined squares pair two uses with the same meaning. GloVe would give 1.00 in every square, at any time.'));
        $('curves').replaceChildren(layerChart([
            { name: 'GloVe, any two uses', values: LAYERS.map(() => 1), color: 'violet', dash: true },
            { name: 'BERT, same meaning', values: curves.same, color: 'blue' },
            { name: 'BERT, different meanings', values: curves.different, color: 'orange' }
        ], layer, `Average similarity of the word ${this.word} by layer. Same meaning goes from ${two(curves.same[0])} to ${two(curves.same[12])}, different meanings from ${two(curves.different[0])} to ${two(curves.different[12])}.`));
    }

    highlight(text) {
        const at = text.toLowerCase().search(new RegExp(`\\b${this.word}\\b`));
        return [text.slice(0, at), h('strong', {}, text.slice(at, at + this.word.length)), text.slice(at + this.word.length)];
    }

    play() {
        $('play').textContent = 'Stop';
        this.setLayer(0);
        this.playing = setInterval(() => {
            if (this.layer >= BERT.layers) return this.stop();
            this.setLayer(this.layer + 1);
        }, 700);
    }

    stop() {
        clearInterval(this.playing);
        this.playing = null;
        $('play').textContent = 'Play all layers';
    }

    refresh() {
        const { bert } = this.live.state;
        $('word-go').disabled = bert === 'loading';
        $('word-go').textContent = bert === 'ready' ? 'Compare' : bert === 'loading' ? 'Loading BERT…' : 'Load BERT (97 MB) and compare';
    }

    async compare() {
        const word = $('word-text').value.trim(), texts = [$('word-a').value.trim(), $('word-b').value.trim()], asked = this.asked = (this.asked ?? 0) + 1;
        const say = (text) => $('word-result').replaceChildren(h('p', { className: 'message' }, text));
        if (!word || texts.some((t) => !t)) return say('Fill in the word and both sentences.');
        if (/\s/.test(word)) return say('Type a single word, without spaces.');
        const absent = texts.find((t) => !t.toLowerCase().includes(word.toLowerCase()));
        if (absent) return say(`${quote(absent)} does not contain ${quote(word)}. Use exactly the same form of the word in both sentences.`);
        if (!this.live.ready('bert') && !(await this.live.load('bert'))) return;
        if (asked !== this.asked) return;
        try {
            const [a, b] = await Promise.all(texts.map((t) => this.live.word(t, word)));
            if (asked !== this.asked) return;
            if (!a || !b) return say(`BERT did not find ${quote(word)} as a separate word in both sentences. Use exactly the same form of the word in both.`);
            const values = LAYERS.map((l) => cosine(a[l], b[l]));
            $('word-result').replaceChildren(
                h('p', { className: 'says' }, `The two uses of ${quote(word)} start at `, h('strong', {}, two(values[0])), ' and end at ', h('strong', {}, two(values[12])), ' in the last layer. GloVe would say 1.00.'),
                h('div', { className: 'one-chart' }, layerChart([
                    { name: 'GloVe', values: LAYERS.map(() => 1), color: 'violet', dash: true },
                    { name: 'BERT, your two uses', values, color: 'blue' }
                ], null, `Similarity of your two uses by layer, from ${two(values[0])} to ${two(values[12])}.`)),
                h('p', { className: 'hint' }, 'Compare with the chart above: uses with the same meaning usually end between 0.65 and 0.8, different meanings between 0.4 and 0.55.'));
        } catch (error) {
            console.error(error);
            say(`BERT stopped: ${error.message}`);
        }
    }
}
