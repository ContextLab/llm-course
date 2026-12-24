/** The example sentences. After changing any, run scripts/build.mjs so that data/ holds their vectors. */

/** Which is closer in meaning to `start`: `same` or `other`? `order` says which is shown first. */
export const TRIPLES = [
    { id: 'no-overlap', title: 'No words in common', start: 'The doctor cured my illness.', same: 'A physician healed her sickness.', other: 'The doctor parked my car.', first: 'other',
        note: 'The paraphrase shares no word with the first sentence, so TF-IDF gives it exactly 0. The other three know that “doctor” and “physician” are related, because the words appear in similar contexts in the text they learned from.' },
    { id: 'dessert', title: 'Meaning against overlap', start: 'The kids bought ice cream.', same: 'Some children got frozen desserts.', other: 'The kids bought new shoes.', first: 'same',
        note: 'The averages also reward the repeated words and the similar sentence shape. MiniLM was trained on pairs of texts that belong together, so its vectors depend more on what a sentence says as a whole.' },
    { id: 'bank', title: 'Two kinds of bank', start: 'I deposited money at the bank.', same: 'She opened a savings account.', other: 'We sat by the river bank.', first: 'other',
        note: 'TF-IDF and GloVe treat the two banks as one word, which pulls the river sentence closer. BERT and MiniLM read “bank” together with its neighbors. The next tab looks inside.' },
    { id: 'order', title: 'Who bit whom?', start: 'The dog bit the man.', same: 'The man was bitten by the dog.', other: 'The man bit the dog.', first: 'same',
        note: 'TF-IDF and the GloVe average score “The man bit the dog” at 1.00: same words, same vector, whatever the order. BERT and MiniLM do read the order, so they score slightly less than 1, but they still prefer the wrong sentence.' },
    { id: 'negation', title: 'The word “not”', start: 'I am happy with my new phone.', same: 'My new phone is great.', other: 'I am not happy with my new phone.', first: 'same',
        note: 'One small word turns the meaning around, but the topic and nearly all of the words stay the same. All four methods mostly measure what a sentence is about.' },
    { id: 'opposite', title: 'Opposites', start: 'The company lowered its prices.', same: 'The firm made its products cheaper.', other: 'The company raised its prices.', first: 'other',
        note: 'Opposites such as “lowered” and “raised” appear in the same kinds of sentences. A method that learns from contexts therefore gives them similar vectors.' },
    { id: 'number', title: 'An exact number', start: 'Where is order 48213?', same: 'Order 48213 has shipped.', other: 'Where is order 48231?', first: 'other',
        note: 'Look closely at the numbers. Counting words wins here: a rare word that matches exactly is strong evidence. GloVe has no vector for either number, and the other two find the two questions nearly identical. This is one reason search engines often combine word matching with embeddings.' },
    { id: 'easy', title: 'An easy one', start: 'The chef cooked pasta for dinner.', same: 'The chef made pasta for dinner.', other: 'The pilot landed the plane.', first: 'same',
        note: 'Everyone gets this right, but look at the scores. BERT gives the unrelated sentence a number that would be a high score for TF-IDF. Scores from different methods are not on one scale, so compare the order, not the numbers.' }
];

/**
 * One word in several sentences, grouped by meaning. The places in the sentence vary on purpose.
 * `probes` are words for each meaning, to see which one the single GloVe vector leans to.
 */
export const SENSES = [
    { word: 'bank', groups: [
        { name: 'money', probe: 'money', sentences: ['I deposited money at the bank.', 'The bank approved my loan.', 'She works for a large bank in New York.'] },
        { name: 'river', probe: 'river', sentences: ['We sat by the river bank.', 'The boat drifted to the muddy bank.', 'Trees grow along the bank of the stream.'] },
        { name: 'turn', probe: 'tilt', sentences: ['The plane will bank left.', 'Pilots bank the aircraft to turn.'] }
    ] },
    { word: 'cells', groups: [
        { name: 'biology', probe: 'tissue', sentences: ['The cells in the body divide.', 'White blood cells fight infection.', 'Cancer starts when cells grow out of control.'] },
        { name: 'prison', probe: 'prison', sentences: ['The cells in the prison were cold.', 'Guards locked the prisoners in their cells.', 'The jail has forty cells on each floor.'] }
    ] },
    { word: 'bat', groups: [
        { name: 'animal', probe: 'animal', sentences: ['A bat flew out of the cave.', 'The bat hunts insects at night.', 'We saw a bat hanging from a branch.'] },
        { name: 'sports', probe: 'baseball', sentences: ['He swung the bat and missed the ball.', 'The player broke his bat.', 'She bought a wooden bat for the baseball game.'] }
    ] },
    { word: 'spring', groups: [
        { name: 'season', probe: 'summer', sentences: ['The flowers bloom in spring.', 'Last spring was very rainy.', 'The course is taught every spring.'] },
        { name: 'water', probe: 'water', sentences: ['We drank from a cold mountain spring.', 'Water flows from the spring into the lake.'] },
        { name: 'metal coil', probe: 'coil', sentences: ['The spring in the mattress is broken.', 'He pressed the metal spring until it snapped.'] }
    ] }
];

export const OWN = { start: 'My train was late this morning.', first: 'The subway was delayed today.', second: 'My train was early this morning.' };
export const OWN_WORD = { word: 'light', a: 'Please turn on the light.', b: 'This suitcase is very light.' };
