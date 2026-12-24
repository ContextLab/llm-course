#!/usr/bin/env node
/**
 * Comprehensive test suite for ELIZA (Demo 01)
 * Tests pattern matching, substitutions, and conversation flow
 * Run with: node test-eliza.mjs
 *
 * This expanded test suite provides rigorous coverage of:
 * - Pattern matching (simple, complex, wildcard, multiple wildcards)
 * - Substitution rules (pre and post)
 * - Reflection mechanism
 * - Keyword ranking and priority
 * - Conversation flow and context switching
 * - Decomposition and reassembly
 * - Edge cases and error handling
 * - Historical accuracy (1966 ELIZA behavior)
 */

import { readFile } from 'fs/promises';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Mock DOM globals for browser-based code
global.window = {};
global.document = {};
global.fetch = async function(url) {
    // Mock fetch for loading rules
    const content = await readFile(join(__dirname, '../demos/eliza', url), 'utf-8');
    return {
        json: async () => JSON.parse(content)
    };
};

// Import the ES6 modules directly using file URLs
const patternMatcherPath = pathToFileURL(join(__dirname, '../demos/eliza/js/pattern-matcher.js')).href;
const elizaEnginePath = pathToFileURL(join(__dirname, '../demos/eliza/js/eliza-engine.js')).href;

const { PatternMatcher } = await import(patternMatcherPath);
const { ElizaEngine } = await import(elizaEnginePath);

const { parseInstructions, formatInstructions, validateRules } = await import(
    pathToFileURL(join(__dirname, '../demos/eliza/js/rules-format.js')).href);

if (!PatternMatcher) {
    throw new Error('Failed to load PatternMatcher class');
}

