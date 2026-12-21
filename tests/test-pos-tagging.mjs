#!/usr/bin/env node
/**
 * Tests for the part-of-speech tagging demo. They import the demo's own modules and run
 * both real taggers: the compromise library and the ELECTRA network (30 MB, downloaded once).
 * Run with: npm run test:pos-tagging
 */

import nlp from 'compromise';
import * as transformers from '@huggingface/transformers';
import { analyze, splitWords, ruleEntities, ruleUniversal } from '../demos/pos-tagging/js/text.js';
import { UNIVERSAL, PENN, RELATIONS, pennToUniversal } from '../demos/pos-tagging/js/tagsets.js';
import { NeuralParser, loadParserModels, bestTree, wordShape, softmax, PARSER_TOKENIZER } from '../demos/pos-tagging/js/neural-parser.js';
import { joinLabels } from '../demos/pos-tagging/js/neural-ner.js';
import { arcLevels, depths } from '../demos/pos-tagging/js/diagrams.js';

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

    assertContains(array, value, testName) {
        this.assert(array.includes(value), testName, `array containing ${value}`, array);
    }

    assertGreaterThan(actual, expected, testName) {
        this.assert(actual > expected, testName, `> ${expected}`, actual);
    }

    printSummary() {
        console.log('\n' + '='.repeat(70));
        console.log(`Test Summary: ${this.passed}/${this.total} passed, ${this.failed} failed`);
        console.log('='.repeat(70));
        return this.failed === 0;
    }
}

const isValidPOSTag = (tag) => tag in UNIVERSAL;

/** Tag with the demo's rule-based tagger. */
function analyzePOS(text) {
    return analyze(text, nlp).flatMap((sentence) => sentence.words).map((word) => ({
        word: word.text, tags: word.rule?.tags || [], primaryTag: word.rule?.universal
    }));
}

