/** Part 1: attention on four words with editable numbers, and why scores are divided by √H. */
import { EXAMPLE, scalingExperiment, workOut } from './worked.js';
import { $, bar, h, percent, picker, shade, svg } from './ui.js';

const { tokens, columns } = EXAMPLE;
const LIMIT = 20;
const copy = () => ({ Q: EXAMPLE.Q.map((r) => [...r]), K: EXAMPLE.K.map((r) => [...r]), V: EXAMPLE.V.map((r) => [...r]) });
let numbers = copy();
let asker = tokens.length - 1;
let seed = 1;

/** Short, tidy number: 0.5, −3, 1.41. */
const tidy = (x, digits = 2) => String(Number(x.toFixed(digits)) || 0).replace('-', '−');

function inputTable(name, title, note, heads) {
    const table = h('table', { className: 'toy-table' },
        h('caption', {}, h('b', {}, title), ` ${note}`),
        h('thead', {}, h('tr', {}, h('td'), heads.map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, numbers[name].map((row, r) => h('tr', { 'data-row': r },
            h('th', { scope: 'row' }, tokens[r]),
            row.map((value, c) => {
                const input = h('input', { type: 'number', step: 'any', min: -LIMIT, max: LIMIT, value, 'aria-label': `${title}, ${tokens[r]}, ${heads[c]}` });
                input.addEventListener('input', () => {
                    const typed = input.value.trim() === '' ? NaN : Number(input.value);
                    const good = Number.isFinite(typed) && Math.abs(typed) <= LIMIT;
                    input.setAttribute('aria-invalid', String(!good));
                    if (good) numbers[name][r][c] = typed;
                    checkInputs();
                    if (good) renderSteps();
                });
                return h('td', {}, input);
            })
        )))
    );
    return h('div', { className: 'toy-block' }, table);
}

function checkInputs() {
    const bad = document.querySelectorAll('#toy-inputs [aria-invalid="true"]').length;
    $('toy-message').hidden = !bad;
    $('toy-message').textContent = `Type a number from −${LIMIT} to ${LIMIT} in the outlined box${bad > 1 ? 'es' : ''}. Until then, the last good number is used.`;
}

function renderInputs() {
    $('toy-inputs').replaceChildren(
        inputTable('Q', 'Queries Q', 'what each word looks for', columns),
        inputTable('K', 'Keys K', 'what each word offers', columns),
        inputTable('V', 'Values V', 'what each word passes on', ['v1', 'v2', 'v3', 'v4'])
    );
    checkInputs();
}

const signed = (x) => (x < 0 ? `(${tidy(x)})` : tidy(x));
const products = (a, b) => a.map((x, i) => `${signed(x)}×${signed(b[i])}`).join(' + ');

/** A cell that shows its number, or asks for it. */
function answer(value, label, { shares = false } = {}) {
    if (!$('toy-quiz').checked) return h('span', {}, shares ? percent(value) : tidy(value));
    const input = h('input', { type: 'text', inputMode: 'decimal', className: 'quiz', placeholder: '?', 'aria-label': `Your answer: ${label}`, autocomplete: 'off' });
    const verdict = h('span', { className: 'verdict', 'aria-live': 'polite' });
    input.addEventListener('input', () => {
        const typed = Number(input.value.replace('−', '-').replace('%', '').replace(',', '.'));
        if (!input.value.trim() || !Number.isFinite(typed)) { verdict.textContent = ''; delete input.dataset.right; return; }
        const right = shares ? Math.abs(typed - value * 100) <= 1.5 : Math.abs(typed - value) <= 0.051;
        input.dataset.right = String(right);
        verdict.textContent = right ? '✓' : '✗';
        verdict.title = right ? 'Right' : 'Not yet';
    });
    return h('span', { className: 'quiz-cell' }, input, shares ? '%' : '', verdict);
}

function renderSteps() {
    const options = { scale: $('toy-scale').checked, mask: $('toy-mask').checked };
    const step = workOut(numbers, asker, options);
    const quiz = $('toy-quiz').checked;
    for (const row of document.querySelectorAll('#toy-inputs tbody tr')) row.classList.toggle('asking', row.dataset.row === String(asker));

    const cell = (name, content, className = '') => h('td', { 'data-label': name, className }, content);
    const big = (n) => (n === Infinity ? 'huge' : n > 0 && n < 0.01 ? '<0.01' : n >= 1e6 ? n.toExponential(1).replace('e+', '×10^') : tidy(n));
    const rows = tokens.map((token, to) => {
        const isHidden = step.hidden[to];
        return h('tr', { className: isHidden ? 'masked' : '' },
            h('th', { scope: 'row' }, token),
            cell('Query · key', h('span', {}, h('span', { className: 'working' }, `${products(numbers.Q[asker], numbers.K[to])} = `), answer(step.products[to], `query times key for ${token}`))),
            options.scale ? cell('÷ √4', answer(step.scores[to], `scaled score for ${token}`)) : null,
            cell('e to that', isHidden ? 'hidden → 0' : quiz ? '…' : big(step.powers[to])),
            cell('Attention', quiz ? answer(step.weights[to], `attention to ${token}`, { shares: true })
                : h('div', { className: 'weight' }, bar(step.weights[to]), h('span', {}, percent(step.weights[to]))), 'wide'),
            cell('× value', quiz ? '…' : `[${numbers.V[to].map((v) => tidy(v * step.weights[to])).join(', ')}]`)
        );
    });
    const heads = ['Token', 'Query · key', options.scale ? '÷ √H = ÷ √4 = ÷ 2' : null, 'e to that power', 'Attention (softmax)', 'Attention × value'].filter(Boolean);
    const table = h('table', { className: 'steps' },
        h('thead', {}, h('tr', {}, heads.map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, rows));

    const all = tokens.map((_, from) => workOut(numbers, from, options).weights);
    const matrix = h('table', { className: 'cells toy-matrix', 'aria-label': 'Attention for all four words' },
        h('thead', {}, h('tr', {}, h('td'), tokens.map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, all.map((row, from) => h('tr', { className: from === asker ? 'asking' : '' }, h('th', { scope: 'row' }, tokens[from]),
            row.map((w, to) => {
                const isHidden = options.mask && to > from;
                const box = h('span', { className: `box${isHidden ? ' blocked' : ''}`, title: isHidden ? 'Hidden: comes later' : `${tokens[from]} gives ${percent(w)} to ${tokens[to]}` }, isHidden || quiz ? '' : percent(w));
                return h('td', {}, isHidden || quiz ? box : shade(box, w));
            })))));
    $('toy-steps').replaceChildren(
        h('h3', {}, `“${tokens[asker]}” asks: how well does each key match my query?`),
        h('div', { className: 'steps-wrap' }, table),
        h('p', { className: 'arithmetic' }, quiz
            ? 'Work from left to right. Attention = e to the power of the score ÷ the sum of that column. Whole percentages are close enough.'
            : step.total === Infinity ? 'One power is too large to write out, so its word takes essentially all of the attention. Smaller numbers make the steps easier to follow.'
            : `The powers add up to ${big(step.total)}. Dividing each by that total gives shares that add up to 100%. This is softmax.`),
        h('p', { className: 'arithmetic' }, h('b', {}, `Result for “${tokens[asker]}”: `), quiz ? '…' : `[${step.output.map((x) => tidy(x)).join(', ')}]`, ' (the last column, added up)'),
        h('h3', {}, `All four words at once: softmax(A), where A = QKᵀ${options.scale ? ' / √H' : ''}${options.mask ? ' with later words hidden' : ''}`),
        h('p', {}, 'Each row is one asking word and adds up to 100%. This grid is what an attention map shows.'),
        h('div', { className: 'scroll' }, matrix)
    );
}

function renderAskers() {
    picker($('toy-askers'), tokens.map((t, i) => ({ key: i, label: t })), asker, (i) => { asker = i; renderAskers(); renderSteps(); });
}

/* ---- why divide by √H ---- */

let experiments = null;
const sizes = Array.from({ length: 11 }, (_, i) => 2 ** i);

function chart(chosen) {
    const width = 520, height = 230, left = 44, right = 12, top = 12, bottom = 42;
    const x = (i) => left + (i / 10) * (width - left - right), y = (p) => top + (1 - p) * (height - top - bottom);
    const picture = svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart', role: 'img', 'aria-label': 'Average share of the biggest winner for H from 1 to 1024, with and without dividing by the square root of H' });
    for (const p of [0, 0.5, 1]) picture.append(svg('line', { x1: left, x2: width - right, y1: y(p), y2: y(p), class: 'grid-line' }), svg('text', { x: left - 6, y: y(p) + 4, 'text-anchor': 'end' }, `${p * 100}%`));
    sizes.forEach((H, i) => { if (i % 2 === 0) picture.append(svg('text', { x: x(i), y: height - 22, 'text-anchor': 'middle' }, String(H))); });
    picture.append(svg('text', { x: (left + width - right) / 2, y: height - 4, 'text-anchor': 'middle' }, 'H (numbers in a query or key)'));
    picture.append(svg('line', { x1: x(chosen), x2: x(chosen), y1: top, y2: height - bottom, class: 'chosen-line' }));
    for (const [name, stroke, dash] of [['plain', '--line-2', '7 4'], ['scaled', '--line-1', '']]) {
        picture.append(svg('polyline', { points: experiments.map((e, i) => `${x(i)},${y(e[name])}`).join(' '), fill: 'none', style: `stroke:var(${stroke});stroke-width:2.5`, 'stroke-dasharray': dash }));
        experiments.forEach((e, i) => picture.append(svg('circle', { cx: x(i), cy: y(e[name]), r: i === chosen ? 6 : 3.5, style: `fill:var(${stroke})` }, svg('title', {}, `H = ${e.H}: ${percent(e[name])}`))));
    }
    return picture;
}

function renderScaling() {
    experiments ??= sizes.map((H) => scalingExperiment(H, { seed }));
    const chosen = Number($('h-slider').value), e = experiments[chosen];
    $('h-value').textContent = e.H;
    $('h-slider').setAttribute('aria-valuetext', `H = ${e.H}`);
    const draw = (title, weights, className) => h('div', {}, h('h3', {}, title),
        h('div', { className: 'eight', role: 'img', 'aria-label': `Shares: ${weights.map(percent).join(', ')}` }, weights.map((w) => {
            const fill = h('i', { className, title: percent(w) });
            fill.style.height = `${Math.max(1, w * 100)}%`;
            return fill;
        })),
        h('p', { className: 'small' }, `Biggest share here: ${percent(Math.max(...weights))}`));
    $('scaling').replaceChildren(
        h('p', {}, `With H = ${e.H}, a typical score is about ${tidy(e.size, 1)} away from zero before dividing (√${e.H} = ${tidy(Math.sqrt(e.H), 1)}) and about ${tidy(e.size / Math.sqrt(e.H), 1)} after.`),
        h('div', { className: 'two' },
            draw('One draw, not divided', e.first.raw, 'plain'),
            draw('The same draw, divided by √H', e.first.divided, 'scaled')),
        h('h3', {}, 'Share of the biggest winner, average of 200 draws'),
        chart(chosen),
        h('div', { className: 'key' }, h('span', {}, h('i', { className: 'swatch plain' }), `not divided: ${percent(e.plain)} at H = ${e.H}`), h('span', {}, h('i', { className: 'swatch scaled' }), `divided by √H: ${percent(e.scaled)}`))
    );
}

let started = false;
export function showArithmetic() {
    if (started) return;
    started = true;
    renderInputs();
    renderAskers();
    renderSteps();
    renderScaling();
    for (const id of ['toy-scale', 'toy-mask', 'toy-quiz']) $(id).addEventListener('change', renderSteps);
    $('toy-reset').addEventListener('click', () => { numbers = copy(); renderInputs(); renderSteps(); });
    $('h-slider').addEventListener('input', renderScaling);
    $('scaling-again').addEventListener('click', () => { seed++; experiments = null; renderScaling(); });
    document.addEventListener('themechange', renderSteps);
}
