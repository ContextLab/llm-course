/**
 * Look for heads with a recognizable job by measuring, not by picking an example.
 *
 * A job says, for each asking token it applies to, which tokens the head should look at. A head's
 * score on a sentence is the average share of attention that lands there. Its overall score is the
 * average over sentences. `even` is what a head would score by spreading attention equally.
 */

/** Token positions of a labeled word such as "her#2". */
export function locate(maps, text, label) {
    const [word, count = '1'] = label.split('#');
    let at = -1;
    for (let n = 0; n < Number(count); n++) {
        do at = text.toLowerCase().indexOf(word.toLowerCase(), at + 1);
        while (at >= 0 && (/\w/.test(text[at - 1] ?? '') || /\w/.test(text[at + word.length] ?? '')));
        if (at < 0) throw new Error(`"${label}" is not in "${text}"`);
    }
    // Walk through the tokens, matching letters and ignoring spaces.
    const squeeze = (s) => s.replace(/\s/g, '').length;
    const start = squeeze(text.slice(0, at)), end = start + squeeze(word);
    const positions = [];
    let letter = 0;
    maps.tokens.forEach((token, i) => {
        if (maps.isMarker(i)) return;
        const length = squeeze(token.replace(/^##/, ''));
        if (letter < end && letter + length > start) positions.push(i);
        letter += length;
    });
    return positions;
}

const everyToken = (maps, targets) => maps.tokens.map((_, from) => from)
    .filter((from) => !maps.isMarker(from))
    .map((from) => ({ from, to: targets(from) }))
    .filter(({ to }) => to.length);

const pairs = (kind) => (maps, sentence) => (sentence[kind] || []).map(([asker, target]) =>
    ({ from: locate(maps, sentence.text, asker).at(-1), to: locate(maps, sentence.text, target) }))
    // GPT-2 cannot look ahead, so a pair whose answer comes later does not count for it.
    .filter(({ from, to }) => !maps.causal || Math.max(...to) < from);

/**
 * Askers start at the third token where the first one could be mistaken for the previous one:
 * many heads park attention on the first token whatever it says.
 */
export const JOBS = [
    { key: 'previous', name: 'Previous token', asks: 'the token just before', sees: (m) => everyToken(m, (i) => (i > 1 ? [i - 1] : [])) },
    { key: 'next', name: 'Next token', asks: 'the token just after', ahead: true, sees: (m) => everyToken(m, (i) => (i < m.size - 2 ? [i + 1] : [])) },
    { key: 'first', name: 'First token', asks: 'the first token ([CLS] in BERT and MiniLM, the first word in GPT-2)', sees: (m) => everyToken(m, (i) => (i > 1 ? [0] : [])) },
    { key: 'separator', name: 'Separator', asks: 'the end marker [SEP]', ahead: true, sees: (m) => everyToken(m, () => [m.size - 1]) },
    { key: 'match', name: 'Matching word', asks: 'other copies of the same word', sees: (m) => everyToken(m, (i) => (m.words[i] ? m.words.flatMap((w, j) => (w === m.words[i] && j !== i && j > 0 && (!m.causal || j < i) ? [j] : [])) : [])) },
    { key: 'object', name: 'Object to its verb', asks: 'its verb, when the asker is an object (“pancakes” to “flipped”)', labeled: true, sees: pairs('objects') },
    { key: 'possessive', name: 'Possessive to its noun', asks: 'the thing owned, when the asker is a word like “her” (“her” to “keys”)', ahead: true, labeled: true, sees: pairs('possessives') },
    { key: 'pronoun', name: 'Pronoun to its noun', asks: 'the noun it stands for, when the asker is a pronoun (“they” to “pancakes”)', labeled: true, sees: pairs('pronouns') }
];

/**
 * Score every head on one job.
 * @param {object} job one of JOBS
 * @param {{maps: AttentionMaps, sentence: object}[]} survey
 * @returns {{layer: number, head: number, score: number, bySentence: number[]}[]} best first, with
 *   `used` (indexes of the sentences where the job applies) and `even` on the array
 */
export function scoreHeads(job, survey) {
    const cases = survey.map(({ maps, sentence }) => job.sees(maps, sentence));
    const used = survey.map((_, i) => i).filter((i) => cases[i].length);
    const { layers, heads } = survey[0].maps;
    const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;
    const results = [];
    if (used.length) {
        for (let layer = 0; layer < layers; layer++) {
            for (let head = 0; head < heads; head++) {
                const bySentence = used.map((i) => average(cases[i].map(({ from, to }) => {
                    const row = survey[i].maps.row(layer, head, from);
                    return to.reduce((sum, t) => sum + row[t], 0);
                })));
                results.push({ layer, head, score: average(bySentence), bySentence });
            }
        }
    }
    results.sort((a, b) => b.score - a.score);
    results.used = used;
    results.even = average(used.map((i) => average(cases[i].map(({ from, to }) => to.length / (survey[i].maps.causal ? from + 1 : survey[i].maps.size)))));
    return results;
}
