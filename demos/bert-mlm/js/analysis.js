/**
 * The experiments behind each tab. Every number comes from running the model;
 * nothing here touches the page, so the tests call the same functions.
 */
import { isPunctuation } from './text.js';

const range = ([start, end]) => Array.from({ length: end - start }, (_, i) => start + i);

/** Hide the chosen words together and list the answers for every blank. */
export async function guessHidden(lm, words, hidden, k = 5) {
    const { ids, spans, originals } = lm.encode(words, hidden);
    const chosen = words.map((_, i) => i).filter((i) => hidden.has(i) || words[i].blank);
    const positions = chosen.flatMap((i) => range(spans[i]));
    const lists = await lm.predict(ids, positions);
    return chosen.map((index) => ({
        index,
        pieces: range(spans[index]).map((position, n) => {
            const probabilities = lists[positions.indexOf(position)];
            const original = words[index].blank ? null : originals[index][n];
            return {
                probabilities,
                top: lm.top(probabilities, k),
                original: original === null ? null : { label: lm.label(original), ...pieceScore(probabilities, original) }
            };
        })
    }));
}

function pieceScore(probabilities, id) {
    let rank = 1;
    for (const p of probabilities) if (p > probabilities[id]) rank++;
    return { probability: probabilities[id], rank };
}

/** Guess one word three ways: seeing only the words before it, only the words after it, or both. */
export async function compareSides(lm, words, target, k = 5) {
    const others = words.map((_, i) => i).filter((i) => i !== target && !isPunctuation(words[i]));
    const covered = {
        before: others.filter((i) => i > target),
        after: others.filter((i) => i < target),
        both: []
    };
    const result = {};
    for (const [side, cover] of Object.entries(covered)) {
        const [guess] = (await guessHidden(lm, words, new Set([target, ...cover]), k)).filter((g) => g.index === target);
        result[side] = { covered: cover, piece: guess.pieces[0] };
    }
    return result;
}

/** Cover each other word in turn and see what happens to the top answer. Reports each word as it is done. */
export async function wordInfluence(lm, words, target, onWord = () => {}, keepGoing = () => true) {
    const [{ pieces: [base] }] = (await guessHidden(lm, words, new Set([target]))).filter((g) => g.index === target);
    const answer = base.top[0];
    const effects = [];
    for (let i = 0; i < words.length; i++) {
        if (i === target || words[i].blank || isPunctuation(words[i])) continue;
        if (!keepGoing()) return null;
        const [{ pieces: [piece] }] = (await guessHidden(lm, words, new Set([target, i]))).filter((g) => g.index === target);
        const same = lm.top(piece.probabilities, 50).find((t) => t.word === answer.word);
        effects.push({ index: i, probability: same ? same.probability : piece.probabilities[answer.id], top: piece.top[0] });
        onWord(effects.at(-1), answer);
    }
    return { answer, effects };
}

/** Pick an entry for a blank: the likeliest, or a random draw weighted by probability. Never a marker such as [MASK]. */
export function pick(lm, probabilities, draw = false, random = Math.random) {
    const allowed = [];
    for (let id = 0; id < probabilities.length; id++) if (!lm.isReserved(id)) allowed.push(id);
    let id = allowed.reduce((best, i) => (probabilities[i] > probabilities[best] ? i : best));
    if (draw) {
        let r = random() * allowed.reduce((sum, i) => sum + probabilities[i], 0);
        id = allowed.find((i) => (r -= probabilities[i]) <= 0) ?? id;
    }
    return { id, probability: probabilities[id] };
}

export const blanksIn = (lm, ids) => ids.flatMap((id, position) => (id === lm.mask ? [position] : []));

/** Answer every blank from one look at the text. */
export async function fillAtOnce(lm, ids, options = {}) {
    const blanks = blanksIn(lm, ids);
    const lists = await lm.predict(ids, blanks);
    const filled = [...ids];
    const steps = blanks.map((position, i) => {
        const choice = pick(lm, lists[i], options.draw, options.random);
        filled[position] = choice.id;
        return { position, ...choice };
    });
    return { ids: filled, steps, lists };
}

/** Fill a single blank, then look again. order: 'confident' | 'left' | 'random'. Returns null when nothing is left. */
export async function fillNext(lm, ids, { order = 'confident', draw = false, random = Math.random } = {}) {
    const blanks = blanksIn(lm, ids);
    if (!blanks.length) return null;
    const lists = await lm.predict(ids, blanks);
    let which = 0;
    if (order === 'random') which = Math.floor(random() * blanks.length);
    if (order === 'confident') {
        const best = lists.map((p) => pick(lm, p).probability);
        which = best.indexOf(Math.max(...best));
    }
    const choice = pick(lm, lists[which], draw, random);
    const next = [...ids];
    next[blanks[which]] = choice.id;
    return { ids: next, step: { position: blanks[which], ...choice } };
}

export async function fillOneAtATime(lm, ids, options = {}) {
    const steps = [];
    for (let next; (next = await fillNext(lm, ids, options)); ids = next.ids) steps.push(next.step);
    return { ids, steps };
}

/**
 * Do guesses made separately fit together? For each blank: its separate guess, then that same
 * guess's probability once every other separate guess has been written in, and what the model prefers then.
 */
export async function checkFit(lm, ids) {
    const once = await fillAtOnce(lm, ids);
    const rows = [];
    for (const step of once.steps) {
        const context = [...once.ids];
        context[step.position] = lm.mask;
        const [list] = await lm.predict(context, [step.position]);
        rows.push({ ...step, alone: step.probability, together: list[step.id], prefers: lm.top(list, 1)[0] });
    }
    return { ids: once.ids, rows, lists: once.lists };
}

/** Choose which words to hide. Punctuation stays. */
export function chooseHidden(words, share, random = Math.random) {
    const candidates = words.map((_, i) => i).filter((i) => !words[i].blank && !isPunctuation(words[i]));
    for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    return new Set(candidates.slice(0, Math.max(1, Math.round(share * candidates.length))));
}

const PRONOUNS = [['she', 'he', 'they'], ['her', 'his', 'their'], ['her', 'him', 'them']];
const spellings = (word) => [word, word[0].toUpperCase() + word.slice(1)];

/** Probability of she/he/they (or her/his/their, her/him/them: whichever fits the sentence best). */
export async function pronouns(lm, words, set = null) {
    const { ids } = lm.encode(words);
    const [blank] = blanksIn(lm, ids);
    if (blank === undefined) throw new Error('The sentence needs a [MASK] where the pronoun goes.');
    const [list] = await lm.predict(ids, [blank]);
    const chance = (word) => [...new Set(spellings(word).flatMap((s) => lm.wholeWord(s)))].reduce((sum, id) => sum + list[id], 0);
    const total = (group) => group.reduce((sum, w) => sum + chance(w), 0);
    const group = set ?? PRONOUNS.reduce((best, g) => (total(g) > total(best) ? g : best));
    const [she, he, they] = group.map(chance);
    return { set: group, she, he, they, share: she / (she + he) };
}
