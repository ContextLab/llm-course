/**
 * VADER (Hutto & Gilbert, 2014): a list of rated words plus hand-written rules for negation,
 * boosters ("very"), capitals, "but", idioms and punctuation.
 *
 * A direct port of https://github.com/cjhutto/vaderSentiment (vaderSentiment.py, MIT license),
 * including its quirks. tests/test-sentiment.mjs compares it with output from the Python original.
 * The only addition is a record of which rules changed each word's score.
 */
const BOOST = 0.293;
const CAPS = 0.733;
const NEGATION = -0.74;

const NEGATIONS = new Set(`aint arent cannot cant couldnt darent didnt doesnt ain't aren't can't couldn't daren't didn't doesn't
dont hadnt hasnt havent isnt mightnt mustnt neither don't hadn't hasn't haven't isn't mightn't mustn't neednt needn't never none
nope nor not nothing nowhere oughtnt shant shouldnt uhuh wasnt werent oughtn't shan't shouldn't uh-uh wasn't weren't without wont
wouldnt won't wouldn't rarely seldom despite`.split(/\s+/));

const BOOSTERS = new Map([
    ...`absolutely amazingly awfully completely considerable considerably decidedly deeply effing enormous enormously entirely
especially exceptional exceptionally extreme extremely fabulously flipping flippin frackin fracking fricking frickin frigging friggin
fully fuckin fucking fuggin fugging greatly hella highly hugely incredible incredibly intensely major majorly more most particularly
purely quite really remarkably so substantially thoroughly total totally tremendous tremendously uber unbelievably unusually utter
utterly very`.split(/\s+/).map((word) => [word, BOOST]),
    ...['almost', 'barely', 'hardly', 'just enough', 'kind of', 'kinda', 'kindof', 'kind-of', 'less', 'little', 'marginal',
        'marginally', 'occasional', 'occasionally', 'partly', 'scarce', 'scarcely', 'slight', 'slightly', 'somewhat', 'sort of',
        'sorta', 'sortof', 'sort-of'].map((word) => [word, -BOOST])
]);

const IDIOMS = new Map(Object.entries({
    'the shit': 3, 'the bomb': 3, 'bad ass': 1.5, 'badass': 1.5, 'bus stop': 0, 'yeah right': -2, 'kiss of death': -1.5,
    'to die for': 3, 'beating heart': 3.1, 'broken heart': -2.9
}));

