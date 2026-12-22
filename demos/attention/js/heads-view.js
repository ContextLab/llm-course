/** Parts 2 and 3: every head of one model, and two models side by side, on the chosen sentence. */
import { JOBS, scoreHeads } from './jobs.js';
import { MODELS } from './specs.js';
import { $, arrowKeys, h, headName, mapTable, percent, picker, readingChips, thumbnail, tokenNote } from './ui.js';

const modelOptions = Object.values(MODELS).map(({ key, name }) => ({ key, label: name }));

/** Current choices. `asker` is null until a token is picked for this sentence. */
export const chosen = { model: 'bert', layer: 8, head: 10, asker: null, panes: [{ model: 'bert', layer: 5, asker: null }, { model: 'gpt2', layer: 5, asker: null }] };

export function forgetAskers() {
    chosen.asker = null;
    for (const pane of chosen.panes) pane.asker = null;
}

/** Start with a word near the end that is not punctuation, so that there is something to look back at. */
function defaultAsker(maps) {
    const they = maps.words.findIndex((w) => w === 'they');
    if (they > 0) return they;
    for (let i = maps.size - 1; i > 0; i--) if (maps.words[i] && !maps.isMarker(i)) return i;
    return Math.min(1, maps.size - 1);
}

/** Draw after replacing, and put keyboard focus back where it was. */
function redraw(container, nodes) {
    const active = container.contains(document.activeElement) ? document.activeElement : null;
    const path = [];
    for (let node = active; node && node !== container; node = node.parentElement) path.unshift([...node.parentElement.children].indexOf(node));
    const scrolls = [...container.querySelectorAll('.scroll')].map((s) => s.scrollLeft);
    container.replaceChildren(...nodes.filter(Boolean));
    container.querySelectorAll('.scroll').forEach((s, i) => { s.scrollLeft = scrolls[i] ?? 0; });
    path.reduce((node, i) => node?.children[i], container)?.focus?.({ preventScroll: true });
}

const jobScores = new Map();
/** What this head did over the 24 sentences: its strongest measured job, if it has one. */
function habit(spec, survey, layer, head) {
    if (!jobScores.has(spec.key)) jobScores.set(spec.key, JOBS.filter((job) => !(spec.causal && job.ahead)).map((job) => ({ job, results: scoreHeads(job, survey) })));
    const found = jobScores.get(spec.key).map(({ job, results }) => ({ job, results, own: results.find((r) => r.layer === layer && r.head === head) }))
        .filter(({ own, results }) => own.score >= 0.4 && own.score >= 2 * results.even)
        .sort((a, b) => b.own.score - a.own.score);
    if (!found.length) return 'Over the 24 sentences of part 4, this head shows none of the jobs measured there. Most heads have no simple description.';
    return `Over the 24 sentences of part 4: ${found.slice(0, 3).map(({ job, own }) => `${job.name.toLowerCase()} ${percent(own.score)}`).join(', ')} on average.`;
}

/** Warn when the small download is known to distort this head. */
function fidelityNote(spec, off, layer, head, live) {
    if (!live) return null;
    const amount = off[layer][head];
    return h('p', { className: `small${amount > 0.1 ? ' notice' : ''}` }, `${amount > 0.1 ? 'Take this head with a grain of salt. ' : ''}Your sentence ran on a smaller file with rounded weights. For this head, that moves ${amount < 0.005 ? 'less than 1%' : `about ${percent(amount)}`} of the attention somewhere else, compared with the precise weights.`);
}

/**
 * @param {{maps: AttentionMaps, survey: object[], off: number[][], live: boolean}|null} result null while there is nothing to show
 * @param {() => Node} missing builds what to show instead of the maps
 */
