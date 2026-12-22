/** Word pairs for the few-shot activity. The first six are examples; the model is tested on the other ten. */
const parse = (list) => list.split(', ').map((pair) => pair.split(' '));

export const EXAMPLES = 6;
export const TASKS = [
    { name: 'Opposites', pairs: parse('hot cold, big small, up down, fast slow, early late, open closed, happy sad, old young, full empty, light dark, high low, wet dry, strong weak, rich poor, loud quiet, first last') },
    { name: 'Plurals', pairs: parse('cup cups, child children, mouse mice, box boxes, foot feet, leaf leaves, man men, city cities, tooth teeth, dog dogs, woman women, goose geese, baby babies, knife knives, person people, fish fish') },
    { name: 'Past tense', pairs: parse('go went, eat ate, run ran, see saw, take took, write wrote, sing sang, buy bought, walk walked, give gave, think thought, fly flew, swim swam, break broke, come came, know knew') },
    { name: 'Capital letters', pairs: parse('hat HAT, dog DOG, sun SUN, top TOP, red RED, map MAP, bed BED, big BIG, run RUN, war WAR, sea SEA, car CAR, day DAY, man MAN, art ART, box BOX') },
    { name: 'Kinds of things', pairs: parse('apple fruit, dog animal, rose flower, hammer tool, carrot vegetable, piano instrument, banana fruit, horse animal, tulip flower, violin instrument, cow animal, orange fruit, guitar instrument, daisy flower, sheep animal, saw tool') },
    { name: 'Capital cities', pairs: parse('France Paris, Japan Tokyo, Italy Rome, Egypt Cairo, Spain Madrid, Russia Moscow, Greece Athens, Cuba Havana, Peru Lima, Germany Berlin, England London, China Beijing, Ireland Dublin, Norway Oslo, Austria Vienna, Iraq Baghdad') }
];

/** Examples, one per line, and then the question for the model to complete. */
export const prompt = (pairs, question) => [...pairs.map(([a, b]) => `${a} -> ${b}`), `${question} ->`].join('\n');

/**
 * Let the model complete the last line, always taking the top token.
 * @param {{encode: Function, next: Function, decode: Function, isEnd: Function}} model
 * @param {(scores: Float32Array) => number} top returns the ID with the highest score
 */
export async function answer(model, text, top, longest = 8) {
    const ids = model.encode(text), start = ids.length;
    while (ids.length < start + longest) {
        const [scores] = await model.next([ids]);
        const id = top(scores);
        if (model.isEnd(id)) break;
        ids.push(id);
        if (model.decode(ids.slice(start)).trimStart().includes('\n')) break;
    }
    return model.decode(ids.slice(start)).trim().split('\n')[0].trim();
}
