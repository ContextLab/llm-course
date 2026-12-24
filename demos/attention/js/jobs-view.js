/** Part 4: score every head on a job over the 24 sentences. */
import { JOBS, scoreHeads } from './jobs.js';
import { SENTENCES } from './sentences.js';
import { MODELS } from './specs.js';
import { $, arrowKeys, h, headName, percent, picker, shade, svg } from './ui.js';

export const chosen = { job: 'previous', model: 'gpt2', sentence: 'all' };

/** Heads named for these jobs in Lecture 18, after Clark et al. (2019); layers and heads from 1. */
const PUBLISHED = { object: [8, 10], possessive: [7, 6], pronoun: [5, 4] };

function dots(result, used, even) {
    const width = 300, height = 26, pad = 8;
    const x = (share) => pad + share * (width - 2 * pad);
    return svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'dots', role: 'img', 'aria-label': `From ${percent(Math.min(...result.bySentence))} to ${percent(Math.max(...result.bySentence))}` },
        svg('line', { x1: x(0), x2: x(1), y1: 13, y2: 13, class: 'grid-line' }),
        svg('line', { x1: x(even), x2: x(even), y1: 3, y2: 23, class: 'even-line' }),
        ...result.bySentence.map((share, i) => svg('circle', { cx: x(share), cy: 13, r: 5 }, svg('title', {}, `${percent(share)}: ${SENTENCES[used[i]].text}`))),
        svg('line', { x1: x(result.score), x2: x(result.score), y1: 2, y2: 24, class: 'mean-line' }));
}

/** @param {(model: string, sentence: number, layer: number, head: number) => void} open shows a head in part 2 */
export function showJobs(storedFor, open, refresh) {
    const { survey } = storedFor(chosen.model);
    const spec = MODELS[chosen.model], job = JOBS.find((j) => j.key === chosen.job);
    const change = (name) => (key) => { chosen[name] = key; refresh(); };
    picker($('job-list'), JOBS.map(({ key, name }) => ({ key, label: name })), chosen.job, change('job'));
    picker($('job-models'), Object.values(MODELS).map(({ key, name }) => ({ key, label: name })), chosen.model, change('model'));
    const view = $('job-view');
    const select = $('job-sentences');
    const asks = h('p', {}, h('b', {}, `${job.name}: `), `the head looks at ${job.asks}.`);

    if (spec.causal && job.ahead) {
        select.replaceChildren(h('option', { value: 'all' }, 'all sentences'));
        select.disabled = true;
        return view.replaceChildren(asks, h('p', { className: 'notice' }, job.key === 'separator'
            ? 'GPT-2 adds no [SEP], and it could not look ahead to one. Try “First token”: that is where GPT-2 parks attention that has nowhere better to go.'
            : 'GPT-2 cannot do this job. The words it would need come later, and its mask hides them. Try BERT or MiniLM.'));
    }
    const full = scoreHeads(job, survey);
    if (chosen.sentence !== 'all' && !full.used.includes(chosen.sentence)) chosen.sentence = 'all';
    select.disabled = false;
    select.replaceChildren(h('option', { value: 'all' }, `all ${full.used.length} sentences where the job applies`),
        ...full.used.map((i) => h('option', { value: i }, SENTENCES[i].text)));
    select.value = String(chosen.sentence);
    select.onchange = () => { chosen.sentence = select.value === 'all' ? 'all' : Number(select.value); refresh(); };

    const single = chosen.sentence !== 'all';
    const results = single ? scoreHeads(job, [survey[chosen.sentence]]) : full;
    const best = results[0];
    const grid = h('table', { className: 'cells score-table', 'aria-label': `Scores of all heads of ${spec.name}` },
        h('thead', {}, h('tr', {}, h('td'), Array.from({ length: spec.heads }, (_, i) => h('th', { scope: 'col' }, i + 1)))),
        h('tbody', {}, Array.from({ length: spec.layers }, (_, layer) => h('tr', {}, h('th', { scope: 'row' }, layer + 1),
            Array.from({ length: spec.heads }, (_, head) => {
                const { score } = results.find((r) => r.layer === layer && r.head === head);
                return h('td', {}, shade(h('button', {
                    type: 'button', className: layer === best.layer && head === best.head ? 'picked' : '',
                    title: `${headName(layer, head)}: ${percent(score)}`, 'aria-label': `${headName(layer, head)}: ${percent(score)}`,
                    onclick: () => open(chosen.model, single ? chosen.sentence : full.used[0], layer, head)
                }, score >= 0.095 ? Math.round(score * 100) : ''), score));
            })))));

    const verdict = single
        ? `On this one sentence, ${headName(best.layer, best.head)} comes first with ${percent(best.score)}. ${best.layer === full[0].layer && best.head === full[0].head
            ? 'It is also first over all sentences.'
            : `Over all ${full.used.length} sentences it is number ${full.findIndex((r) => r.layer === best.layer && r.head === best.head) + 1} with ${percent(full.find((r) => r.layer === best.layer && r.head === best.head).score)}, and ${headName(full[0].layer, full[0].head)} is first.`}`
        : best.score < 0.25 ? `No head in ${spec.name} does this job. The best one, ${headName(best.layer, best.head)}, puts only ${percent(best.score)} there.`
            : `${headName(best.layer, best.head)} does this most: ${percent(best.score)} of its attention on average, and ${percent(Math.min(...best.bySentence))} in its worst sentence. Spreading attention evenly would give ${percent(results.even)}.`;
    const published = PUBLISHED[job.key];
    let check = null;
    if (published && spec.key === 'bert' && !single) {
        const [layer, head] = published, rank = full.findIndex((r) => r.layer === layer - 1 && r.head === head - 1);
        check = h('p', { className: 'notice' }, `Lecture 18 lists head ${layer}-${head} for this kind of link, from a study of many more sentences. Here it is number ${rank + 1} of 144 with ${percent(full[rank].score)}. A small set of sentences gives a rough ranking, and several heads can share a job.`);
    }
    view.replaceChildren(asks, h('p', { className: 'verdict-line' }, verdict[0].toUpperCase() + verdict.slice(1)),
        h('div', { className: 'job-layout' },
            h('div', {}, h('h3', {}, 'All heads (rows are layers)'), h('div', { className: 'scroll' }, arrowKeys(grid)),
                h('p', { className: 'small' }, 'Average percentage of attention on the target. Click a head to see its map.')),
            h('div', {}, h('h3', {}, single ? 'Top five on this sentence' : 'Top five, sentence by sentence'),
                h('div', { className: 'top-five' }, results.slice(0, 5).flatMap((r) => [
                    h('span', {}, `${r.layer + 1}-${r.head + 1}`), dots(r, single ? [chosen.sentence] : full.used, results.even), h('span', { className: 'percent' }, percent(r.score))
                ])),
                h('p', { className: 'small' }, 'Names are layer-head. Each dot is one sentence, from 0 to 100%. Solid line: average. Dashed line: attention spread evenly.'))),
        check ?? '');
}