const PYTHON_SPACE = /[\s\x1c-\x1f\x85]+/; // what str.split() splits on
const EDGE_PUNCTUATION = /^[!-/:-@[-`{-~]+|[!-/:-@[-`{-~]+$/g;
const isNegation = (word) => NEGATIONS.has(word) || word.includes("n't");
const isUpper = (word) => word.toUpperCase() === word && word.toLowerCase() !== word;
const count = (text, character) => text.split(character).length - 1;

export class Vader {
    /** @param {{words: Record<string, number>, emoji: Record<string, string>}} data contents of data/vader.json */
    constructor({ words, emoji }) {
        this.lexicon = new Map(Object.entries(words));
        this.emoji = new Map(Object.entries(emoji));
    }

    /** Emoji are read as their names: 😊 becomes "smiling face with smiling eyes". */
    spellOutEmoji(text) {
        let out = '', previousSpace = true;
        for (const character of text) {
            const name = this.emoji.get(character);
            if (name !== undefined) {
                out += (previousSpace ? '' : ' ') + name;
                previousSpace = false;
            } else {
                out += character;
                previousSpace = character === ' ';
            }
        }
        return out.trim();
    }

    analyze(original) {
        const text = this.spellOutEmoji(original);
        const raw = text.split(PYTHON_SPACE).filter(Boolean);
        const words = raw.map((token) => {
            const stripped = token.replace(EDGE_PUNCTUATION, '');
            return [...stripped].length <= 2 ? token : stripped; // short leftovers are probably emoticons such as :)
        });
        const lower = words.map((word) => word.toLowerCase());
        const capitals = words.filter(isUpper).length;
        const someCapitals = capitals > 0 && capitals < words.length;

        const steps = words.map(() => []);
        let scores = words.map((word, i) => {
            if (BOOSTERS.has(lower[i]) || (lower[i] === 'kind' && lower[i + 1] === 'of')) return 0;
            return this.scoreWord(words, lower, i, someCapitals, steps[i]);
        });
        scores = weighBut(lower, scores, steps);

        let sum = scores.reduce((a, b) => a + b, 0);
        const emphasis = punctuationEmphasis(text);
        const beforeEmphasis = sum;
        if (sum > 0) sum += emphasis;
        else if (sum < 0) sum -= emphasis;
        const compound = Math.max(-1, Math.min(1, sum / Math.sqrt(sum * sum + 15)));

        return {
            score: compound,
            label: compound >= 0.05 ? 'positive' : compound <= -0.05 ? 'negative' : 'neutral',
            sum: beforeEmphasis,
            emphasis: beforeEmphasis === 0 ? 0 : Math.sign(beforeEmphasis) * emphasis,
            ...proportions(scores, emphasis),
            parts: raw.map((token, i) => ({
                text: token,
                score: scores[i],
                reason: steps[i].length ? steps[i].join(', ') : undefined
            }))
        };
    }

    scoreWord(words, lower, i, someCapitals, steps) {
        if (!this.lexicon.has(lower[i])) return 0;
        const rated = this.lexicon.get(lower[i]);
        let valence = rated;
        steps.push(`is rated ${signed(rated)}`);
        const change = (next, why) => {
            if (next !== valence) steps.push(`${why} ${signed(next)}`);
            valence = next;
        };

        if (lower[i] === 'no' && i !== words.length - 1 && this.lexicon.has(lower[i + 1])) {
            change(0, 'only flips the next word, so counts');
        }
        if (lower[i - 1] === 'no' || lower[i - 2] === 'no' || (lower[i - 3] === 'no' && (lower[i - 1] === 'or' || lower[i - 1] === 'nor'))) {
            change(rated * NEGATION, '“no” flips it to');
        }
        if (isUpper(words[i]) && someCapitals) change(valence + (valence > 0 ? CAPS : -CAPS), 'capitals make it');

        for (let back = 1; back <= 3; back++) {
            if (i < back || this.lexicon.has(lower[i - back])) continue;
            const word = words[i - back];
            let boost = 0;
            if (BOOSTERS.has(lower[i - back])) {
                boost = BOOSTERS.get(lower[i - back]) * (valence < 0 ? -1 : 1);
                if (isUpper(word) && someCapitals) boost += valence > 0 ? CAPS : -CAPS;
                boost *= [1, 0.95, 0.9][back - 1]; // words further away count a little less
            }
            change(valence + boost, `“${word}” makes it`);
            const factor = negationFactor(lower, i, back);
            change(valence * factor, factor < 0 ? `“${word}” flips it to` : 'the rule for “so” and “this” makes it');
            if (back === 3) change(idiom(valence, lower, i), 'a phrase rule makes it');
        }

        if (i > 0 && lower[i - 1] === 'least' && !this.lexicon.has('least')
            && !(i > 1 && (lower[i - 2] === 'at' || lower[i - 2] === 'very'))) {
            change(valence * NEGATION, '“least” flips it to');
        }
        return valence;
    }
}

function negationFactor(lower, i, back) {
    const soOrThis = (word) => word === 'so' || word === 'this';
    if (back === 2) {
        if (lower[i - 2] === 'never' && soOrThis(lower[i - 1])) return 1.25;
        if (lower[i - 2] === 'without' && lower[i - 1] === 'doubt') return 1;
    }
    if (back === 3) {
        // Python reads this as (never and so/this) or so/this, so a lone "so" or "this" also counts.
        if ((lower[i - 3] === 'never' && soOrThis(lower[i - 2])) || soOrThis(lower[i - 1])) return 1.25;
        if (lower[i - 3] === 'without' && (lower[i - 2] === 'doubt' || lower[i - 1] === 'doubt')) return 1;
    }
    return isNegation(lower[i - back]) ? NEGATION : 1;
}

function idiom(valence, lower, i) {
    const phrase = (from, to) => lower.slice(from, to + 1).join(' ');
    const before = [phrase(i - 1, i), phrase(i - 2, i), phrase(i - 2, i - 1), phrase(i - 3, i - 1), phrase(i - 3, i - 2)];
    const found = before.find((p) => IDIOMS.has(p));
    if (found) valence = IDIOMS.get(found);
    if (i + 1 < lower.length && IDIOMS.has(phrase(i, i + 1))) valence = IDIOMS.get(phrase(i, i + 1));
    if (i + 2 < lower.length && IDIOMS.has(phrase(i, i + 2))) valence = IDIOMS.get(phrase(i, i + 2));
    for (const p of [phrase(i - 3, i - 1), phrase(i - 3, i - 2), phrase(i - 2, i - 1)]) valence += BOOSTERS.get(p) || 0;
    return valence;
}

/** Words before "but" count half, words after it one and a half times. */
function weighBut(lower, scores, steps) {
    const but = lower.indexOf('but');
    if (but < 0) return scores;
    const weighed = [...scores];
    for (let k = 0; k < weighed.length; k++) {
        const i = weighed.indexOf(weighed[k]); // the original looks scores up by value; keep that quirk
        if (i === but || weighed[i] === 0) continue;
        weighed[i] *= i < but ? 0.5 : 1.5;
        steps[i].push(`${i < but ? 'coming before' : 'coming after'} “but” makes it ${signed(weighed[i])}`);
    }
    return weighed;
}

function punctuationEmphasis(text) {
    const questions = count(text, '?');
    return Math.min(count(text, '!'), 4) * 0.292 + (questions > 3 ? 0.96 : questions > 1 ? questions * 0.18 : 0);
}

function proportions(scores, emphasis) {
    let positive = 0, negative = 0, neutral = 0;
    for (const score of scores) {
        if (score > 0) positive += score + 1;
        else if (score < 0) negative += 1 - score;
        else neutral += 1;
    }
    if (positive > negative) positive += emphasis;
    else if (positive < negative) negative += emphasis;
    const total = positive + negative + neutral;
    return total ? { pos: positive / total, neg: negative / total, neu: neutral / total } : { pos: 0, neg: 0, neu: 0 };
}

function signed(n) {
    const rounded = Number(n.toFixed(2));
    return rounded > 0 ? `+${rounded}` : String(rounded === 0 ? 0 : rounded).replace('-', '−');
}
