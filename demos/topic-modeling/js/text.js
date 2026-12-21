/**
 * Turning raw text into the word counts that topic models work from.
 * Shared by the page and its worker, so both see exactly the same words.
 */

/** Very common words that say little about what a text is about. */
export const STOPWORDS = new Set(`
    a able about above according across actually after again against all almost along already also
    although always am among an and another any anybody anyone anything are arent around as ask
    asked asking at away back bad based be became because become becoming been before began begin
    beginning begun being below between both but by call called calling came can cant case cases
    certain certainly come coming could couldnt day days did didnt different do does doesnt doing
    dont down due during each early either else end ends etc even ever every everybody everyone
    everything feel feeling felt few find finding first five following for found four from further
    gave get getting give given giving go going good got great had hadnt has hasnt have havent
    having he her here hers herself high him himself his how however i if important in include
    included includes including instead into is isnt it its itself ive just keep keeping kept knew
    know knowing known large last late later least leave leaving less let likely little long made
    make making many may me might more most much must my name named near need needed needing neither
    never new next no nobody nor not nothing now of off often old on once one only or other our
    ourselves out over own part parts people per perhaps person place places point points possible
    probably put quite rather really right said same saw say saying second see seeing seem seemed
    seeming seen several shall she should shouldnt show showed showing shown side sides simply since
    small so some somebody someone something still such take taking tell telling than that thats the
    their them themselves then there theres these they theyre thing things think thinking third this
    those though thought three through throughout time times to today told too took toward towards
    tried try trying two under until up upon us use used using usually very via want wanted wanting
    was wasnt way ways we well went were werent weve what when where whether which while who why
    will with within without wont worked working works would wouldnt year years yes yet you young
    your youre yours yourself yourselves
`.trim().split(/\s+/));

const VOWEL = /[aeiouy]/;

/** Undo the doubling in "running" -> "runn" -> "run", but leave "roll", "pass" and "buzz" alone. */
const undouble = (stem) => (/([^aeioulsz])\1$/.test(stem) ? stem.slice(0, -1) : stem);

/**
 * Strip one common English word ending. Rough on purpose: it merges "season" and
 * "seasons", but like every rule-based stemmer it makes mistakes ("master" -> "mast").
 */
export function stem(word) {
    if (word.length < 5 || /\d/.test(word)) return word;
    if (/(ies|ied)$/.test(word)) return word.slice(0, -3) + 'y';
    if (/(sses|shes|ches|xes|zes)$/.test(word)) return word.slice(0, -2);
    if (/[^su]s$/.test(word)) return stem(word.slice(0, -1));
    for (const ending of ['ing', 'est', 'ed', 'ly', 'er']) {
        if (!word.endsWith(ending)) continue;
        const base = word.slice(0, -ending.length);
        if (base.length < (/^e(r|st)$/.test(ending) ? 4 : 3) || !VOWEL.test(base)) return word;
        return ending === 'ly' ? base : undouble(base);
    }
    return word;
}

/**
 * Find the words in a text and where they are.
 * @returns {{start: number, end: number, term: string}[]} in reading order
 */
export function tokenSpans(text, { removeStopwords = true, useStemming = false } = {}) {
    const spans = [];
    // Letters and digits of any alphabet, allowing an apostrophe inside a word.
    for (const match of text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['\u2019][\p{L}\p{M}]+)*/gu)) {
        const term = match[0].toLowerCase().replace(/['\u2019]s$/, '').replace(/['\u2019]/g, '');
        if (term.length < 3 || (removeStopwords && STOPWORDS.has(term))) continue;
        spans.push({ start: match.index, end: match.index + match[0].length, term: useStemming ? stem(term) : term, surface: term });
    }
    return spans;
}

/** Just the words of a text, in order. */
export const tokenize = (text, options) => tokenSpans(text, options).map((span) => span.term);

/** How much to prune: rare words carry no co-occurrence information, and very common ones no contrast. */
export function pruningFor(numDocs) {
    return {
        minDocs: numDocs >= 500 ? 5 : numDocs >= 40 ? 2 : 1,
        maxDocShare: numDocs >= 500 ? 0.35 : numDocs >= 40 ? 0.5 : 1
    };
}

/**
 * Tokenize a collection and number its words. `vocabulary` maps a word (or its stem) to its number;
 * `words` lists them for display. Keeping common words also turns off the "too common" pruning.
 * @returns corpus with flat arrays: the words of document d are wordIds[docStart[d] .. docStart[d + 1]]
 */
export function buildCorpus(texts, options = {}) {
    const { minDocs, maxDocShare } = { ...pruningFor(texts.length), ...(options.removeStopwords === false && { maxDocShare: 1 }), ...options };
    const forms = new Map(); // stem -> how often each full word stood for it
    const tokens = texts.map((text) => tokenSpans(text, options).map(({ term, surface }) => {
        if (options.useStemming) {
            if (!forms.has(term)) forms.set(term, new Map());
            forms.get(term).set(surface, (forms.get(term).get(surface) || 0) + 1);
        }
        return term;
    }));
    /** Show a stem as its most common full word: "sery" reads better as "series". */
    const display = (term) => (forms.has(term) ? [...forms.get(term)].reduce((a, b) => (b[1] > a[1] ? b : a))[0] : term);

    const docCount = new Map();
    for (const doc of tokens) for (const term of new Set(doc)) docCount.set(term, (docCount.get(term) || 0) + 1);

    const vocabulary = new Map();
    const words = [];
    const docFrequency = [];
    for (const [term, count] of docCount) {
        if (count < minDocs || count > maxDocShare * texts.length || /^\d+$/.test(term)) continue;
        vocabulary.set(term, words.length);
        words.push(display(term));
        docFrequency.push(count);
    }

    const docStart = new Int32Array(texts.length + 1);
    const ids = [];
    tokens.forEach((doc, d) => {
        for (const term of doc) {
            const id = vocabulary.get(term);
            if (id !== undefined) ids.push(id);
        }
        docStart[d + 1] = ids.length;
    });

    const wordCounts = new Int32Array(words.length);
    for (const id of ids) wordCounts[id]++;
    return {
        numDocs: texts.length, vocabulary, words, docStart,
        wordIds: Int32Array.from(ids), wordCounts, docFrequency: Int32Array.from(docFrequency)
    };
}

/** Small seeded random number generator (mulberry32), so that a run can be repeated exactly. */
export function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