export function showHeads(result, missing, refresh) {
    const spec = MODELS[chosen.model];
    picker($('heads-models'), modelOptions, chosen.model, (key) => {
        chosen.model = key;
        chosen.asker = null;
        chosen.layer = Math.min(chosen.layer, MODELS[key].layers - 1);
        refresh();
    });
    $('heads-about').textContent = `${spec.name} (${spec.year}): ${spec.layers} layers with ${spec.heads} heads each, ${spec.layers * spec.heads} in all. ${spec.about}`;
    const view = $('heads-view');
    if (!result) return view.replaceChildren(missing(spec));
    const { maps, survey, off, live } = result;
    chosen.asker ??= defaultAsker(maps);

    const atlas = h('table', { className: 'atlas', 'aria-label': `All ${spec.layers * spec.heads} heads of ${spec.name}` },
        h('thead', {}, h('tr', {}, h('td', {}), Array.from({ length: spec.heads }, (_, i) => h('th', { scope: 'col' }, i + 1)))),
        h('tbody', {}, Array.from({ length: spec.layers }, (_, layer) => h('tr', {}, h('th', { scope: 'row' }, layer + 1),
            Array.from({ length: spec.heads }, (_, head) => h('td', {}, h('button', {
                type: 'button', title: headName(layer, head), 'aria-label': headName(layer, head), 'data-head': `${layer}-${head}`, onclick: () => pick(layer, head)
            }, thumbnail(maps, layer, head))))))));
    const detail = h('div', { className: 'detail' });

    function pick(layer, head) {
        chosen.layer = layer;
        chosen.head = head;
        renderDetail();
        if (matchMedia('(max-width: 900px)').matches) detail.scrollIntoView({ block: 'start' }); // it is below the grid there
    }
    function renderDetail() {
        const { layer, head, asker } = chosen;
        for (const button of atlas.querySelectorAll('button')) {
            const on = button.dataset.head === `${layer}-${head}`;
            button.classList.toggle('picked', on);
            button.setAttribute('aria-pressed', String(on));
        }
        const matrix = maps.matrix(layer, head);
        const ask = (i) => { chosen.asker = i; renderDetail(); };
        redraw(detail, [
            h('h3', {}, `${spec.name}, ${headName(layer, head)}`),
            h('p', {}, 'Pick a word to ask with. The shading shows where it looks.'),
            readingChips(maps, matrix[asker], asker, ask),
            h('p', { className: 'small map-hint' }, 'The full map: each row is an asking token and adds up to 100%. Numbers are percentages; shares under 10% are only shaded.'),
            mapTable(maps, matrix, asker, ask, `Attention map of ${headName(layer, head)}`),
            h('p', { className: 'small' }, habit(spec, survey, layer, head)),
            fidelityNote(spec, off, layer, head, live),
            tokenNote(maps)
        ]);
    }
    renderDetail();
    view.replaceChildren(h('div', { className: 'atlas-layout' },
        h('div', { className: 'atlas-side' }, h('p', { className: 'small' }, 'Rows are layers, columns are heads. Click one.'), arrowKeys(atlas)), detail));
}

/* ---- two models ---- */

const KINDS = [['back', 'at earlier words'], ['self', 'at itself'], ['ahead', 'ahead, at later words'], ['markers', 'at [CLS] and [SEP]']];

export function showCompare(resultFor, missing, refresh) {
    $('compare-key').replaceChildren(...KINDS.map(([kind, label]) => h('span', {}, h('i', { className: `swatch ${kind}` }), label)));
    chosen.panes.forEach((pane, index) => {
        const container = $(`pane-${index}`);
        const spec = MODELS[pane.model];
        const models = h('div', { className: 'picker', role: 'group', 'aria-label': `Model ${index + 1}` });
        picker(models, modelOptions, pane.model, (key) => {
            pane.model = key;
            pane.asker = null;
            pane.layer = Math.min(pane.layer, MODELS[key].layers - 1);
            refresh();
            document.querySelector(`#pane-${index} .picker [aria-pressed="true"]`)?.focus();
        });
        const about = h('p', { className: 'small' }, spec.about);
        const result = resultFor(spec);
        if (!result) return container.replaceChildren(models, about, missing(spec));
        const { maps, live } = result;
        pane.asker ??= defaultAsker(maps);
        const body = h('div');
        const directions = Array.from({ length: spec.layers }, (_, layer) => maps.directions(layer));
        const draw = () => {
            const matrix = maps.matrix(pane.layer);
            const ask = (i) => { pane.asker = i; draw(); };
            const parts = (d) => KINDS.map(([kind, label]) => `${percent(d[kind])} ${label}`).filter((t) => !/^(<1|0)%/.test(t)).join(', ');
            redraw(body, [
                h('div', { className: 'layers', role: 'group', 'aria-label': `Layers of ${spec.name}` }, directions.map((d, layer) => h('button', {
                    type: 'button', 'aria-pressed': String(layer === pane.layer), 'aria-label': `Layer ${layer + 1}: ${parts(d)}`, title: parts(d), onclick: () => { pane.layer = layer; draw(); }
                }, h('span', {}, layer + 1), h('span', { className: 'stack' }, KINDS.map(([kind]) => {
                    const part = h('i', { className: kind });
                    part.style.width = `${d[kind] * 100}%`;
                    return part;
                }))))),
                h('h3', {}, `${spec.name}, layer ${pane.layer + 1}, average of ${spec.heads} heads`),
                h('p', { className: 'small' }, `Where words look: ${parts(directions[pane.layer])}.`),
                readingChips(maps, matrix[pane.asker], pane.asker, ask),
                mapTable(maps, matrix, pane.asker, ask, `Average attention in layer ${pane.layer + 1} of ${spec.name}`),
                live ? h('p', { className: 'small' }, 'Your sentence ran on a smaller file with rounded weights, so shares are a few points off.') : null,
                tokenNote(maps)
            ]);
        };
        draw();
        container.replaceChildren(models, about, body);
    });
}
