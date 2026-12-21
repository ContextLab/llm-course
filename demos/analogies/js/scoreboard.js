/** Grade the vectors on the analogy test set that came with word2vec. */

import { seededRandom } from './geometry.js';

export const CATEGORIES = {
    'capital-common-countries': 'Capitals (well-known countries)',
    'capital-world': 'Capitals (whole world)',
    'gram6-nationality-adjective': 'Country to nationality',
    'gram3-comparative': 'big, bigger',
    'family': 'Family and gender words',
    'gram4-superlative': 'big, biggest',
    'gram8-plural': 'cat, cats',
    'gram5-present-participle': 'walk, walking',
    'gram9-plural-verbs': 'walk, walks',
    'gram7-past-tense': 'walking, walked',
    'city-in-state': 'US city to its state',
    'gram1-adjective-to-adverb': 'calm, calmly',
    'gram2-opposite': 'likely, unlikely',
    'currency': 'Country to currency'
};

/** `count` random questions "x is to y as z is to ?" from pairs whose words the model knows. */
export function sampleQuestions(model, pairs, count, seed) {
    const known = pairs.filter((pair) => pair.every((w) => model.hasWord(w)));
    const questions = [];
    for (const [b, a] of known) for (const [c, answer] of known) if (b !== c && a !== answer) questions.push({ b, a, c, answer });
    const random = seededRandom(seed);
    for (let i = questions.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [questions[i], questions[j]] = [questions[j], questions[i]];
    }
    return questions.slice(0, count);
}

/** Answer one question three ways: leaving out the typed words, allowing them, and with no arithmetic at all. */
export function answerQuestion(model, { a, b, c, answer }) {
    const solved = model.solveAnalogy(a, b, c, 1);
    const right = model.indexOf(answer);
    const withRule = solved.predictions[0].word;
    const withoutRule = solved.everything[0].word;
    const noArithmetic = model.findNearestNeighbors(model.getUnitVector(c), 1, new Set([a, b, c]))[0].word;
    const is = (word) => model.indexOf(word) === right;
    return {
        a, b, c, answer, withRule, withoutRule, noArithmetic,
        correct: { withRule: is(withRule), withoutRule: is(withoutRule), noArithmetic: is(noArithmetic) }
    };
}
