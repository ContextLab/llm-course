/**
 * The 24 sentences used to measure what each head does, with hand-made labels.
 *
 * `objects`: [object, its verb], `possessives`: [my/her/its…, the thing owned],
 * `pronouns`: [pronoun, the noun it stands for]. "her#2" is the second "her" in the sentence.
 * Pronouns count as objects. A pronoun is left out of `pronouns` if only another pronoun comes before it ("He … he").
 * The labels are only used for scoring. No model sees them.
 */
export const SENTENCES = [
    { text: 'the robots will bring' },
    { text: 'The robot flipped the pancakes because they were burning.', objects: [['pancakes', 'flipped']], pronouns: [['they', 'pancakes']] },
    { text: 'The dog chased the cat, and the cat chased the mouse.', objects: [['cat', 'chased'], ['mouse', 'chased#2']] },
    { text: 'The robots will bring food, and the robots will bring water.', objects: [['food', 'bring'], ['water', 'bring#2']] },
    { text: 'My sister lost her spare keys, so she called a neighbor.', objects: [['keys', 'lost'], ['neighbor', 'called']], possessives: [['My', 'sister'], ['her', 'keys']], pronouns: [['her', 'sister'], ['she', 'sister']] },
    { text: 'red, green, blue, red, green, blue, red, green' },
    { text: 'The chef tasted the soup, and then she added more salt.', objects: [['soup', 'tasted'], ['salt', 'added']], pronouns: [['she', 'chef']] },
    { text: 'The teacher praised the students because they finished their difficult homework.', objects: [['students', 'praised'], ['homework', 'finished']], possessives: [['their', 'homework']], pronouns: [['they', 'students'], ['their', 'students']] },
    { text: 'A small boat carried the old man across the river.', objects: [['man', 'carried']] },
    { text: 'When the movie ended, the audience left the theater.', objects: [['theater', 'left']] },
    { text: 'He wrote a long letter to his old mother, but he never mailed it.', objects: [['letter', 'wrote'], ['it', 'mailed']], possessives: [['his', 'mother']], pronouns: [['it', 'letter']] },
    { text: 'The company sold its largest factory and its trucks.', objects: [['factory', 'sold'], ['trucks', 'sold']], possessives: [['its', 'factory'], ['its#2', 'trucks']], pronouns: [['its', 'company'], ['its#2', 'company']] },
    { text: 'Rain fell on the roof, on the road, and on the river.' },
    { text: 'The museum opened a new exhibit about ancient Egypt.', objects: [['exhibit', 'opened']] },
    { text: 'Maria bought a bike and rode it to her new office.', objects: [['bike', 'bought'], ['it', 'rode']], possessives: [['her', 'office']], pronouns: [['it', 'bike'], ['her', 'Maria']] },
    { text: 'The scientist explained her surprising results, and the reporter wrote them down.', objects: [['results', 'explained'], ['them', 'wrote']], possessives: [['her', 'results']], pronouns: [['her', 'scientist'], ['them', 'results']] },
    { text: 'If you plant the seeds in April, you will see flowers in June.', objects: [['seeds', 'plant'], ['flowers', 'see']] },
    { text: 'The king lost his golden crown, and the queen found the crown.', objects: [['crown', 'lost'], ['crown#2', 'found']], possessives: [['his', 'crown']], pronouns: [['his', 'king']] },
    { text: 'Paris is in France, and Rome is in Italy.' },
    { text: 'The class read the book, discussed the book, and returned the book.', objects: [['book', 'read'], ['book#2', 'discussed'], ['book#3', 'returned']] },
    { text: 'Our neighbors painted their house, and now our house looks dull.', objects: [['house', 'painted']], possessives: [['Our', 'neighbors'], ['their', 'house'], ['our#2', 'house#2']], pronouns: [['their', 'neighbors']] },
    { text: 'The bird built a nest, and then it guarded the nest.', objects: [['nest', 'built'], ['nest#2', 'guarded']], pronouns: [['it', 'bird']] },
    { text: 'The old bridge survived the storm without any damage.', objects: [['storm', 'survived']] },
    { text: 'The committee rejected the plan because it was too expensive.', objects: [['plan', 'rejected']], pronouns: [['it', 'plan']] }
];
