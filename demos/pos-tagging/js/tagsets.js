/**
 * The labels used in this demo, with plain-language descriptions, and the
 * conversion from Penn Treebank tags (which the neural model predicts) to the
 * 17 Universal tags.
 */

/** Universal part-of-speech tags: https://universaldependencies.org/u/pos/ */
export const UNIVERSAL = {
    NOUN: { name: 'noun', about: 'a person, place, thing or idea', examples: 'dog, city, happiness' },
    PROPN: { name: 'proper noun', about: 'the name of a particular person, place or thing', examples: 'Paris, Google, May' },
    PRON: { name: 'pronoun', about: 'stands in for a noun, including possessives', examples: 'she, it, her, who' },
    VERB: { name: 'verb', about: 'an action, event or state', examples: 'run, think, broke' },
    AUX: { name: 'auxiliary', about: 'a helping verb, and every form of "be"', examples: 'is, will, can, has (gone)' },
    ADJ: { name: 'adjective', about: 'describes a noun', examples: 'quick, tall, red' },
    ADV: { name: 'adverb', about: 'describes a verb, adjective or adverb', examples: 'quickly, very, when' },
    DET: { name: 'determiner', about: 'introduces a noun', examples: 'the, a, this, every' },
    ADP: { name: 'adposition', about: 'a preposition: relates a noun to something else', examples: 'in, on, with, of' },
    CCONJ: { name: 'coordinating conjunction', about: 'joins two equal parts', examples: 'and, or, but' },
    SCONJ: { name: 'subordinating conjunction', about: 'introduces a dependent clause', examples: 'because, that, if' },
    PART: { name: 'particle', about: 'a small grammatical word that fits nowhere else', examples: "not, to (go), 's" },
    NUM: { name: 'number', about: 'a number word or digits', examples: 'two, 1961, 3.5' },
    INTJ: { name: 'interjection', about: 'an exclamation or social word', examples: 'oh, hello, please' },
    PUNCT: { name: 'punctuation', about: 'a punctuation mark', examples: '. , ? !' },
    SYM: { name: 'symbol', about: 'a symbol that is not punctuation', examples: '$, %, +' },
    X: { name: 'other', about: 'anything that fits no other category', examples: 'foreign words, web addresses' }
};

/** Penn Treebank tags, as extended by OntoNotes and spaCy. */
export const PENN = {
    NN: 'noun, singular', NNS: 'noun, plural', NNP: 'proper noun, singular', NNPS: 'proper noun, plural',
    VB: 'verb, base form (eat)', VBD: 'verb, past tense (ate)', VBG: 'verb, -ing form (eating)',
    VBN: 'verb, past participle (eaten)', VBP: 'verb, present, not he/she/it (eat)', VBZ: 'verb, present, he/she/it (eats)',
    MD: 'modal verb (can, will, must)',
    JJ: 'adjective', JJR: 'adjective, comparative (bigger)', JJS: 'adjective, superlative (biggest)',
    RB: 'adverb', RBR: 'adverb, comparative (faster)', RBS: 'adverb, superlative (fastest)', RP: 'particle of a verb (give up)',
    PRP: 'personal pronoun (I, she, them)', PRP$: 'possessive pronoun (my, her)',
    WP: 'wh-pronoun (who, what)', WP$: 'possessive wh-pronoun (whose)', WDT: 'wh-determiner (which)', WRB: 'wh-adverb (when, how)',
    DT: 'determiner (the, a, this)', PDT: 'predeterminer (all the)', EX: 'existential "there"',
    IN: 'preposition or subordinating conjunction', TO: 'the word "to"', CC: 'coordinating conjunction (and, or)',
    CD: 'number', POS: "possessive ending ('s)", UH: 'interjection', FW: 'foreign word', LS: 'list item marker',
    SYM: 'symbol', $: 'currency sign', HYPH: 'hyphen', NFP: 'decorative punctuation', ADD: 'web or email address',
    AFX: 'prefix or suffix', XX: 'unknown', '.': 'sentence-ending punctuation', ',': 'comma', ':': 'colon, dash or ellipsis',
    '-LRB-': 'opening bracket', '-RRB-': 'closing bracket', '``': 'opening quotation mark', "''": 'closing quotation mark'
};

