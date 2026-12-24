/**
 * Naive Bayes trained on labeled movie reviews (see data/build_data.py).
 * Each word that appeared in training is a vote: how much more often did it appear in positive
 * reviews than in negative ones? The votes are added up as if words had nothing to do with each other.
 */

/** Keep in step with words() in data/build_data.py. */
export const tokenize = (text) => [...text.matchAll(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu)];

export class NaiveBayes {
    /** @param {{reviews: [number, number], words: Record<string, [number, number]>}} data contents of data/naive-bayes.json */
    constructor({ reviews, words }) {
        this.reviews = reviews;
        this.words = new Map(Object.entries(words));
    }

    /** Logarithm of (share of positive reviews with this word) / (share of negative ones), or null if unknown. */
    vote(word) {
        const counts = this.words.get(word);
        if (!counts) return null;
        const share = (i) => (counts[i] + 1) / (this.reviews[i] + 2); // +1 so that no word is ever impossible
        return Math.log(share(0) / share(1));
    }

    analyze(text) {
        const seen = new Set();
        const parts = [];
        let total = Math.log(this.reviews[0] / this.reviews[1]), known = 0;
        for (const [shown] of tokenize(text)) {
            const word = shown.toLowerCase();
            const vote = this.vote(word);
            if (vote === null) {
                parts.push({ text: shown, score: 0, unknown: true });
            } else if (seen.has(word)) {
                parts.push({ text: shown, score: 0 }); // each word votes once per text
            } else {
                const [positive, negative] = this.words.get(word);
                parts.push({ text: shown, score: vote, reason: `was in ${positive} positive and ${negative} negative training reviews` });
                total += vote;
                known++;
            }
            seen.add(word);
        }
        const probability = 1 / (1 + Math.exp(-total));
        return { score: probability, logOdds: total, known, label: known === 0 ? 'neutral' : probability >= 0.5 ? 'positive' : 'negative', parts };
    }
}
