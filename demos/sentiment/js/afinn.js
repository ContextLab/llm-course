/**
 * AFINN (Finn Årup Nielsen, 2011): add up the ratings of the words on the list, nothing else.
 * Matches the reference Python package, https://github.com/fnielsen/afinn.
 */
const LETTER = '[\\p{L}\\p{N}_]';
const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class Afinn {
    /** @param {Record<string, number>} ratings contents of data/afinn.json */
    constructor(ratings) {
        this.ratings = new Map(Object.entries(ratings));
        const longestFirst = [...this.ratings.keys()].sort((a, b) => b.length - a.length).map(escape);
        this.pattern = new RegExp(`(?<!${LETTER})(?:${longestFirst.join('|')})(?!${LETTER})`, 'gu');
    }

    analyze(original) {
        const text = original.replace(/\s+/g, ' ');
        const parts = [];
        let end = 0, score = 0;
        // Lowercasing can change the length of a few rare letters (İ), so cut from the lowercased text only if it does.
        const lower = text.toLowerCase();
        const shown = lower.length === text.length ? text : lower;
        const plain = (piece) => { for (const word of piece.split(/\s+/)) if (word) parts.push({ text: word, score: 0 }); };
        for (const match of lower.matchAll(this.pattern)) {
            plain(shown.slice(end, match.index));
            end = match.index + match[0].length;
            const rating = this.ratings.get(match[0]);
            score += rating;
            parts.push({ text: shown.slice(match.index, end), score: rating, reason: `is rated ${signed(rating)} on the list` });
        }
        plain(shown.slice(end));
        return { score, label: score > 0 ? 'positive' : score < 0 ? 'negative' : 'neutral', parts };
    }
}

function signed(n) { return n > 0 ? `+${n}` : String(n).replace('-', '−'); }
