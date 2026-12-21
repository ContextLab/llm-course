#!/usr/bin/env node
/**
 * Comprehensive Test Suite for Sentiment Analysis (Demo 09)
 * Run with: node test-sentiment.mjs
 *
 * Tests cover:
 * - Positive/Negative/Neutral sentiment detection
 * - Intensity variations (mild to extreme)
 * - Negation handling (single, double, triple)
 * - Intensifiers and diminishers
 * - Mixed sentiment
 * - Edge cases (empty, punctuation, emojis, capitalization)
 * - Score calculation accuracy
 */

import { readFileSync } from 'node:fs';
import { Afinn } from '../demos/sentiment/js/afinn.js';
import { Vader } from '../demos/sentiment/js/vader.js';
import { NaiveBayes, tokenize } from '../demos/sentiment/js/naive-bayes.js';
import { splitPieces } from '../demos/sentiment/js/neural.js';
import { TRICKY } from '../demos/sentiment/js/tricky.js';
import { balancedSample, csvCell, interval, measure, parseList } from '../demos/sentiment/js/evaluate.js';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = (name) => readJson(`../demos/sentiment/data/${name}`);

/**
 * The demo's own VADER, with result names as the assertions below use them. Earlier versions of this
 * file tested a copy of a 100-word imitation; twelve assertions that only held for the imitation
 * now hold the values that the original Python VADER gives.
 */
class SentimentAnalyzer {
    constructor() { this.vader = new Vader(data('vader.json')); }
    analyzeWithRules(text) {
        const { label, score, pos, neg, neu, parts } = this.vader.analyze(text);
        return { sentiment: label, compound: score, scores: { positive: pos, negative: neg, neutral: neu }, wordScores: parts.map((p) => ({ token: p.text, score: p.score })) };
    }
}

class TestRunner {
    constructor() {
        this.passed = 0;
        this.failed = 0;
        this.total = 0;
    }

    assert(condition, testName, expected, actual) {
        this.total++;
        if (condition) {
            console.log(`✓ PASS: ${testName}`);
            this.passed++;
        } else {
            console.log(`✗ FAIL: ${testName}`);
            console.log(`  Expected: ${JSON.stringify(expected)}`);
            console.log(`  Actual: ${JSON.stringify(actual)}`);
            this.failed++;
        }
    }

    assertEqual(actual, expected, testName) {
        this.assert(actual === expected, testName, expected, actual);
    }

    assertGreaterThan(actual, threshold, testName) {
        this.assert(actual > threshold, testName, `> ${threshold}`, actual);
    }

    assertLessThan(actual, threshold, testName) {
        this.assert(actual < threshold, testName, `< ${threshold}`, actual);
    }

    assertGreaterThanOrEqual(actual, threshold, testName) {
        this.assert(actual >= threshold, testName, `>= ${threshold}`, actual);
    }

    assertLessThanOrEqual(actual, threshold, testName) {
        this.assert(actual <= threshold, testName, `<= ${threshold}`, actual);
    }

    assertInRange(actual, min, max, testName) {
        this.assert(actual >= min && actual <= max, testName, `${min} to ${max}`, actual);
    }

    assertTruthy(actual, testName) {
        this.assert(!!actual, testName, 'truthy', actual);
    }

    printSummary() {
        console.log('\n' + '='.repeat(70));
        console.log(`Test Summary: ${this.passed}/${this.total} passed, ${this.failed} failed`);
        console.log('='.repeat(70));
        return this.failed === 0;
    }
}