async function runTests() {
    console.log('='.repeat(70));
    console.log('Comprehensive POS Tagging Test Suite (Demo 10)');
    console.log('='.repeat(70));
    console.log();

    const runner = new TestRunner();

    // ========================================================================
    // Test Group 1: Tagsets
    // ========================================================================
    console.log('\n--- Test Group 1: Tagsets ---\n');

    for (const tag of ['NOUN', 'VERB', 'ADJ']) runner.assert(isValidPOSTag(tag), `${tag} should be a valid tag`, true, false);
    runner.assert(!isValidPOSTag('INVALID'), 'INVALID should not be a valid tag', false, true);
    runner.assertEqual(Object.keys(UNIVERSAL).length, 17, 'There are 17 Universal tags');
    runner.assert(Object.keys(PENN).every((tag) => pennToUniversal(tag, 'x', 'dep') in UNIVERSAL), 'Every Penn tag converts to a Universal tag');
    for (const [penn, word, relation, expected] of [
        ['NN', 'dog', 'nsubj', 'NOUN'], ['NNP', 'Paris', 'dobj', 'PROPN'], ['VBZ', 'is', 'ROOT', 'AUX'], ['VBZ', 'has', 'aux', 'AUX'],
        ['VBZ', 'has', 'ROOT', 'VERB'], ['MD', 'will', 'aux', 'AUX'], ['IN', 'because', 'mark', 'SCONJ'], ['IN', 'in', 'prep', 'ADP'],
        ['TO', 'to', 'aux', 'PART'], ['TO', 'to', 'prep', 'ADP'], ['DT', 'this', 'det', 'DET'], ['DT', 'this', 'nsubj', 'PRON'],
        ['DT', 'the', 'ROOT', 'DET'], ['PRP$', 'her', 'poss', 'PRON'], ['RB', "n't", 'neg', 'PART'], ['NN', 'something', 'dobj', 'PRON'], [',', ',', 'punct', 'PUNCT']
    ]) runner.assertEqual(pennToUniversal(penn, word, relation), expected, `${penn} "${word}" (${relation}) is ${expected}`);

    // ========================================================================
    // Test Group 2: compromise labels to Universal tags, and word splitting
    // ========================================================================
    console.log('\n--- Test Group 2: Conversion and word splitting ---\n');

    for (const [text, expected] of [
        ['I saw her duck.', 'PRON VERB PRON NOUN -'],            // pronouns used to be shown as nouns
        ['She will go to Boston.', 'PRON AUX VERB ADP PROPN -'],
        ['He wants to sleep.', 'PRON VERB PART VERB -'],
        ["She doesn't sing.", 'PRON AUX PART VERB -'],
        ["John's dog barked", 'PROPN PART NOUN VERB']
    ]) runner.assertEqual(analyzePOS(text).map((r) => r.primaryTag || '-').join(' '), expected, `Rules on "${text}"`);
    runner.assertEqual(ruleUniversal({ text: 'zzz', tags: [] }), 'X', 'A term without labels is X');
    for (const [text, expected] of [
        ["I don't think she's here.", "I do n't think she 's here ."],
        ["John's well-known $2.50 pie, isn't it?!", "John 's well - known $ 2.50 pie , is n't it ? !"],
        ['Dr. Smith left the U.S. in 1,999 BC...', 'Dr. Smith left the U.S. in 1,999 BC ...'],
        ['See https://example.com/a?b=1, or mail a.b@c.org.', 'See https://example.com/a?b=1 , or mail a.b@c.org .'],
        ['You cannot win \u{1F642}', 'You can not win \u{1F642}'],
        ['<b>hi</b>', '< b > hi < / b >'],
        ['   ', '']
    ]) runner.assertEqual(splitWords(text).map((w) => w.text).join(' '), expected, `Splitting "${text}"`);
    const tricky = "  She\u2019ll meet Zo\u00EB\n\nat 5pm (maybe). \u65E5\u672C \u{1F642}! It's fine.";
    const located = analyze(tricky, nlp).flatMap((s) => s.words);
    runner.assert(located.every((w) => tricky.slice(w.start, w.end) === w.text), 'Word positions match the text');
    runner.assertEqual(located.map((w) => w.text).join(''), tricky.replace(/\s/g, ''), 'No character is lost');
    runner.assertEqual(analyze('', nlp).length, 0, 'Empty text gives no sentences');

    const jordan = 'Jordan flew to Jordan with Michael Jordan.';
    runner.assertEqual(ruleEntities(jordan, nlp).map((e) => `${jordan.slice(e.start, e.end)}:${e.type}`).join(' '), 'Jordan:PER Jordan:LOC Michael Jordan:PER',
        'The same word can be a person and a place in one sentence');

    // ========================================================================
    // Test Group 3: Noun Detection (8 tests)
    // ========================================================================
    console.log('\n--- Test Group 3: Noun Detection (8 tests) ---\n');

    let result = analyzePOS("dog");
    runner.assertContains(
        result[0].tags,
        'Noun',
        "Single noun 'dog' should be tagged as Noun"
    );

    result = analyzePOS("The cat sleeps");
    runner.assertContains(
        result[1].tags,
        'Noun',
        "Common noun 'cat' should be tagged as Noun"
    );

    result = analyzePOS("happiness");
    runner.assertContains(
        result[0].tags,
        'Noun',
        "Abstract noun 'happiness' should be tagged as Noun"
    );

    result = analyzePOS("computer");
    runner.assertContains(
        result[0].tags,
        'Noun',
        "Concrete noun 'computer' should be tagged as Noun"
    );

    result = analyzePOS("The teacher teaches students");
    runner.assertContains(
        result[1].tags,
        'Noun',
        "Noun 'teacher' should be tagged as Noun"
    );

    result = analyzePOS("The books are here");
    runner.assertContains(
        result[1].tags,
        'Noun',
        "Plural noun 'books' should be tagged as Noun"
    );

    result = analyzePOS("information");
    runner.assertContains(
        result[0].tags,
        'Noun',
        "Uncountable noun 'information' should be tagged as Noun"
    );

    result = analyzePOS("The city is beautiful");
    runner.assertContains(
        result[1].tags,
        'Noun',
        "Common noun 'city' should be tagged as Noun"
    );

    // ========================================================================
    // Test Group 4: Verb Detection (8 tests)
    // ========================================================================
    console.log('\n--- Test Group 4: Verb Detection (8 tests) ---\n');

    result = analyzePOS("run");
    runner.assertContains(
        result[0].tags,
        'Verb',
        "Base verb 'run' should be tagged as Verb"
    );

    result = analyzePOS("I am running");
    runner.assertContains(
        result[2].tags,
        'Verb',
        "Present participle 'running' should be tagged as Verb or Participle"
    );

    result = analyzePOS("She walked home");
    runner.assertContains(
        result[1].tags,
        'Verb',
        "Past tense 'walked' should be tagged as Verb"
    );

    result = analyzePOS("They think");
    runner.assertContains(
        result[1].tags,
        'Verb',
        "Present tense 'think' should be tagged as Verb"
    );

    result = analyzePOS("He has eaten");
    runner.assertContains(
        result[2].tags,
        'Verb',
        "Past participle 'eaten' should be tagged as Verb"
    );

    result = analyzePOS("We will go");
    runner.assertContains(
        result[2].tags,
        'Verb',
        "Future verb 'go' should be tagged as Verb"
    );

    result = analyzePOS("She can swim");
    runner.assertContains(
        result[2].tags,
        'Verb',
        "Modal verb phrase - 'swim' should be tagged as Verb"
    );

    result = analyzePOS("They are playing");
    runner.assertContains(
        result[2].tags,
        'Verb',
        "Progressive verb 'playing' should be tagged as Verb or Participle"
    );

    // ========================================================================
    // Test Group 5: Adjective Detection (6 tests)
    // ========================================================================
    console.log('\n--- Test Group 5: Adjective Detection (6 tests) ---\n');

    result = analyzePOS("The quick fox");
    runner.assertContains(
        result[1].tags,
        'Adjective',
        "Adjective 'quick' should be tagged as Adjective"
    );

    result = analyzePOS("beautiful flowers");
    runner.assertContains(
        result[0].tags,
        'Adjective',
        "Adjective 'beautiful' should be tagged as Adjective"
    );

    result = analyzePOS("The tall building");
    runner.assertContains(
        result[1].tags,
        'Adjective',
        "Adjective 'tall' should be tagged as Adjective"
    );

    result = analyzePOS("red apple");
    runner.assertContains(
        result[0].tags,
        'Adjective',
        "Color adjective 'red' should be tagged as Adjective"
    );

    result = analyzePOS("happy people");
    runner.assertContains(
        result[0].tags,
        'Adjective',
        "Descriptive adjective 'happy' should be tagged as Adjective"
    );

    result = analyzePOS("The largest city");
    runner.assertContains(
        result[1].tags,
        'Adjective',
        "Superlative adjective 'largest' should be tagged as Adjective"
    );

    // ========================================================================
    // Test Group 6: Adverb Detection (5 tests)
    // ========================================================================
    console.log('\n--- Test Group 6: Adverb Detection (5 tests) ---\n');

    result = analyzePOS("She runs quickly");
    runner.assertContains(
        result[2].tags,
        'Adverb',
        "Adverb 'quickly' should be tagged as Adverb"
    );

    result = analyzePOS("very good");
    runner.assertContains(
        result[0].tags,
        'Adverb',
        "Intensifier 'very' should be tagged as Adverb"
    );

    result = analyzePOS("He speaks well");
    runner.assertContains(
        result[2].tags,
        'Adverb',
        "Adverb 'well' should be tagged as Adverb"
    );

    result = analyzePOS("They often visit");
    runner.assertContains(
        result[1].tags,
        'Adverb',
        "Frequency adverb 'often' should be tagged as Adverb"
    );

    result = analyzePOS("She carefully opened the door");
    runner.assertContains(
        result[1].tags,
        'Adverb',
        "Manner adverb 'carefully' should be tagged as Adverb"
    );

    // ========================================================================
    // Test Group 7: Pronoun Detection (6 tests)
    // ========================================================================
    console.log('\n--- Test Group 7: Pronoun Detection (6 tests) ---\n');

    result = analyzePOS("He runs");
    runner.assertContains(
        result[0].tags,
        'Pronoun',
        "Personal pronoun 'He' should be tagged as Pronoun"
    );

    result = analyzePOS("She likes it");
    runner.assertContains(
        result[2].tags,
        'Pronoun',
        "Object pronoun 'it' should be tagged as Pronoun"
    );

    result = analyzePOS("They are happy");
    runner.assertContains(
        result[0].tags,
        'Pronoun',
        "Plural pronoun 'They' should be tagged as Pronoun"
    );

    result = analyzePOS("Who is that");
    const whoHasQuestionWord = result[0].tags.includes('QuestionWord') || result[0].tags.includes('Pronoun');
    runner.assert(
        whoHasQuestionWord,
        "Interrogative pronoun 'Who' should be tagged as QuestionWord or Pronoun",
        true,
        whoHasQuestionWord
    );

    result = analyzePOS("This is my book");
    const myHasPossessive = result[2].tags.includes('Pronoun') || result[2].tags.includes('Possessive') || result[2].tags.includes('Determiner');
    runner.assert(
        myHasPossessive,
        "Possessive determiner 'my' should be tagged as Possessive, Pronoun, or Determiner",
        true,
        myHasPossessive
    );

    result = analyzePOS("We love them");
    runner.assertContains(
        result[2].tags,
        'Pronoun',
        "Object pronoun 'them' should be tagged as Pronoun"
    );

    // ========================================================================
    // Test Group 8: Preposition Detection (5 tests)
    // ========================================================================
    console.log('\n--- Test Group 8: Preposition Detection (5 tests) ---\n');

    result = analyzePOS("in the house");
    runner.assertContains(
        result[0].tags,
        'Preposition',
        "Preposition 'in' should be tagged as Preposition"
    );

    result = analyzePOS("on the table");
    runner.assertContains(
        result[0].tags,
        'Preposition',
        "Preposition 'on' should be tagged as Preposition"
    );

    result = analyzePOS("at the park");
    runner.assertContains(
        result[0].tags,
        'Preposition',
        "Preposition 'at' should be tagged as Preposition"
    );

    result = analyzePOS("with my friend");
    runner.assertContains(
        result[0].tags,
        'Preposition',
        "Preposition 'with' should be tagged as Preposition"
    );

    result = analyzePOS("by the river");
    runner.assertContains(
        result[0].tags,
        'Preposition',
        "Preposition 'by' should be tagged as Preposition"
    );

    // ========================================================================
    // Test Group 9: Conjunction Detection (4 tests)
    // ========================================================================
    console.log('\n--- Test Group 9: Conjunction Detection (4 tests) ---\n');

    result = analyzePOS("cats and dogs");
    runner.assertContains(
        result[1].tags,
        'Conjunction',
        "Conjunction 'and' should be tagged as Conjunction"
    );

    result = analyzePOS("I like it but she doesn't");
    runner.assertContains(
        result[3].tags,
        'Conjunction',
        "Conjunction 'but' should be tagged as Conjunction"
    );

    result = analyzePOS("tea or coffee");
    runner.assertContains(
        result[1].tags,
        'Conjunction',
        "Conjunction 'or' should be tagged as Conjunction"
    );

    result = analyzePOS("I stayed home because it rained");
    runner.assertContains(
        result[3].tags,
        'Conjunction',
        "Subordinating conjunction 'because' should be tagged as Conjunction"
    );

    // ========================================================================
    // Test Group 10: Determiner Detection (5 tests)
    // ========================================================================
    console.log('\n--- Test Group 10: Determiner Detection (5 tests) ---\n');

    result = analyzePOS("the dog");
    runner.assertContains(
        result[0].tags,
        'Determiner',
        "Definite article 'the' should be tagged as Determiner"
    );

    result = analyzePOS("a cat");
    runner.assertContains(
        result[0].tags,
        'Determiner',
        "Indefinite article 'a' should be tagged as Determiner"
    );

    result = analyzePOS("an apple");
    runner.assertContains(
        result[0].tags,
        'Determiner',
        "Indefinite article 'an' should be tagged as Determiner"
    );

    result = analyzePOS("this book");
    runner.assertContains(
        result[0].tags,
        'Determiner',
        "Demonstrative determiner 'this' should be tagged as Determiner"
    );

    result = analyzePOS("that house");
    runner.assertContains(
        result[0].tags,
        'Determiner',
        "Demonstrative determiner 'that' should be tagged as Determiner"
    );

    // ========================================================================
    // Test Group 11: Complex Sentence Structures (5 tests)
    // ========================================================================
    console.log('\n--- Test Group 11: Complex Sentence Structures (5 tests) ---\n');

    result = analyzePOS("The quick brown fox jumps over the lazy dog");
    runner.assertGreaterThan(
        result.length,
        8,
        "Complex sentence should have 8+ words tagged"
    );

    result = analyzePOS("I think that she knows what he wants");
    runner.assertGreaterThan(
        result.length,
        6,
        "Nested clause sentence should have 7+ words tagged"
    );

    result = analyzePOS("Although it was raining, we went outside");
    runner.assertGreaterThan(
        result.length,
        6,
        "Compound sentence should have 7+ words tagged"
    );

    result = analyzePOS("The student who studies hard will succeed");
    runner.assertGreaterThan(
        result.length,
        6,
        "Relative clause sentence should have 7+ words tagged"
    );

    result = analyzePOS("She is not only smart but also kind");
    runner.assertGreaterThan(
        result.length,
        6,
        "Correlative conjunction sentence should have 7+ words tagged"
    );

    // ========================================================================
    // Test Group 12: Ambiguous Words (5 tests)
    // ========================================================================
    console.log('\n--- Test Group 12: Ambiguous Words (5 tests) ---\n');

    result = analyzePOS("I run every day");
    runner.assertContains(
        result[1].tags,
        'Verb',
        "Ambiguous word 'run' as verb should be tagged correctly"
    );

    result = analyzePOS("The morning run was great");
    runner.assertContains(
        result[2].tags,
        'Noun',
        "Ambiguous word 'run' as noun should be tagged correctly"
    );

    result = analyzePOS("The book is on the table");
    runner.assertContains(
        result[1].tags,
        'Noun',
        "Word 'book' as noun should be tagged correctly"
    );

    result = analyzePOS("I will book a flight");
    runner.assertContains(
        result[2].tags,
        'Verb',
        "Word 'book' as verb should be tagged correctly"
    );

    result = analyzePOS("The light is bright");
    runner.assertContains(
        result[1].tags,
        'Noun',
        "Word 'light' as noun should be tagged correctly"
    );

    // ========================================================================
    // Test Group 13: Edge Cases (8 tests)
    // ========================================================================
    console.log('\n--- Test Group 13: Edge Cases (8 tests) ---\n');

    result = analyzePOS("Hello");
    runner.assertEqual(
        result.length,
        1,
        "Single word should produce 1 tagged result"
    );

    result = analyzePOS("Hello world");
    runner.assertEqual(
        result.length,
        2,
        "Two words should produce 2 tagged results"
    );

    result = analyzePOS("I am happy and you are sad but we are friends");
    runner.assertGreaterThan(
        result.length,
        9,
        "Long sentence should produce 10+ tagged results"
    );

    result = analyzePOS("The");
    runner.assertEqual(
        result.length,
        1,
        "Single determiner should produce 1 tagged result"
    );

    result = analyzePOS("!");
    runner.assertEqual(
        result.length,
        1,
        "Single punctuation should be handled"
    );

    result = analyzePOS("Hello, world!");
    runner.assertGreaterThan(
        result.length,
        1,
        "Text with punctuation should produce multiple tagged results"
    );

    result = analyzePOS("Dr. Smith lives on Main St. in New York.");
    runner.assertGreaterThan(
        result.length,
        5,
        "Text with abbreviations should produce multiple tagged results"
    );

    result = analyzePOS("She said, \"Hello!\"");
    runner.assertGreaterThan(
        result.length,
        2,
        "Text with quotations should be handled properly"
    );

    // ========================================================================
    // Test Group 14: Tag Consistency (5 tests)
    // ========================================================================
    console.log('\n--- Test Group 14: Tag Consistency (5 tests) ---\n');

    result = analyzePOS("The dog barks");
    const allHaveTags = result.every(r => r.tags.length > 0);
    runner.assert(
        allHaveTags,
        "All words in simple sentence should have at least one tag",
        true,
        allHaveTags
    );

    result = analyzePOS("I love programming");
    const allHaveWords = result.every(r => r.word && r.word.length > 0);
    runner.assert(
        allHaveWords,
        "All results should have non-empty word property",
        true,
        allHaveWords
    );

    result = analyzePOS("The cat sits on the mat");
    const allHavePrimary = result.every(r => r.primaryTag && r.primaryTag.length > 0);
    runner.assert(
        allHavePrimary,
        "All results should have a primary tag",
        true,
        allHavePrimary
    );

    result = analyzePOS("She is reading a book");
    runner.assertEqual(
        result.length,
        5,
        "Simple sentence with 5 words should produce 5 results"
    );

    result = analyzePOS("He quickly ran to the store");
    runner.assertEqual(
        result.length,
        6,
        "Simple sentence with 6 words should produce 6 results"
    );

    // ========================================================================
    // Test Group 15: Modal and Auxiliary Verbs (6 tests)
    // ========================================================================
    console.log('\n--- Test Group 15: Modal and Auxiliary Verbs (6 tests) ---\n');

    result = analyzePOS("I can swim");
    const canHasModal = result[1].tags.includes('Modal') || result[1].tags.includes('Verb');
    runner.assert(
        canHasModal,
        "Modal 'can' should be tagged as Modal or Verb",
        true,
        canHasModal
    );

    result = analyzePOS("She should go");
    const shouldHasModal = result[1].tags.includes('Modal') || result[1].tags.includes('Verb');
    runner.assert(
        shouldHasModal,
        "Modal 'should' should be tagged as Modal or Verb",
        true,
        shouldHasModal
    );

    result = analyzePOS("They must leave");
    const mustHasModal = result[1].tags.includes('Modal') || result[1].tags.includes('Verb');
    runner.assert(
        mustHasModal,
        "Modal 'must' should be tagged as Modal or Verb",
        true,
        mustHasModal
    );

    result = analyzePOS("I am running");
    const amHasAux = result[1].tags.includes('Auxiliary') || result[1].tags.includes('Verb');
    runner.assert(
        amHasAux,
        "Auxiliary 'am' should be tagged as Auxiliary or Verb",
        true,
        amHasAux
    );

    result = analyzePOS("They have finished");
    const haveHasAux = result[1].tags.includes('Auxiliary') || result[1].tags.includes('Verb');
    runner.assert(
        haveHasAux,
        "Auxiliary 'have' should be tagged as Auxiliary or Verb",
        true,
        haveHasAux
    );

    result = analyzePOS("She will arrive soon");
    const willHasModal = result[1].tags.includes('Modal') || result[1].tags.includes('Verb');
    runner.assert(
        willHasModal,
        "Modal 'will' should be tagged as Modal or Verb",
        true,
        willHasModal
    );

    // ========================================================================
    // Test Group 16: Negative Words (4 tests)
    // ========================================================================
    console.log('\n--- Test Group 16: Negative Words (4 tests) ---\n');

    result = analyzePOS("I do not like it");
    const notHasNegative = result[2].tags.includes('Negative') || result[2].tags.includes('Adverb');
    runner.assert(
        notHasNegative,
        "Negative 'not' should be tagged as Negative or Adverb",
        true,
        notHasNegative
    );

    result = analyzePOS("She never eats meat");
    const neverHasNegative = result[1].tags.includes('Negative') || result[1].tags.includes('Adverb');
    runner.assert(
        neverHasNegative,
        "Negative 'never' should be tagged as Negative or Adverb",
        true,
        neverHasNegative
    );

    result = analyzePOS("No problem");
    runner.assertGreaterThan(
        result.length,
        0,
        "Negative phrase 'No problem' should be tagged"
    );

    result = analyzePOS("I have nothing");
    runner.assertGreaterThan(
        result.length,
        2,
        "Sentence with 'nothing' should be tagged properly"
    );

    // ========================================================================
    // Test Group 17: Comparative and Superlative Forms (5 tests)
    // ========================================================================
    console.log('\n--- Test Group 17: Comparative and Superlative Forms (5 tests) ---\n');

    result = analyzePOS("The bigger house");
    runner.assertContains(
        result[1].tags,
        'Adjective',
        "Comparative 'bigger' should be tagged as Adjective"
    );

    result = analyzePOS("She runs faster");
    const fasterHasAdverb = result[2].tags.includes('Adverb') || result[2].tags.includes('Adjective');
    runner.assert(
        fasterHasAdverb,
        "Comparative 'faster' should be tagged as Adverb or Adjective",
        true,
        fasterHasAdverb
    );

    result = analyzePOS("The best option");
    runner.assertContains(
        result[1].tags,
        'Adjective',
        "Superlative 'best' should be tagged as Adjective"
    );

    result = analyzePOS("The most beautiful");
    runner.assertContains(
        result[1].tags,
        'Adverb',
        "Intensifier 'most' should be tagged as Adverb"
    );

    result = analyzePOS("This is more expensive");
    runner.assertContains(
        result[2].tags,
        'Adverb',
        "Comparative marker 'more' should be tagged as Adverb"
    );

    // ========================================================================
    // Test Group 18: Proper Nouns and Named Entities (5 tests)
    // ========================================================================
    console.log('\n--- Test Group 18: Proper Nouns and Named Entities (5 tests) ---\n');

    result = analyzePOS("John loves Mary");
    const johnHasNoun = result[0].tags.includes('Noun') || result[0].tags.includes('Person');
    runner.assert(
        johnHasNoun,
        "Proper noun 'John' should be tagged as Noun or Person",
        true,
        johnHasNoun
    );

    result = analyzePOS("I live in Paris");
    const parisHasNoun = result[3].tags.includes('Noun') || result[3].tags.includes('Place');
    runner.assert(
        parisHasNoun,
        "Proper noun 'Paris' should be tagged as Noun or Place",
        true,
        parisHasNoun
    );

    result = analyzePOS("Microsoft is a company");
    const microsoftHasNoun = result[0].tags.includes('Noun') || result[0].tags.includes('Organization');
    runner.assert(
        microsoftHasNoun,
        "Proper noun 'Microsoft' should be tagged as Noun or Organization",
        true,
        microsoftHasNoun
    );

    result = analyzePOS("She visited New York");
    runner.assertGreaterThan(
        result.length,
        3,
        "Multi-word proper noun 'New York' should be handled"
    );

    result = analyzePOS("Dr. Smith arrived");
    runner.assertGreaterThan(
        result.length,
        2,
        "Title with proper noun 'Dr. Smith' should be handled"
    );

    // ========================================================================
    // Test Group 19: Phrasal Verbs and Multi-word Expressions (4 tests)
    // ========================================================================
    console.log('\n--- Test Group 19: Phrasal Verbs and Multi-word Expressions (4 tests) ---\n');

    result = analyzePOS("I gave up smoking");
    runner.assertGreaterThan(
        result.length,
        3,
        "Phrasal verb 'gave up' should be tagged properly"
    );

    result = analyzePOS("She looked after the children");
    runner.assertGreaterThan(
        result.length,
        4,
        "Phrasal verb 'looked after' should be tagged properly"
    );

    result = analyzePOS("He turned on the light");
    runner.assertGreaterThan(
        result.length,
        4,
        "Phrasal verb 'turned on' should be tagged properly"
    );

    result = analyzePOS("They came back yesterday");
    runner.assertGreaterThan(
        result.length,
        3,
        "Phrasal verb 'came back' should be tagged properly"
    );

    // ========================================================================
    // Test Group 20: Numbers and Quantifiers (5 tests)
    // ========================================================================
    console.log('\n--- Test Group 20: Numbers and Quantifiers (5 tests) ---\n');

    result = analyzePOS("I have five apples");
    runner.assertGreaterThan(
        result.length,
        3,
        "Sentence with number 'five' should be tagged properly"
    );

    result = analyzePOS("She has many friends");
    runner.assertGreaterThan(
        result.length,
        3,
        "Sentence with quantifier 'many' should be tagged properly"
    );

    result = analyzePOS("A few people came");
    runner.assertGreaterThan(
        result.length,
        3,
        "Multi-word quantifier 'a few' should be tagged properly"
    );

    result = analyzePOS("All students passed");
    runner.assertGreaterThan(
        result.length,
        2,
        "Quantifier 'all' should be tagged properly"
    );

    result = analyzePOS("Some people like it");
    runner.assertGreaterThan(
        result.length,
        3,
        "Quantifier 'some' should be tagged properly"
    );

    // ========================================================================
    // Test Group 21: Advanced Edge Cases (6 tests)
    // ========================================================================
    console.log('\n--- Test Group 21: Advanced Edge Cases (6 tests) ---\n');

    result = analyzePOS("COVID-19 is a virus");
    runner.assertGreaterThan(
        result.length,
        3,
        "Text with hyphenated technical term should be handled"
    );

    result = analyzePOS("The cost is $100");
    runner.assertGreaterThan(
        result.length,
        3,
        "Text with currency symbol should be handled"
    );

    result = analyzePOS("Email me at test@example.com");
    runner.assertGreaterThan(
        result.length,
        3,
        "Text with email address should be handled"
    );

    result = analyzePOS("Visit https://example.com for details");
    runner.assertGreaterThan(
        result.length,
        3,
        "Text with URL should be handled"
    );

    result = analyzePOS("She scored 95%");
    runner.assertGreaterThan(
        result.length,
        2,
        "Text with percentage should be handled"
    );

    result = analyzePOS("The meeting is at 3:30 PM");
    runner.assertGreaterThan(
        result.length,
        4,
        "Text with time format should be handled"
    );

    // ========================================================================
    // Test Group 22: Contractions and Informal Text (5 tests)
    // ========================================================================
    console.log('\n--- Test Group 22: Contractions and Informal Text (5 tests) ---\n');

    result = analyzePOS("I don't know");
    runner.assertGreaterThan(
        result.length,
        2,
        "Contraction 'don't' should be handled"
    );

    result = analyzePOS("She's happy");
    runner.assertGreaterThan(
        result.length,
        1,
        "Contraction 'She's' should be handled"
    );

    result = analyzePOS("They've arrived");
    runner.assertGreaterThan(
        result.length,
        1,
        "Contraction 'They've' should be handled"
    );

    result = analyzePOS("It's raining");
    runner.assertGreaterThan(
        result.length,
        1,
        "Contraction 'It's' should be handled"
    );

    result = analyzePOS("We'll see");
    runner.assertGreaterThan(
        result.length,
        1,
        "Contraction 'We'll' should be handled"
    );

    // Final summary
    // ========================================================================
    // Neural tagger and parser
    // ========================================================================
    console.log('\n--- Neural tagger and parser ---\n');

    runner.assertEqual(['Paris', "O'Brien", 'USA', 'I', 'dog', "n't", '1961', '1,000', '.', 'iPhone', '3rd'].map(wordShape).join(' '), '0 0 1 1 2 2 3 4 4 4 2', 'Capitalization codes match the ones the network was trained with');
    runner.assert(Math.abs(softmax([1, 2, 1000]).reduce((a, b) => a + b) - 1) < 1e-9, 'softmax sums to 1');

    // Compare the tree algorithm with trying every possible tree.
    const isTree = (heads) => heads.slice(1).every((_, i) => { let n = i + 1, steps = 0; while (n > 0 && steps++ < 9) n = heads[n]; return n === 0; });
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let optimal = 0;
    for (let trial = 0; trial < 200; trial++) {
        const n = 5;
        const scores = Array.from({ length: n }, () => Array.from({ length: n }, () => random() * 10));
        const total = (heads) => heads.slice(1).reduce((sum, h, i) => sum + scores[i + 1][h], 0);
        let best = -Infinity;
        for (let code = 0; code < n ** (n - 1); code++) {
            const heads = [-1];
            for (let d = 1, c = code; d < n; d++, c = Math.floor(c / n)) heads.push(c % n);
            if (heads.some((h, d) => h === d) || heads.filter((h) => h === 0).length !== 1 || !isTree(heads)) continue;
            best = Math.max(best, total(heads));
        }
        const found = bestTree(scores);
        if (isTree(found) && found.filter((h) => h === 0).length === 1 && Math.abs(total(found) - best) < 1e-6) optimal++;
    }
    runner.assertEqual(optimal, 200, 'bestTree finds the best single-root tree in 200 random cases');

    runner.assertEqual(arcLevels([1, 2, -1, 2]).join(' '), '1 1 0 1', 'Arcs that do not overlap share a level');
    runner.assertEqual(arcLevels([2, 2, -1]).join(' '), '2 1 0', 'A wider arc passes over a narrower one');
    runner.assertEqual(depths([1, 2, -1, 2]).join(' '), '2 1 0 1', 'Tree depth');
    runner.assertEqual(joinLabels(['B-PER', 'I-PER', 'O', 'B-LOC', 'I-ORG'].map((label) => ({ label, p: 1 }))).map((s) => `${s.first}-${s.last}${s.type}`).join(' '),
        '0-1PER 3-3LOC 4-4ORG', 'Name labels join into spans');

    const tokenizer = await transformers.AutoTokenizer.from_pretrained(PARSER_TOKENIZER);
    const parser = new NeuralParser(transformers, tokenizer, await loadParserModels(transformers, { device: 'cpu' }));
    const parse = async (text) => {
        const words = splitWords(text);
        return (await parser.parse(words.map((w) => w.text))).map((r, i) => ({ ...r, text: words[i].text, tag: r.tags[0].tag, universal: pennToUniversal(r.tags[0].tag, words[i].text, r.relation) }));
    };
    for (const [text, expected] of [
        ['I read a book.', 'PRP VBD DT NN .'],
        ['Please book a table.', 'UH VB DT NN .'],
        ['I will fast today.', 'PRP MD VB NN .'],
        ['She runs fast.', 'PRP VBZ RB .'],
        ['Time flies like an arrow.', 'NN VBZ IN DT NN .'],
        ['I saw her duck.', 'PRP VBD PRP$ NN .'],
        ['I saw him duck.', 'PRP VBD PRP VB .'],
        ['Rose rose early.', 'NNP VBD RB .'], // only the capital letter marks the name
        ['rose rose early.', 'NN VBD RB .'],
        ['Elderly people man the boat.', 'JJ NNS VBP DT NN .'],
        ['The old man the boat.', 'DT JJ NN DT NN .'] // wrong, and the page says so: "man" is the verb
    ]) runner.assertEqual((await parse(text)).map((w) => w.tag).join(' '), expected, `Network on "${text}"`);

    const key = await parse('The key to the cabinets is on the table.');
    runner.assertEqual(key.map((w) => `${w.relation}:${w.head < 0 ? 'root' : key[w.head].text}`).join(' '),
        'det:key nsubj:is prep:key det:cabinets pobj:to ROOT:root prep:is det:table pobj:on punct:is', 'Parse finds "key", not "cabinets", as the subject');
    runner.assert(key.every((w) => w.relation in RELATIONS && w.tag in PENN && Math.abs(w.tags.reduce((s, t) => s + t.p, 0) - 1) < 1e-5), 'Labels are known and probabilities sum to 1');
    const long = await parse('supercalifragilisticexpialidocious nonsense '.repeat(150));
    runner.assert(long.length === 300 && long.every((w, i) => w.head >= -1 && w.head < 300 && w.head !== i), 'A sentence longer than the network can read is parsed in parts');
    runner.assertEqual((await parse('\u{1F642} \u65E5\u672C \u200B?')).length, splitWords('\u{1F642} \u65E5\u672C \u200B?').length, 'Unknown characters still get a tag each');

    const success = runner.printSummary();
    await parser.network.dispose();
    await parser.labeler.dispose();
    process.exitCode = success ? 0 : 1; // process.exit() here would crash ONNX Runtime's threads
}

runTests().catch(error => {
    console.error('Error running tests:', error);
    process.exit(1);
});