/** Dependency relations (ClearNLP labels, the ones spaCy uses). "dependent" is the word the arrow points to. */
export const RELATIONS = {
    ROOT: 'the head of the whole sentence, usually its main verb',
    nsubj: 'subject: who or what the verb is about', nsubjpass: 'subject of a passive verb: who or what it is done to',
    csubj: 'a clause acting as the subject', csubjpass: 'a clause acting as the subject of a passive verb',
    dobj: 'direct object: who or what it is done to', dative: 'indirect object: who receives it',
    pobj: 'object of a preposition', prep: 'preposition attached to the word it modifies', pcomp: 'clause or phrase after a preposition',
    agent: '"by" introducing the doer of a passive verb',
    det: 'determiner of a noun', predet: 'word before the determiner', amod: 'adjective describing a noun',
    nummod: 'number modifying a noun', quantmod: 'modifier of a number', poss: 'possessor', case: 'possessive ending',
    compound: 'part of a compound noun or name', nmod: 'noun modifying another noun', appos: 'renames the noun before it',
    acl: 'clause describing a noun', relcl: 'relative clause describing a noun',
    advmod: 'adverb modifying a word', npadvmod: 'noun phrase used as an adverb', advcl: 'clause modifying a verb', neg: 'negation',
    aux: 'helping verb', auxpass: 'helping verb of a passive', attr: 'what the subject is said to be', acomp: 'adjective completing a verb',
    ccomp: 'full clause completing a verb', xcomp: 'verb phrase completing a verb', oprd: 'completes the object',
    mark: 'word introducing a clause', cc: 'conjunction joining two parts', preconj: 'word before a pair (both, either)',
    conj: 'second part joined by a conjunction', prt: 'particle belonging to a verb', expl: 'placeholder such as "there"',
    intj: 'interjection', parataxis: 'loosely attached clause', punct: 'punctuation', meta: 'extra material', dep: 'unclassified link'
};

// Universal Dependencies defines these by the word itself, so both taggers get the same treatment.
export const BE = new Set(['be', 'am', 'is', 'are', 'was', 'were', 'been', 'being', "'m", "'re", "'s"]);
export const INDEFINITE = /^(some|any|every|no)(thing|one|body)$/;
const FIXED = {
    NN: 'NOUN', NNS: 'NOUN', NNP: 'PROPN', NNPS: 'PROPN', MD: 'AUX', JJ: 'ADJ', JJR: 'ADJ', JJS: 'ADJ',
    RB: 'ADV', RBR: 'ADV', RBS: 'ADV', WRB: 'ADV', RP: 'ADP', PRP: 'PRON', PRP$: 'PRON', WP: 'PRON', WP$: 'PRON', EX: 'PRON',
    PDT: 'DET', CC: 'CCONJ', CD: 'NUM', POS: 'PART', UH: 'INTJ', SYM: 'SYM', $: 'SYM',
    FW: 'X', LS: 'X', ADD: 'X', AFX: 'X', XX: 'X'
};

/**
 * Convert a Penn tag to a Universal tag. A few Penn tags cover two Universal ones
 * (IN is both "in" and "because"), so the word's role in the sentence decides.
 * @param {string} penn
 * @param {string} word
 * @param {string} relation dependency relation of the word to its head
 */
export function pennToUniversal(penn, word, relation) {
    const w = word.toLowerCase().replace('’', "'");
    if (penn.startsWith('VB')) return BE.has(w) || relation === 'aux' || relation === 'auxpass' ? 'AUX' : 'VERB';
    if (penn === 'IN') return relation === 'mark' ? 'SCONJ' : 'ADP';
    if (penn === 'TO') return relation === 'prep' ? 'ADP' : 'PART';
    if (penn === 'DT' && /^(the|an?|every|no)$/.test(w)) return 'DET';
    if (penn === 'DT' || penn === 'WDT') return relation === 'det' || relation === 'predet' ? 'DET' : 'PRON'; // "this book", "this is"
    if (penn === 'NN' && INDEFINITE.test(w)) return 'PRON';
    if (penn === 'NN' && /^[%#+=]$/.test(w)) return 'SYM';
    if (penn === 'RB' && (w === 'not' || w === "n't")) return 'PART';
    return FIXED[penn] || 'PUNCT';
}