async function runTests() {
    console.log('='.repeat(70));
    console.log('Comprehensive Sentiment Analysis Test Suite (Demo 09)');
    console.log('='.repeat(70));
    console.log();

    const runner = new TestRunner();
    const analyzer = new SentimentAnalyzer();

    // ========================================================================
    // Test Group 1: Basic Positive Sentiment (Various Intensities)
    // ========================================================================
    console.log('\n--- Test Group 1: Positive Sentiment (Various Intensities) ---\n');

    const pos1 = analyzer.analyzeWithRules("This is good");
    runner.assertEqual(pos1.sentiment, 'positive', "Basic positive word");
    runner.assertGreaterThan(pos1.compound, 0, "Positive compound score for 'good'");

    const pos2 = analyzer.analyzeWithRules("This is great");
    runner.assertEqual(pos2.sentiment, 'positive', "Strong positive word");
    runner.assertGreaterThan(pos2.compound, pos1.compound, "'Great' should score higher than 'good'");

    const pos3 = analyzer.analyzeWithRules("This is excellent");
    runner.assertEqual(pos3.sentiment, 'positive', "Very strong positive word");
    runner.assertInRange(pos3.compound, 0.57184, 0.57196, "This is excellent (as in Python VADER)");

    const pos4 = analyzer.analyzeWithRules("I love this amazing product");
    runner.assertEqual(pos4.sentiment, 'positive', "Multiple positive words");
    runner.assertGreaterThan(pos4.compound, pos3.compound, "Multiple positives should amplify score");

    const pos5 = analyzer.analyzeWithRules("Wonderful, fantastic, and absolutely brilliant!");
    runner.assertEqual(pos5.sentiment, 'positive', "Multiple strong positive words");
    runner.assertGreaterThan(pos5.compound, 0.5, "Very high compound score for multiple positives");

    const pos6 = analyzer.analyzeWithRules("Nice and pleasant experience");
    runner.assertEqual(pos6.sentiment, 'positive', "Mild positive sentiment");

    const pos7 = analyzer.analyzeWithRules("I appreciate your help");
    runner.assertEqual(pos7.sentiment, 'positive', "Positive appreciation");

    const pos8 = analyzer.analyzeWithRules("Outstanding performance, highly recommend");
    runner.assertEqual(pos8.sentiment, 'positive', "Professional positive review");

    // ========================================================================
    // Test Group 2: Basic Negative Sentiment (Various Intensities)
    // ========================================================================
    console.log('\n--- Test Group 2: Negative Sentiment (Various Intensities) ---\n');

    const neg1 = analyzer.analyzeWithRules("This is bad");
    runner.assertEqual(neg1.sentiment, 'negative', "Basic negative word");
    runner.assertLessThan(neg1.compound, 0, "Negative compound score for 'bad'");

    const neg2 = analyzer.analyzeWithRules("This is terrible");
    runner.assertEqual(neg2.sentiment, 'negative', "Strong negative word");
    runner.assertInRange(neg2.compound, -0.47676, -0.47664, "This is terrible (as in Python VADER)");

    const neg3 = analyzer.analyzeWithRules("This is awful and horrible");
    runner.assertEqual(neg3.sentiment, 'negative', "Multiple negative words");
    runner.assertLessThan(neg3.compound, neg2.compound, "Multiple negatives should amplify score");

    const neg4 = analyzer.analyzeWithRules("I hate this terrible product");
    runner.assertEqual(neg4.sentiment, 'negative', "Strong negative emotion");
    runner.assertLessThan(neg4.compound, -0.3, "Strong negative compound score");

    const neg5 = analyzer.analyzeWithRules("Pathetic, useless, and utterly disappointing");
    runner.assertEqual(neg5.sentiment, 'negative', "Multiple strong negatives");
    runner.assertLessThan(neg5.compound, -0.5, "Very low compound for multiple negatives");

    const neg6 = analyzer.analyzeWithRules("Poor quality and unfortunate result");
    runner.assertEqual(neg6.sentiment, 'negative', "Mild negative sentiment");

    const neg7 = analyzer.analyzeWithRules("Complete waste of time");
    runner.assertEqual(neg7.sentiment, 'negative', "Negative with intensifier");

    const neg8 = analyzer.analyzeWithRules("Failed expectations, total disaster");
    runner.assertEqual(neg8.sentiment, 'negative', "Strong negative assessment");

    // ========================================================================
    // Test Group 3: Neutral Sentiment
    // ========================================================================
    console.log('\n--- Test Group 3: Neutral Sentiment ---\n');

    const neu1 = analyzer.analyzeWithRules("The sky is blue");
    runner.assertEqual(neu1.sentiment, 'neutral', "Factual statement");
    runner.assertInRange(neu1.compound, -0.05, 0.05, "Neutral compound score");

    const neu2 = analyzer.analyzeWithRules("The meeting is at 3pm");
    runner.assertEqual(neu2.sentiment, 'neutral', "Time statement");

    const neu3 = analyzer.analyzeWithRules("The document has 50 pages");
    runner.assertEqual(neu3.sentiment, 'neutral', "Numerical fact");

    const neu4 = analyzer.analyzeWithRules("This is a test");
    runner.assertEqual(neu4.sentiment, 'neutral', "Simple statement");

    const neu5 = analyzer.analyzeWithRules("I went to the store");
    runner.assertEqual(neu5.sentiment, 'neutral', "Activity statement");

    // ========================================================================
    // Test Group 4: Negation Handling
    // ========================================================================
    console.log('\n--- Test Group 4: Negation Handling ---\n');

    const negation1 = analyzer.analyzeWithRules("This is not good");
    runner.assertEqual(negation1.sentiment, 'negative', "Negation of positive");
    runner.assertLessThan(negation1.compound, 0, "Negated positive becomes negative");

    const negation2 = analyzer.analyzeWithRules("This is not bad");
    runner.assertEqual(negation2.sentiment, 'positive', "Negation of negative (double negative)");
    runner.assertGreaterThan(negation2.compound, 0, "Negated negative becomes positive");

    const negation3 = analyzer.analyzeWithRules("This is not great");
    runner.assertEqual(negation3.sentiment, 'negative', "Negation of strong positive");

    const negation4 = analyzer.analyzeWithRules("This is not terrible");
    runner.assertEqual(negation4.sentiment, 'positive', "Negation of strong negative");

    const negation5 = analyzer.analyzeWithRules("I don't hate it");
    runner.assertEqual(negation5.sentiment, 'positive', "Contraction negation");

    const negation6 = analyzer.analyzeWithRules("Never awful, never bad");
    runner.assertInRange(negation6.compound, 0.02854, 0.02866, "Never awful, never bad (as in Python VADER)");

    const negation7 = analyzer.analyzeWithRules("No problem at all");
    runner.assertInRange(negation7.compound, 0.30884, 0.30896, "No problem at all (as in Python VADER)");

    const negation8 = analyzer.analyzeWithRules("This isn't terrible but isn't great");
    runner.assertInRange(negation8.compound, -0.56676, -0.56664, "This isn't terrible but isn't great (as in Python VADER)");

    // ========================================================================
    // Test Group 5: Intensifiers
    // ========================================================================
    console.log('\n--- Test Group 5: Intensifiers ---\n');

    const int1 = analyzer.analyzeWithRules("good");
    const int2 = analyzer.analyzeWithRules("very good");
    runner.assertGreaterThan(int2.compound, int1.compound, "'Very' should amplify 'good'");

    const int3 = analyzer.analyzeWithRules("extremely good");
    runner.assertInRange(int3.compound, 0.49264, 0.49276, "extremely good (as in Python VADER)");

    const int4 = analyzer.analyzeWithRules("incredibly amazing");
    runner.assertEqual(int4.sentiment, 'positive', "Intensifier + strong positive");
    runner.assertGreaterThan(int4.compound, 0.5, "High score for intensified positive");

    const int5 = analyzer.analyzeWithRules("really terrible");
    const int6 = analyzer.analyzeWithRules("terrible");
    runner.assertLessThanOrEqual(int5.compound, int6.compound, "Intensifier amplifies negative");

    const int7 = analyzer.analyzeWithRules("absolutely wonderful");
    runner.assertEqual(int7.sentiment, 'positive', "Strong intensifier");

    const int8 = analyzer.analyzeWithRules("totally awful");
    runner.assertEqual(int8.sentiment, 'negative', "Intensified negative");

    // ========================================================================
    // Test Group 6: Diminishers
    // ========================================================================
    console.log('\n--- Test Group 6: Diminishers ---\n');

    const dim1 = analyzer.analyzeWithRules("good");
    const dim2 = analyzer.analyzeWithRules("somewhat good");
    runner.assertLessThan(dim2.compound, dim1.compound, "'Somewhat' should reduce intensity");
    runner.assertEqual(dim2.sentiment, 'positive', "Still positive but weaker");

    const dim3 = analyzer.analyzeWithRules("slightly good");
    runner.assertLessThan(dim3.compound, dim1.compound, "'Slightly' reduces intensity");

    const dim4 = analyzer.analyzeWithRules("barely good");
    runner.assertLessThanOrEqual(dim4.compound, dim3.compound, "'Barely' is weaker than or equal to 'slightly'");

    const dim5 = analyzer.analyzeWithRules("somewhat bad");
    runner.assertEqual(dim5.sentiment, 'negative', "Diminished negative still negative");

    // ========================================================================
    // Test Group 7: Mixed Sentiment
    // ========================================================================
    console.log('\n--- Test Group 7: Mixed Sentiment ---\n');

    const mixed1 = analyzer.analyzeWithRules("The product is good but expensive");
    runner.assertInRange(mixed1.compound, -0.3, 0.3, "Mixed positive and neutral");

    const mixed2 = analyzer.analyzeWithRules("I love the design but hate the performance");
    runner.assertInRange(mixed2.compound, -0.53466, -0.53454, "I love the design but hate the performance (as in Python VADER)");

    const mixed3 = analyzer.analyzeWithRules("Great features, terrible support");
    runner.assertInRange(mixed3.compound, 0.57184, 0.57196, "Great features, terrible support (as in Python VADER)");

    const mixed4 = analyzer.analyzeWithRules("Not bad, but not great either");
    runner.assertInRange(mixed4.compound, -0.54486, -0.54474, "Not bad, but not great either (as in Python VADER)");

    const mixed5 = analyzer.analyzeWithRules("Excellent quality but disappointing delivery");
    runner.assertInRange(mixed5.compound, -0.44976, -0.44964, "Excellent quality but disappointing delivery (as in Python VADER)");

    // ========================================================================
    // Test Group 8: Punctuation Effects
    // ========================================================================
    console.log('\n--- Test Group 8: Punctuation Effects ---\n');

    const punct1 = analyzer.analyzeWithRules("This is great");
    const punct2 = analyzer.analyzeWithRules("This is great!");
    runner.assertGreaterThan(punct2.compound, punct1.compound, "Exclamation should boost positive");

    const punct3 = analyzer.analyzeWithRules("This is great!!");
    runner.assertGreaterThan(punct3.compound, punct2.compound, "Multiple exclamations boost more");

    const punct4 = analyzer.analyzeWithRules("Amazing!!!");
    runner.assertGreaterThan(punct4.compound, 0.5, "Strong positive with exclamations");

    const punct5 = analyzer.analyzeWithRules("Terrible!");
    const punct6 = analyzer.analyzeWithRules("Terrible");
    runner.assertLessThan(punct5.compound, punct6.compound, "Exclamation amplifies negative too");

    // ========================================================================
    // Test Group 9: Edge Cases
    // ========================================================================
    console.log('\n--- Test Group 9: Edge Cases ---\n');

    const edge1 = analyzer.analyzeWithRules("");
    runner.assertEqual(edge1.sentiment, 'neutral', "Empty string should be neutral");

    const edge2 = analyzer.analyzeWithRules("   ");
    runner.assertEqual(edge2.sentiment, 'neutral', "Whitespace only should be neutral");

    const edge3 = analyzer.analyzeWithRules("!!!???");
    runner.assertEqual(edge3.sentiment, 'neutral', "Punctuation only should be neutral");

    const edge4 = analyzer.analyzeWithRules("GREAT");
    runner.assertEqual(edge4.sentiment, 'positive', "All caps positive word");

    const edge5 = analyzer.analyzeWithRules("good GOOD Good");
    runner.assertEqual(edge5.sentiment, 'positive', "Mixed case repetition");

    const edge6 = analyzer.analyzeWithRules("123 456 789");
    runner.assertEqual(edge6.sentiment, 'neutral', "Numbers only");

    const edge7 = analyzer.analyzeWithRules("a");
    runner.assertEqual(edge7.sentiment, 'neutral', "Single character");

    // ========================================================================
    // Test Group 10: Complex Sentences
    // ========================================================================
    console.log('\n--- Test Group 10: Complex Sentences ---\n');

    const complex1 = analyzer.analyzeWithRules("Although the service was terrible, the food was absolutely amazing");
    runner.assertEqual(complex1.sentiment, 'positive', "Complex sentence with contrast");

    const complex2 = analyzer.analyzeWithRules("I really wanted to love it, but it was disappointing");
    runner.assertInRange(complex2.compound, -0.37536, -0.37524, "I really wanted to love it, but it was disappointing (as in Python VADER)");

    const complex3 = analyzer.analyzeWithRules("Not only is it good, it's excellent!");
    runner.assertEqual(complex3.sentiment, 'positive', "Emphatic positive structure");

    const complex4 = analyzer.analyzeWithRules("I can't say it's bad, but it's not great either");
    runner.assertInRange(complex4.compound, -0.54486, -0.54474, "I can't say it's bad, but it's not great either (as in Python VADER)");

    // ========================================================================
    // Test Group 11: Emoji (VADER reads each one as its name)
    // ========================================================================
    console.log('\n--- Test Group 11: Emoji ---\n');

    const emojiParts = analyzer.vader.analyze("Lunch 😊").parts.map((p) => p.text).join(' ');
    runner.assertEqual(emojiParts, 'Lunch smiling face with smiling eyes', "Emoji is spelled out");
    runner.assertEqual(analyzer.analyzeWithRules("Lunch 😊").sentiment, 'positive', "Smile emoji is positive");
    runner.assertEqual(analyzer.analyzeWithRules("Lunch 😞").sentiment, 'negative', "Disappointed emoji is negative");
    runner.assertEqual(analyzer.analyzeWithRules("Lunch 😭").sentiment, 'negative', "Crying emoji is negative");
    runner.assertEqual(analyzer.vader.spellOutEmoji("No emojis here"), 'No emojis here', "Plain text is unchanged");

    // ========================================================================
    // Test Group 12: Score Accuracy and Ranges
    // ========================================================================
    console.log('\n--- Test Group 12: Score Accuracy and Ranges ---\n');

    const score1 = analyzer.analyzeWithRules("good");
    runner.assertInRange(score1.compound, -1, 1, "Compound score in valid range");
    runner.assertInRange(score1.scores.positive, 0, 1, "Positive score normalized");
    runner.assertInRange(score1.scores.negative, 0, 1, "Negative score normalized");
    runner.assertInRange(score1.scores.neutral, 0, 1, "Neutral score normalized");

    const score2 = analyzer.analyzeWithRules("terrible");
    const scoreSum = score2.scores.positive + score2.scores.negative + score2.scores.neutral;
    runner.assertInRange(scoreSum, 0.99, 1.01, "Scores sum to approximately 1");

    const score3 = analyzer.analyzeWithRules("I love this amazing product!");
    runner.assertGreaterThan(score3.scores.positive, score3.scores.negative, "Positive score dominant");
    runner.assertGreaterThan(score3.scores.positive, score3.scores.neutral, "Positive over neutral");

    const score4 = analyzer.analyzeWithRules("This is terrible and awful");
    runner.assertGreaterThan(score4.scores.negative, score4.scores.positive, "Negative score dominant");

    // ========================================================================
    // Test Group 13: Word-level Scores
    // ========================================================================
    console.log('\n--- Test Group 13: Word-level Scores ---\n');

    const word1 = analyzer.analyzeWithRules("I love great products");
    runner.assertTruthy(word1.wordScores, "Word scores exist");
    runner.assertGreaterThan(word1.wordScores.length, 0, "Has word scores");

    const word2 = analyzer.analyzeWithRules("terrible awful bad");
    const negativeWords = word2.wordScores.filter(w => w.score < 0);
    runner.assertGreaterThanOrEqual(negativeWords.length, 3, "Multiple negative word scores");

    // ========================================================================
    // Test Group 14: Consistency Tests
    // ========================================================================
    console.log('\n--- Test Group 14: Consistency Tests ---\n');

    const cons1a = analyzer.analyzeWithRules("This is great");
    const cons1b = analyzer.analyzeWithRules("This is great");
    runner.assertEqual(cons1a.compound, cons1b.compound, "Same input yields same score");
    runner.assertEqual(cons1a.sentiment, cons1b.sentiment, "Same input yields same sentiment");

    const cons2a = analyzer.analyzeWithRules("good");
    const cons2b = analyzer.analyzeWithRules("Good");
    runner.assertEqual(cons2a.compound, cons2b.compound, "Case insensitive scoring");

    // ========================================================================
    // Test Group 15: Same numbers as the original Python programs
    // ========================================================================
    console.log('\n--- Test Group 15: Agreement with the original programs ---\n');

    // Made by running vaderSentiment.py and AFINN-en-165 in Python (see data/build_data.py for the sources).
    const reference = readJson('./test-sentiment-reference.json');
    const afinn = new Afinn(data('afinn.json'));
    const vaderOff = reference.filter(({ text, vader }) => {
        const mine = analyzer.vader.analyze(text);
        return Math.abs(mine.score - vader.compound) > 6e-5 || ['pos', 'neg', 'neu'].some((k) => Math.abs(mine[k] - vader[k]) > 6e-4);
    });
    runner.assertEqual(vaderOff.map((r) => r.text).join('|'), '', `VADER matches Python on ${reference.length} texts`);
    runner.assertEqual(reference.filter((r) => afinn.analyze(r.text).score !== r.afinn).map((r) => r.text).join('|'), '', `AFINN matches Python on ${reference.length} texts`);
    runner.assertGreaterThan(reference.length, 60, "Reference covers many texts");

    const flipped = analyzer.vader.analyze("The movie was not good.");
    runner.assertTruthy(flipped.parts.at(-1).reason.includes('“not” flips it to −1.41'), "VADER explains the negation");
    runner.assertEqual(afinn.analyze("The movie was not good.").parts.find((p) => p.score).text, 'not good', "AFINN matches its listed phrase");
    runner.assertEqual(afinn.analyze("constructor toString __proto__").score, 0, "Words that are also JavaScript names are harmless");
    runner.assertEqual(analyzer.vader.analyze("<img src=x onerror=alert(1)>").label, 'neutral', "HTML is only text");

    // ========================================================================
    // Test Group 16: Naive Bayes is what its counts say
    // ========================================================================
    console.log('\n--- Test Group 16: Naive Bayes ---\n');

    const counts = data('naive-bayes.json');
    const bayes = new NaiveBayes(counts);
    const testReviews = data('test-reviews.json');
    const cleanReview = (text) => text.replace(/<br\s*\/?>/g, ' ').replace(/[\s\x1c-\x1f\x85]+/g, ' ').trim(); // what Python counts as space
    const heldOut = new Set(testReviews.map((r) => r.text));
    const training = new Map(data('imdb-reviews.json').map((r) => [cleanReview(r.text), r.sentiment]));
    runner.assertEqual(testReviews.filter((r) => training.get(r.text) !== r.label).length, 0, "Test reviews keep their original labels");
    for (const text of heldOut) training.delete(text);
    runner.assertEqual(training.size, counts.reviews[0] + counts.reviews[1], "Training reviews are exactly the rest");
    const recount = new Map();
    for (const [text, label] of training) {
        for (const word of new Set([...tokenize(text.toLowerCase().replaceAll('’', "'"))].map((m) => m[0]))) {
            const c = recount.get(word) ?? [0, 0];
            c[label === 'positive' ? 0 : 1]++;
            recount.set(word, c);
        }
    }
    const wrongCounts = Object.entries(counts.words).filter(([word, [p, n]]) => recount.get(word)?.[0] !== p || recount.get(word)?.[1] !== n);
    runner.assertEqual(wrongCounts.slice(0, 5).map(([w]) => w).join(' '), '', `All ${Object.keys(counts.words).length} word counts can be reproduced from the training reviews`);
    const vote = bayes.analyze("terrible");
    const [p, n] = counts.words.terrible;
    const byHand = Math.log(counts.reviews[0] / counts.reviews[1]) + Math.log((p + 1) / (counts.reviews[0] + 2)) - Math.log((n + 1) / (counts.reviews[1] + 2));
    runner.assertInRange(vote.logOdds - byHand, -1e-9, 1e-9, "One word, worked out by hand");
    runner.assertEqual(bayes.analyze("terrible terrible").logOdds, vote.logOdds, "A repeated word votes once");
    runner.assertEqual(bayes.analyze("zzqx 你好").label, 'neutral', "Unknown words only: no answer");

    // ========================================================================
    // Test Group 17: Grading
    // ========================================================================
    console.log('\n--- Test Group 17: Grading ---\n');

    const grade = (texts, method) => measure(texts.map((t) => ({ label: t.label, answers: { m: method.analyze(t.text) } })), 'm', method === bayes);
    const accuracy = { afinn: grade(testReviews, afinn), vader: grade(testReviews, analyzer.vader), bayes: grade(testReviews, bayes) };
    for (const [name, g] of Object.entries(accuracy)) console.log(`  ${name}: ${g.correct} of ${g.n} held-out reviews`);
    runner.assertEqual(testReviews.filter((r) => r.label === 'positive').length, 200, "Held-out reviews are balanced");
    runner.assertInRange(accuracy.afinn.accuracy, 0.65, 0.77, "AFINN accuracy on reviews");
    runner.assertInRange(accuracy.vader.accuracy, 0.65, 0.76, "VADER accuracy on reviews");
    runner.assertInRange(accuracy.bayes.accuracy, 0.75, 0.84, "Naive Bayes accuracy on reviews it never saw");
    runner.assertGreaterThan(accuracy.bayes.sureWrong, 0, "Naive Bayes is sometimes sure and wrong");
    runner.assertLessThan(grade(TRICKY, analyzer.vader).accuracy, 0.6, "The tricky sentences are hard for VADER");

    const [low, high] = interval(80, 100); // published Wilson interval: 0.711 to 0.867
    runner.assertInRange(low, 0.7110, 0.7114, "Wilson interval, lower end");
    runner.assertInRange(high, 0.8665, 0.8669, "Wilson interval, upper end");
    const sample = balancedSample(testReviews, 100);
    runner.assertEqual(sample.filter((r) => r.label === 'negative').length, 50, "Samples are balanced");
    runner.assertEqual(new Set(sample.map((r) => r.text)).size, 100, "Samples have no repeats");

    const list = parseList('label,text\npositive, I like it, a lot\n"He said ""no"", then left",neg\n\nJust a line, with a comma\n"quoted, only"\nNEUTRAL, ok');
    runner.assertEqual(JSON.stringify(list.items.map((i) => [i.label ?? '', i.text])),
        JSON.stringify([['positive', 'I like it, a lot'], ['negative', 'He said "no", then left'], ['', 'Just a line, with a comma'], ['', 'quoted, only'], ['neutral', 'ok']]), "Pasted lists are read correctly");
    runner.assertEqual(parseList('a\n'.repeat(501)).dropped, 1, "Long lists report what was dropped");
    runner.assertEqual(csvCell('=1+1, "x"'), `"'=1+1, ""x"""`, "Exported cells are quoted and cannot run as formulas");

    const longText = testReviews.find((r) => r.text.split(' ').length > 150).text;
    runner.assertEqual(splitPieces(longText).pieces.join(' '), longText, "Long texts split into passages without losing words");
    runner.assertLessThanOrEqual(splitPieces('word '.repeat(5000)).pieces.length, 24, "The number of passages is limited");
    runner.assertEqual(splitPieces('not good').unit, 'word', "Short texts split into words");

    // Final summary
    const success = runner.printSummary();
    process.exit(success ? 0 : 1);
}

runTests().catch(error => {
    console.error('Error running tests:', error);
    process.exit(1);
});