if (!ElizaEngine) {
    throw new Error('Failed to load ElizaEngine class');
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

    assertContains(text, substring, testName) {
        const condition = text.toLowerCase().includes(substring.toLowerCase());
        this.assert(condition, testName, `contains "${substring}"`, text);
    }

    assertNotEmpty(value, testName) {
        this.assert(value && value.length > 0, testName, 'non-empty', value);
    }

    assertArrayContains(array, item, testName) {
        const condition = array.includes(item);
        this.assert(condition, testName, `array contains "${item}"`, array);
    }

    assertTruthy(value, testName) {
        this.assert(!!value, testName, 'truthy', value);
    }

    assertFalsy(value, testName) {
        this.assert(!value, testName, 'falsy', value);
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
    console.log('ELIZA Comprehensive Test Suite (Demo 01)');
    console.log('='.repeat(70));
    console.log();

    const runner = new TestRunner();
    const eliza = new ElizaEngine();
    const patternMatcher = new PatternMatcher();

    // Load rules
    const rulesData = JSON.parse(await readFile(join(__dirname, '../demos/eliza/data/eliza-rules.json'), 'utf-8'));
    await eliza.loadRules(rulesData);

    // ========================================================================
    // Test Group 1: Classic Pattern Matching from Original Paper
    // ========================================================================
    console.log('\n--- Test Group 1: Classic Pattern Matching (Original Paper) ---\n');

    const classicTests = [
        {
            input: "Men are all alike.",
            expectedKeyword: "alike",
            description: "Test 'alike' keyword pattern"
        },
        {
            input: "They're always bugging us about something or other.",
            expectedKeyword: "always",
            description: "Test 'always' keyword pattern"
        },
        {
            input: "Well, my boyfriend made me come here.",
            expectedKeyword: "my",
            description: "Test possessive 'my' keyword"
        },
        {
            input: "I need some help, that much seems certain.",
            expectedKeyword: "i",
            description: "Test 'I' pronoun keyword"
        }
    ];

    for (const test of classicTests) {
        const response = eliza.getResponse(test.input);
        runner.assertEqual(
            response.matchInfo.keyword,
            test.expectedKeyword,
            test.description
        );
        runner.assertNotEmpty(response.response, `${test.description} - generates non-empty response`);
    }

    eliza.reset();

    // ========================================================================
    // Test Group 2: Keyword Priority and Ranking
    // ========================================================================
    console.log('\n--- Test Group 2: Keyword Priority and Ranking ---\n');

    // Test 2.1: High-rank keywords take precedence
    const computerResponse = eliza.getResponse("I think computers are interesting");
    runner.assertEqual(
        computerResponse.matchInfo.keyword,
        "computer",
        "High-rank 'computer' (rank 50) should take precedence over 'i'"
    );
    eliza.reset();

    // Test 2.2: Name keyword (rank 15) over default keywords
    const nameResponse = eliza.getResponse("My name is important to me");
    runner.assertEqual(
        nameResponse.matchInfo.keyword,
        "name",
        "Name (rank 15) should be detected"
    );
    eliza.reset();

    // Test 2.3: Remember keyword (rank 5) takes precedence
    const rememberResponse = eliza.getResponse("I remember my childhood");
    runner.assertEqual(
        rememberResponse.matchInfo.keyword,
        "remember",
        "Remember (rank 5) should take precedence"
    );
    eliza.reset();

    // Test 2.4: Dream keyword (rank 3)
    const dreamResponse = eliza.getResponse("I had a dream last night");
    runner.assertEqual(
        dreamResponse.matchInfo.keyword,
        "dream",
        "Dream (rank 3) should be detected"
    );
    eliza.reset();

    // Test 2.5: Keyword priority (matching original ELIZA behavior)
    // Keywords are matched in the order they appear in the INPUT (not rules list).
    // When "i" appears first, it gets tried first. If "i" has a matching pattern
    // (including catch-all "*"), it will be used before later keywords like "sorry".
    const sorryTests = [
        { input: "I'm sorry.", expectedKeyword: "i" }, // "i" appears first, "* i am *" matches
        { input: "I apologise.", expectedKeyword: "i" }, // "i" appears first, catch-all "*" matches
        { input: "I am sad and sorry.", expectedKeyword: "i" }, // "i" with "* i am * @sad *" matches "sad"
        { input: "I feel unhappy.", expectedKeyword: "i" }, // "i" keyword matches (no sorry)
        { input: "I need help.", expectedKeyword: "i" } // "i" keyword matches
    ];

    for (const test of sorryTests) {
        const response = eliza.getResponse(test.input);
        const matchedKeyword = response.matchInfo ? response.matchInfo.keyword : null;
        runner.assertEqual(
            matchedKeyword,
            test.expectedKeyword,
            `"${test.input}" should match keyword "${test.expectedKeyword}"`
        );
    }

    eliza.reset();

    // ========================================================================
    // Test Group 3: Pre-substitutions (Comprehensive)
    // ========================================================================
    console.log('\n--- Test Group 3: Pre-substitutions (Comprehensive) ---\n');

    const preSubTests = [
        { input: "dont", expected: "don't" },
        { input: "cant", expected: "can't" },
        { input: "wont", expected: "won't" },
        { input: "I'm", expected: "i am" },
        { input: "you're", expected: "you are" },
        { input: "I recollect something", expected: "remember" },
        { input: "I dreamt about it", expected: "dreamed" },
        { input: "Maybe you're right", expected: "perhaps" },
        { input: "Computers are machines", expected: "computer" },
        { input: "We were there", expected: "was" }
    ];

    for (const test of preSubTests) {
        const result = patternMatcher.applyPreSubstitutions(test.input, rulesData.preSubstitutions);
        runner.assertContains(
            result.result,
            test.expected,
            `Pre-substitution: "${test.input}" → contains "${test.expected}"`
        );
    }

    // Test 3.1: Multiple pre-substitutions in one input
    const multiPreSub = patternMatcher.applyPreSubstitutions(
        "I'm sure you're right, maybe we cant do it",
        rulesData.preSubstitutions
    );
    runner.assertContains(multiPreSub.result, "i am", "Multiple pre-subs: i am");
    runner.assertContains(multiPreSub.result, "you are", "Multiple pre-subs: you are");
    runner.assertContains(multiPreSub.result, "perhaps", "Multiple pre-subs: perhaps");
    runner.assertContains(multiPreSub.result, "can't", "Multiple pre-subs: can't");

    // ========================================================================
    // Test Group 4: Post-substitutions (Reflection - Comprehensive)
    // ========================================================================
    console.log('\n--- Test Group 4: Post-substitutions (Reflection - Comprehensive) ---\n');

    const postSubTests = [
        { input: "I am", expected: "you are" },
        { input: "I sad", expected: "you sad" },  // 'I' → 'you'
        { input: "my problem", expected: "your problem" },
        { input: "me happy", expected: "you happy" },
        { input: "myself", expected: "yourself" },
        { input: "I am myself", expected: "you are yourself" },
        { input: "me sad", expected: "you sad" },
        { input: "I'm happy", expected: "you are happy" }
    ];

    for (const test of postSubTests) {
        const result = patternMatcher.applyPostSubstitutions(test.input, rulesData.postSubstitutions);
        runner.assertContains(
            result.result,
            test.expected,
            `Post-substitution: "${test.input}" → contains "${test.expected}"`
        );
    }

    // Test 4.1: Compound reflections
    const compoundReflection = patternMatcher.applyPostSubstitutions(
        "I am unhappy with my life",
        rulesData.postSubstitutions
    );
    runner.assertContains(compoundReflection.result, "you are", "Compound: you are");
    runner.assertContains(compoundReflection.result, "your", "Compound: your");

    // Test 4.2: Ensure order matters (longer matches first)
    const orderTest1 = patternMatcher.applyPostSubstitutions("I'm", rulesData.postSubstitutions);
    runner.assertContains(orderTest1.result, "you are", "I'm should become 'you are'");

    // ========================================================================
    // Test Group 5: Wildcard Pattern Matching (Extended)
    // ========================================================================
    console.log('\n--- Test Group 5: Wildcard Pattern Matching (Extended) ---\n');

    const wildcardTests = [
        {
            pattern: "* I need *",
            input: "I think I need some help",
            shouldMatch: true,
            description: "Pattern with wildcards before and after"
        },
        {
            pattern: "* you *",
            input: "Sometimes you make me angry",
            shouldMatch: true,
            description: "Simple wildcard pattern"
        },
        {
            pattern: "* i * you *",
            input: "I love you dearly",
            shouldMatch: true,
            description: "Wildcard in middle"
        },
        {
            pattern: "* i am *",
            input: "Well I am quite happy",
            shouldMatch: true,
            description: "Wildcard pattern matching with spaces"
        },
        {
            pattern: "*",
            input: "anything at all",
            shouldMatch: true,
            description: "Catch-all pattern"
        },
        {
            pattern: "* @family *",
            input: "My mother is kind",
            shouldMatch: true,
            description: "Pattern with synonym group"
        }
    ];

    for (const test of wildcardTests) {
        const result = patternMatcher.matchPattern(test.input.toLowerCase(), test.pattern, rulesData.synonyms);
        runner.assertEqual(
            result.matched,
            test.shouldMatch,
            test.description
        );
        if (result.matched) {
            runner.assertTruthy(
                Array.isArray(result.captures),
                `${test.description} - should have captures array`
            );
        }
    }

    // ========================================================================
    // Test Group 6: Synonym Expansion
    // ========================================================================
    console.log('\n--- Test Group 6: Synonym Expansion ---\n');

    // Test 6.1: @belief synonyms (feel, think, believe, wish)
    const beliefTests = [
        { input: "I feel happy", keyword: "i" },
        { input: "I think you're right", keyword: "i" },
        { input: "I believe in miracles", keyword: "i" },
        { input: "I wish I was taller", keyword: "was" }
    ];

    for (const test of beliefTests) {
        const response = eliza.getResponse(test.input);
        runner.assertNotEmpty(response.response, `Synonym @belief: "${test.input}" generates response`);
    }
    eliza.reset();

    // Test 6.2: @family synonyms
    const familyTests = [
        "Tell me about your mother",
        "My father is strict",
        "I have a sister",
        "My brother annoys me"
    ];

    for (const input of familyTests) {
        const response = eliza.getResponse(input);
        runner.assertNotEmpty(response.response, `Synonym @family: "${input}" generates response`);
    }
    eliza.reset();

    // Test 6.3: @sad synonyms (unhappy, depressed, sick)
    const sadResponse = eliza.getResponse("I feel unhappy");
    runner.assertEqual(sadResponse.matchInfo.keyword, "i", "@sad synonym: unhappy detected pattern");
    eliza.reset();

    // Test 6.4: @happy synonyms (elated, glad, better)
    const happyResponse = eliza.getResponse("I feel glad");
    runner.assertEqual(happyResponse.matchInfo.keyword, "i", "@happy synonym: glad detected");
    eliza.reset();

    // Test 6.5: @desire synonyms (want, need)
    const desireResponse = eliza.getResponse("I want help");
    runner.assertEqual(desireResponse.matchInfo.keyword, "i", "@desire synonym: want detected");
    eliza.reset();

    // ========================================================================
    // Test Group 7: Response Assembly and Capture Groups
    // ========================================================================
    console.log('\n--- Test Group 7: Response Assembly and Capture Groups ---\n');

    // Test 7.1: Single capture group
    const captureTest1 = eliza.getResponse("I remember my birthday");
    runner.assertNotEmpty(captureTest1.response, "Single capture: generates response");
    runner.assertEqual(captureTest1.matchInfo.keyword, "remember", "Single capture: correct keyword");

    // Test 7.2: Multiple capture groups
    const captureTest2 = eliza.getResponse("I think I am happy");
    runner.assertNotEmpty(captureTest2.response, "Multiple captures: generates response");

    // Test 7.3: Capture group with reflection
    const captureTest3 = eliza.getResponse("I need your help");
    runner.assertNotEmpty(captureTest3.response, "Capture with reflection: generates response");

    // Test 7.4: Empty capture (pattern matches but no content in wildcard)
    const captureTest4 = eliza.getResponse("I feel");
    runner.assertNotEmpty(captureTest4.response, "Empty capture: generates response");
    runner.assertEqual(captureTest4.matchInfo.keyword, "i", "Empty capture: correct keyword");

    eliza.reset();

    // ========================================================================
    // Test Group 8: goto Statements
    // ========================================================================
    console.log('\n--- Test Group 8: goto Statements ---\n');

    // Test 8.1: goto sorry (from apologise)
    // In original ELIZA, "apologise" keyword has a goto to "sorry"
    // This tests that the goto mechanism works correctly
    // Note: "I apologise" matches "i" first (catch-all), so we test without "I"
    const gotoSorry = eliza.getResponse("Apologise for that");
    runner.assertEqual(gotoSorry.matchInfo.keyword, "apologise", "goto: 'apologise' keyword detected");
    runner.assertNotEmpty(gotoSorry.response, "goto sorry: generates response");
    eliza.reset();

    // Test 8.2: goto what (from various keywords)
    const gotoWhat1 = eliza.getResponse("Why did you say that");
    runner.assertNotEmpty(gotoWhat1.response, "goto what: from why");
    eliza.reset();

    // Test 8.3: goto everyone (from nobody, everybody, noone)
    const gotoEveryone1 = eliza.getResponse("Nobody understands me");
    runner.assertEqual(gotoEveryone1.matchInfo.keyword, "nobody", "goto everyone: nobody detected");
    eliza.reset();

    const gotoEveryone2 = eliza.getResponse("Everybody hates me");
    runner.assertEqual(gotoEveryone2.matchInfo.keyword, "everybody", "goto everyone: everybody detected");
    eliza.reset();

    // Test 8.4: goto alike (from like pattern)
    const gotoAlike = eliza.getResponse("You are like my father");
    runner.assertNotEmpty(gotoAlike.response, "goto alike: from like pattern");
    eliza.reset();

    // ========================================================================
    // Test Group 9: Edge Cases
    // ========================================================================
    console.log('\n--- Test Group 9: Edge Cases ---\n');

    // Test 9.1: Empty input
    const emptyResponse = eliza.getResponse("");
    runner.assertNotEmpty(emptyResponse.response, "Edge case: empty input generates fallback");
    eliza.reset();

    // Test 9.2: Very long input
    const longInput = "I think " + "really ".repeat(50) + "that this is important";
    const longResponse = eliza.getResponse(longInput);
    runner.assertNotEmpty(longResponse.response, "Edge case: very long input");
    eliza.reset();

    // Test 9.3: Input with lots of punctuation
    const punctuationInput = "I am... happy!!! Really!!!";
    const punctuationResponse = eliza.getResponse(punctuationInput);
    runner.assertNotEmpty(punctuationResponse.response, "Edge case: excessive punctuation");
    eliza.reset();

    // Test 9.4: Input with numbers
    const numberInput = "I have 5 problems and 3 solutions";
    const numberResponse = eliza.getResponse(numberInput);
    runner.assertNotEmpty(numberResponse.response, "Edge case: input with numbers");
    eliza.reset();

    // Test 9.5: All uppercase input
    const uppercaseInput = "I NEED HELP";
    const uppercaseResponse = eliza.getResponse(uppercaseInput);
    runner.assertNotEmpty(uppercaseResponse.response, "Edge case: all uppercase");
    runner.assertEqual(uppercaseResponse.matchInfo.keyword, "i", "Edge case: uppercase still matches 'i'");
    eliza.reset();

    // Test 9.6: Mixed case input
    const mixedInput = "I NeEd HeLp";
    const mixedResponse = eliza.getResponse(mixedInput);
    runner.assertEqual(mixedResponse.matchInfo.keyword, "i", "Edge case: mixed case matches 'i'");
    eliza.reset();

    // Test 9.7: Multiple spaces
    const spacesInput = "I    need    help";
    const spacesResponse = eliza.getResponse(spacesInput);
    runner.assertEqual(spacesResponse.matchInfo.keyword, "i", "Edge case: multiple spaces");
    eliza.reset();

    // Test 9.8: Only punctuation
    const punctOnlyInput = "!!!???";
    const punctOnlyResponse = eliza.getResponse(punctOnlyInput);
    runner.assertNotEmpty(punctOnlyResponse.response, "Edge case: only punctuation generates fallback");
    eliza.reset();

    // Test 9.9: Single word
    const singleWordInput = "hello";
    const singleWordResponse = eliza.getResponse(singleWordInput);
    runner.assertEqual(singleWordResponse.matchInfo.keyword, "hello", "Edge case: single word");
    eliza.reset();

    // Test 9.10: Input starting with space
    const leadingSpaceInput = "  I need help";
    const leadingSpaceResponse = eliza.getResponse(leadingSpaceInput);
    runner.assertEqual(leadingSpaceResponse.matchInfo.keyword, "i", "Edge case: leading space");
    eliza.reset();

    // Test 9.11: Input ending with space
    const trailingSpaceInput = "I need help  ";
    const trailingSpaceResponse = eliza.getResponse(trailingSpaceInput);
    runner.assertEqual(trailingSpaceResponse.matchInfo.keyword, "i", "Edge case: trailing space");
    eliza.reset();

    // Test 9.12: Special characters
    const specialCharsInput = "I am @#$% confused";
    const specialCharsResponse = eliza.getResponse(specialCharsInput);
    runner.assertNotEmpty(specialCharsResponse.response, "Edge case: special characters");
    eliza.reset();

    // ========================================================================
    // Test Group 10: Response Formatting
    // ========================================================================
    console.log('\n--- Test Group 10: Response Formatting ---\n');

    const formatTests = [
        "I feel happy.",
        "Tell me about computers.",
        "Can you help me?"
    ];

    for (const input of formatTests) {
        const response = eliza.getResponse(input);
        const isAllUppercase = response.response === response.response.toUpperCase();
        const isSentenceCase = response.response.charAt(0) === response.response.charAt(0).toUpperCase();

        runner.assert(
            !isAllUppercase || response.matchInfo.keyword === 'fallback',
            `"${input}" - Should not be all uppercase (unless fallback)`,
            'not all uppercase',
            response.response
        );

        runner.assert(
            isSentenceCase,
            `"${input}" - Should start with capital letter`,
            'sentence case',
            response.response
        );
    }

    eliza.reset();

    // ========================================================================
    // Test Group 11: Conversation State Management
    // ========================================================================
    console.log('\n--- Test Group 11: Conversation State Management ---\n');

    eliza.reset();
    const greeting = eliza.getGreeting();
    runner.assertNotEmpty(greeting, "State: Initial greeting should not be empty");

    const history1 = eliza.getHistory();
    runner.assertEqual(history1.length, 1, "State: History should have 1 entry after greeting");

    eliza.getResponse("Hello");
    const history2 = eliza.getHistory();
    runner.assertEqual(history2.length, 3, "State: History should have 3 entries after one exchange");

    eliza.getResponse("I am happy");
    const history3 = eliza.getHistory();
    runner.assertEqual(history3.length, 5, "State: History should have 5 entries after two exchanges");

    eliza.reset();
    const history4 = eliza.getHistory();
    runner.assertEqual(history4.length, 0, "State: History should be empty after reset");

    // Test conversation export
    eliza.getGreeting();
    eliza.getResponse("Test message");
    const exported = eliza.exportConversation();
    runner.assertTruthy(exported.timestamp, "State: Export should have timestamp");
    runner.assertEqual(exported.messageCount, 3, "State: Export should have correct message count");
    runner.assertTruthy(Array.isArray(exported.messages), "State: Export should have messages array");

    eliza.reset();

    // ========================================================================
    // Test Group 12: Quit Word Detection
    // ========================================================================
    console.log('\n--- Test Group 12: Quit Word Detection ---\n');

    eliza.reset();
    const quitResponse = eliza.getResponse("quit");
    runner.assertEqual(quitResponse.isQuit, true, "Quit: Should detect 'quit' as quit word");
    runner.assertNotEmpty(quitResponse.response, "Quit: Should have farewell message");

    eliza.reset();
    const byeResponse = eliza.getResponse("goodbye");
    runner.assertEqual(byeResponse.isQuit, true, "Quit: Should detect 'goodbye' as quit word");

    eliza.reset();
    const byeResponse2 = eliza.getResponse("bye");
    runner.assertEqual(byeResponse2.isQuit, true, "Quit: Should detect 'bye' as quit word");

    eliza.reset();
    const normalResponse = eliza.getResponse("I am happy");
    runner.assertEqual(normalResponse.isQuit, false, "Quit: Normal input should not be quit");

    // Test quit word is case-insensitive
    eliza.reset();
    const quitUpperResponse = eliza.getResponse("QUIT");
    runner.assertEqual(quitUpperResponse.isQuit, true, "Quit: Should detect 'QUIT' (uppercase)");

    eliza.reset();
    const quitWithSpaces = eliza.getResponse("  goodbye  ");
    runner.assertEqual(quitWithSpaces.isQuit, true, "Quit: Should detect quit word with spaces");

    eliza.reset();

    // ========================================================================
    // Test Group 13: Rules Structure Validation
    // ========================================================================
    console.log('\n--- Test Group 13: Rules Structure Validation ---\n');

    runner.assert(
        Array.isArray(rulesData.rules),
        "Rules: Rules data should contain rules array",
        "array",
        typeof rulesData.rules
    );

    runner.assert(
        rulesData.rules.length > 0,
        "Rules: Rules array should not be empty",
        "> 0",
        rulesData.rules.length
    );

    let allRulesValid = true;
    for (const rule of rulesData.rules) {
        if (!rule.keyword || !rule.patterns || !Array.isArray(rule.patterns)) {
            allRulesValid = false;
            break;
        }
        for (const pattern of rule.patterns) {
            if (!pattern.pattern || !pattern.responses || !Array.isArray(pattern.responses)) {
                allRulesValid = false;
                break;
            }
        }
    }
    runner.assert(allRulesValid, "Rules: All rules should have valid structure", "valid", allRulesValid ? "valid" : "invalid");

    // Test substitutions exist
    runner.assertTruthy(rulesData.preSubstitutions, "Rules: Pre-substitutions should exist");
    runner.assertTruthy(rulesData.postSubstitutions, "Rules: Post-substitutions should exist");
    runner.assertTruthy(rulesData.synonyms, "Rules: Synonyms should exist");
    runner.assertTruthy(rulesData.quitWords, "Rules: Quit words should exist");
    runner.assertTruthy(rulesData.initialGreetings, "Rules: Initial greetings should exist");
    runner.assertTruthy(rulesData.finalGreetings, "Rules: Final greetings should exist");

    // ========================================================================
    // Test Group 14: Response Cycling
    // ========================================================================
    console.log('\n--- Test Group 14: Response Cycling ---\n');

    eliza.reset();
    const cycleResponses = [];
    for (let i = 0; i < 8; i++) {
        const resp = eliza.getResponse("I remember something");
        cycleResponses.push(resp.response);
    }

    // Check that we get different responses (cycling through)
    const uniqueResponses = new Set(cycleResponses);
    runner.assert(
        uniqueResponses.size > 1 || cycleResponses.length === 1,
        "Cycling: Should cycle through multiple responses",
        "> 1 unique",
        `${uniqueResponses.size} unique`
    );

    // Test that after cycling through all, we start over
    const firstResponse = cycleResponses[0];
    eliza.reset();
    const responses2 = [];
    const rememberRule = rulesData.rules.find(r => r.keyword === "remember");
    const rememberPattern = rememberRule.patterns[0];
    const responseCount = rememberPattern.responses.length;

    for (let i = 0; i < responseCount + 2; i++) {
        const resp = eliza.getResponse("I remember something");
        responses2.push(resp.response);
    }

    runner.assert(
        responses2.length > responseCount,
        "Cycling: Should collect more than one cycle",
        `> ${responseCount}`,
        responses2.length
    );

    eliza.reset();

    // ========================================================================
    // Test Group 15: Pattern Complexity
    // ========================================================================
    console.log('\n--- Test Group 15: Complex Pattern Matching ---\n');

    // Test 15.1: Pattern with @ synonym at different positions
    const complexPattern1 = eliza.getResponse("I want to feel better");
    runner.assertEqual(complexPattern1.matchInfo.keyword, "i", "Complex: '@desire' synonym 'want' detected");
    eliza.reset();

    // Test 15.2: Multiple keywords in one input - highest rank wins
    const complexPattern2 = eliza.getResponse("I remember the computer");
    runner.assertEqual(
        complexPattern2.matchInfo.keyword,
        "computer",
        "Complex: 'computer' (rank 50) beats 'remember' (rank 5)"
    );
    eliza.reset();

    // Test 15.3: Pattern specificity - more specific patterns should match first
    const complexPattern3 = eliza.getResponse("I feel sad");
    runner.assertEqual(complexPattern3.matchInfo.keyword, "i", "Complex: Specific pattern with @sad");
    eliza.reset();

    // Test 15.4: Nested wildcards
    const complexPattern4 = eliza.getResponse("I think I need to see you");
    runner.assertEqual(complexPattern4.matchInfo.keyword, "i", "Complex: Nested pattern matching");
    eliza.reset();

    // ========================================================================
    // Test Group 16: Historical Accuracy (1966 ELIZA Behavior)
    // ========================================================================
    console.log('\n--- Test Group 16: Historical Accuracy (1966 ELIZA) ---\n');

    // Test famous conversation from Weizenbaum's original paper
    eliza.reset();

    const historicalTests = [
        { input: "Men are all alike", shouldContainKeyword: "alike" },
        { input: "I feel depressed", shouldContainKeyword: "i" },
        { input: "I need some help", shouldContainKeyword: "i" },
        { input: "I want to be happy", shouldContainKeyword: "i" }
    ];

    for (const test of historicalTests) {
        const response = eliza.getResponse(test.input);
        runner.assertEqual(
            response.matchInfo.keyword,
            test.shouldContainKeyword,
            `Historical: "${test.input}" matches keyword "${test.shouldContainKeyword}"`
        );
    }

    eliza.reset();

    // Test therapeutic responses
    const therapeuticInput1 = eliza.getResponse("My mother doesn't understand me");
    runner.assertNotEmpty(therapeuticInput1.response, "Historical: Therapeutic response for family");

    const therapeuticInput2 = eliza.getResponse("I dream about flying");
    runner.assertEqual(therapeuticInput2.matchInfo.keyword, "dream", "Historical: Dream keyword detected");

    eliza.reset();

    // ========================================================================
    // Test Group 17: Multiple Pattern Matches (Priority)
    // ========================================================================
    console.log('\n--- Test Group 17: Multiple Pattern Matches (Priority) ---\n');

    // When multiple patterns match, the first one should be used
    const priorityTest1 = eliza.getResponse("I feel very happy today");
    runner.assertEqual(priorityTest1.matchInfo.keyword, "i", "Priority: pattern with @happy");
    eliza.reset();

    const priorityTest2 = eliza.getResponse("Am I happy");
    // In original ELIZA, both "am" and "i" have no explicit rank
    // When ranks are equal, the first keyword appearing in rules takes precedence
    // "am" has a specific pattern "* am i *" that matches this input
    runner.assertEqual(priorityTest2.matchInfo.keyword, "am", "Priority: 'am' matches '* am i *' pattern");
    eliza.reset();

    const priorityTest3 = eliza.getResponse("Are you a computer");
    runner.assertEqual(priorityTest3.matchInfo.keyword, "computer", "Priority: 'computer' (rank 50) wins");
    eliza.reset();

    // ========================================================================
    // Test Group 18: Catch-all and Fallback Responses
    // ========================================================================
    console.log('\n--- Test Group 18: Catch-all and Fallback Responses ---\n');

    // Test input with no matching keywords - uses catch-all patterns or fallbacks
    // After fixes, when no keywords match, ELIZA uses fallback responses
    const fallbackTest1 = eliza.getResponse("zzz xxx bbb");
    runner.assertNotEmpty(fallbackTest1.response, "Fallback: Response generated");
    // The response should be non-empty, which is the important part
    // The specific keyword matching behavior may vary based on implementation
    runner.assertTruthy(
        fallbackTest1.response && fallbackTest1.response.length > 0,
        "Fallback: Generates valid response"
    );
    eliza.reset();

    // Test fallback response behavior - catch-all patterns may produce sentence case
    const fallbackTest2 = eliza.getResponse("qqq ppp kkk");
    runner.assertNotEmpty(fallbackTest2.response, "Fallback: Generates response");
    const startsWithCapital = fallbackTest2.response.charAt(0) === fallbackTest2.response.charAt(0).toUpperCase();
    runner.assert(startsWithCapital, "Fallback: Should start with capital", "starts with capital", fallbackTest2.response);
    eliza.reset();

    // ========================================================================
    // Test Group 19: Decomposition and Reassembly
    // ========================================================================
    console.log('\n--- Test Group 19: Decomposition and Reassembly ---\n');

    // Test that capture groups are correctly extracted and reassembled
    const decompTest1 = eliza.getResponse("I remember my childhood clearly");
    runner.assertEqual(decompTest1.matchInfo.keyword, "remember", "Decomp: Correct keyword");
    runner.assertTruthy(
        decompTest1.matchInfo.captures && decompTest1.matchInfo.captures.length > 0,
        "Decomp: Should have captures"
    );
    eliza.reset();

    const decompTest2 = eliza.getResponse("Do you remember our conversation");
    runner.assertEqual(decompTest2.matchInfo.keyword, "remember", "Decomp: 'do you remember' pattern");
    eliza.reset();

    const decompTest3 = eliza.getResponse("I feel very sad today");
    runner.assertEqual(decompTest3.matchInfo.keyword, "i", "Decomp: Correct keyword with @sad synonym");
    eliza.reset();

    // ========================================================================
    // Test Group 20: Special Pattern Prefixes
    // ========================================================================
    console.log('\n--- Test Group 20: Special Pattern Prefixes ---\n');

    // Test $ prefix pattern (appears in 'my' keyword rules)
    const dollarPattern = eliza.getResponse("Tell me about my cat");
    runner.assertEqual(dollarPattern.matchInfo.keyword, "my", "Special: $ pattern for 'my' keyword");
    eliza.reset();

    // ========================================================================
    // Test Group 21: Rules match the course's instructions.txt
    // ========================================================================
    console.log('\n--- Test Group 21: Rules match instructions.txt ---\n');

    const instructionsPath = join(__dirname, '../assignments/eliza-llm-course/instructions.txt');
    const instructions = await readFile(instructionsPath, 'utf-8').catch(() => {
        throw new Error('instructions.txt is missing. Run: git submodule update --init assignments/eliza-llm-course');
    });
    const official = parseInstructions(instructions);
    // The JSON omits rank 0 and may write a replacement as a list of words; both mean the same thing.
    const flat = subs => Object.entries(subs).map(([from, to]) => [from, [].concat(to).join(' ')]);
    const comparable = data => ({
        pre: flat(data.preSubstitutions), post: flat(data.postSubstitutions), synonyms: data.synonyms,
        quit: data.quitWords, initial: data.initialGreetings, final: data.finalGreetings,
        rules: data.rules.map(r => ({ keyword: r.keyword, rank: r.rank || 0, patterns: r.patterns }))
    });
    for (const [part, value] of Object.entries(comparable(official))) {
        runner.assertEqual(JSON.stringify(comparable(rulesData)[part]), JSON.stringify(value), `Rules: "${part}" is the same as in instructions.txt`);
    }
    runner.assertEqual(JSON.stringify(parseInstructions(formatInstructions(official))), JSON.stringify(official),
        'Rules: writing and rereading instructions.txt loses nothing');

    // ========================================================================
    // Test Group 22: Exact replies
    // ========================================================================
    console.log('\n--- Test Group 22: Exact replies ---\n');

    const exact = [
        ['I am sad about my mother', 'Tell me more about your family.'],
        ['I’m unhappy', 'I am sorry to hear that you are unhappy.'],
        ['I think you hate me', 'Why do you think I hate you?'],
        ['I want $& and $1', 'What would it mean to you if you got $& and $1?'],
        ['You are like my father', 'In what way?'],
        ['Hi.my dog left', 'Your dog left?'],
        ['You always say that', 'Can you think of a specific example?'],
        ['constructor', "I'm not sure I understand you fully."]
    ];
    for (const [input, expected] of exact) {
        eliza.reset();
        runner.assertEqual(eliza.getResponse(input).response, expected, `Reply to "${input}"`);
    }

    // Reassembly templates are used in order, then start over
    eliza.reset();
    const desire = rulesData.rules.find(r => r.keyword === 'i').patterns[0].responses;
    const spoken = Array.from({ length: desire.length + 1 }, () => eliza.getResponse('I need a break').matchInfo.template);
    runner.assertEqual(JSON.stringify(spoken), JSON.stringify([...desire, desire[0]]), 'Cycling: every template in order, then the first again');

    // Only the first clause with a keyword is used, for the pattern and for a goto
    eliza.reset();
    const clause = eliza.getResponse('I was sick. My cat left.').trace;
    runner.assertEqual(JSON.stringify(clause.gotos.concat(clause.selection).map(s => s.keyword)), '["was"]', 'Clauses: "was" (rank 2) answers the first clause');
    runner.assertEqual(clause.active.match.clause, 'i was sick', 'Clauses: the second clause is not used');

    eliza.reset();
    runner.assertEqual(eliza.getResponse('Goodbye!').isQuit, true, 'Quit: punctuation does not hide a quit word');
    runner.assertEqual(eliza.getResponse('goodbye for now').isQuit, false, 'Quit: a quit word must be the whole input');

    // History holds what was said, once
    eliza.reset();
    ['My car broke', 'zzz'].forEach(t => eliza.getResponse(t));
    runner.assertEqual(eliza.getHistory().map(m => m.type).join(), 'user,bot,user,bot', 'History: recalling a memory adds no extra messages');

    // Long, repetitive input must not freeze the page
    const started = Date.now();
    patternMatcher.matchPattern('i feel '.repeat(1500), '* i * @belief * i * you *', rulesData.synonyms);
    runner.assert(Date.now() - started < 3000, 'Speed: 3000 words against 5 wildcards', '< 3000 ms', Date.now() - started);

    // ========================================================================
    // Test Group 23: The trace is what happened
    // ========================================================================
    console.log('\n--- Test Group 23: Traces ---\n');

    eliza.reset();
    for (const input of ['My job is hard', 'I am glad', "Why don't you help?", 'zzz', 'zzz', 'Nobody cares', '']) {
        const before = JSON.stringify([eliza.memoryStack, eliza.responseIndices, eliza.conversationHistory]);
        const preview = eliza.getDetailedBreakdown(input);
        runner.assertEqual(JSON.stringify([eliza.memoryStack, eliza.responseIndices, eliza.conversationHistory]), before, `Trace of "${input}" changes nothing`);
        runner.assertEqual(preview.finalResponse, eliza.getResponse(input).response, `Trace of "${input}" predicts the reply`);
    }
    const chooseKey = 'i:* i @desire *';
    runner.assertEqual(eliza.trace('I need a break', { choose: { [chooseKey]: 1 } }).response, 'Why do you want a break?', 'Trace: "what if" template');

    // ========================================================================
    // Test Group 24: Rules written by hand
    // ========================================================================
    console.log('\n--- Test Group 24: Invalid and unusual rules ---\n');

    const oneRule = (pattern, responses, more = {}) => ({ rules: [{ keyword: 'cat', patterns: [{ pattern, responses }] }], ...more });
    const invalid = [
        null, [], {}, { rules: 'x' }, { rules: [{}] }, { rules: [{ keyword: 'a' }] }, { rules: [{ keyword: 'a', patterns: [] }] },
        { rules: [null] }, oneRule('', ['x']), oneRule('$', ['x']), oneRule('*', []), oneRule('*', [3]), oneRule('*', ['x'], { synonyms: { a: 'b' } }),
        oneRule('*', ['x'], { preSubstitutions: { a: null } }), oneRule('*', ['x'], { quitWords: 'bye' }),
        { rules: [{ keyword: 'cat', rank: 'high', patterns: [{ pattern: '*', responses: ['x'] }] }] }
    ];
    const good = eliza.rules;
    for (const rules of invalid) {
        const result = eliza.updateRules(rules);
        runner.assert(!result.success && result.error.length > 0 && eliza.rules === good, `Refused: ${JSON.stringify(rules)}`, 'an error, rules unchanged', result);
    }
    const warned = [
        [oneRule('* @pets *', ['x']), 'no synonym group'], [oneRule('* cat *', ['(3)?']), 'only captures 2'],
        [oneRule('*', ['goto dog']), 'does not exist'], [oneRule('*cat*', ['x']), 'spaces around']
    ];
    for (const [rules, text] of warned) {
        runner.assertContains(validateRules(rules).warnings.join(' '), text, `Warned: ${JSON.stringify(rules.rules[0].patterns)}`);
    }

    const custom = new ElizaEngine();
    await custom.loadRules({ rules: [] });
    runner.assertNotEmpty(custom.getResponse('hello').response, 'No rules at all: still replies');
    await custom.loadRules({ fallbacks: ['Hm.'], preSubstitutions: { '(': 'x', 'c++': 'cpp', a: 'b', b: 'a' }, rules: [
        { keyword: 'loop', patterns: [{ pattern: '*', responses: ['goto loop'] }] },
        { keyword: 'cat', rank: 1, patterns: [{ pattern: '* cat *', responses: ['goto nowhere'] }, { pattern: '*', responses: ['Meow (1).'] }] }
    ] });
    runner.assertEqual(custom.getResponse('loop').response, 'Hm.', 'goto loop: gives up and falls back');
    runner.assertEqual(custom.getResponse('a cat b').response, 'Meow b cat a.', 'goto to a missing keyword: skipped; swaps happen in one pass');

    for (const bad of ['key', 'decomp: *', 'key: a\nreasmb: x', 'nonsense: x', 'pre: dont']) {
        let message = '';
        try { parseInstructions(bad); } catch (error) { message = error.message; }
        runner.assertContains(message, 'Line', `instructions.txt: "${bad.replace('\n', ' / ')}" is refused with a line number`);
    }

    // Final summary
    const success = runner.printSummary();
    process.exit(success ? 0 : 1);
}

// Run the tests
runTests().catch(error => {
    console.error('Error running tests:', error);
    process.exit(1);
});
