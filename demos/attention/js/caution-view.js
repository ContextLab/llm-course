/** Part 5: attention from [MASK] next to the effect of hiding each token (stored results from BERT's 16-bit weights). */
import { $, bar, h, percent, picker } from './ui.js';

const chosen = { sentence: 1, layer: 'all' };

export function showCaution(results, refresh) {
    const result = results[chosen.sentence];
    picker($('gap-sentences'), results.map((r, i) => ({ key: i, label: r.text })), chosen.sentence, (i) => { chosen.sentence = i; refresh(); });
    const layers = result.attention.length;
    const attention = result.tokens.map((_, i) => (chosen.layer === 'all'
        ? result.attention.reduce((sum, row) => sum + row[i], 0) / layers : result.attention[chosen.layer][i]));
    const select = h('select', { className: 'small-select' }, h('option', { value: 'all' }, 'all 12 layers'),
        Array.from({ length: layers }, (_, i) => h('option', { value: i }, `layer ${i + 1} only`)));
    select.value = String(chosen.layer);
    select.addEventListener('change', () => { chosen.layer = select.value === 'all' ? 'all' : Number(select.value); refresh(); $('gap-view').querySelector('select').focus(); });
    $('gap-view').replaceChildren(
        h('p', {}, 'With every token visible, BERT\'s first guess for [MASK] is ', h('b', {}, `“${result.word}”`), ` (${percent(result.probability)}).`),
        h('label', {}, 'Attention averaged over the heads of ', select),
        h('table', { className: 'gap-table' },
            h('thead', {}, h('tr', {}, ['Token', 'Attention from [MASK]', 'Change in the guesses if hidden', 'First guess without it'].map((t) => h('th', { scope: 'col' }, t)))),
            h('tbody', {}, result.tokens.map((token, i) => {
                const without = result.hidden[i];
                const meter = (share, className) => h('div', { className: 'meter' }, bar(share, className), h('span', {}, percent(share)));
                return h('tr', {}, h('th', { scope: 'row' }, token),
                    h('td', {}, meter(attention[i], '')),
                    h('td', {}, without ? meter(without.moved, 'effect') : 'the gap itself'),
                    h('td', {}, without ? `“${without.word}” ${percent(without.probability)}` : ''));
            }))),
        h('p', { className: 'small' }, '“Change in the guesses” is the share of probability that moves to other words: 0% means the same guesses, 100% means completely different ones. These results were computed ahead of time with BERT\'s 16-bit weights.')
    );
}
