#!/usr/bin/env node
/**
 * A.L.I.C.E.: the AIML interpreter running on the real rules. Fails (exit code 1) if any check fails.
 * Run with: npm run test:chatbot:alice
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Alice, tidy } from '../demos/chatbot-evolution/js/alice.js';

const data = JSON.parse(readFileSync(new URL('../demos/chatbot-evolution/data/alice-rules.json', import.meta.url), 'utf8'));
const alice = new Alice();
await alice.loadPatterns(data);

let failed = 0, passed = 0;
function check(name, body) {
    alice.reset();
    try { body(); passed++; console.log(`[PASS] ${name}`); } catch (error) { failed++; console.log(`[FAIL] ${name}\n       ${error.message}`); }
}
const normalized = input => alice.trace(input).nodes.map(node => node.normalized);
const rulesUsed = node => 1 + node.events.filter(e => e.type === 'srai').reduce((sum, e) => sum + rulesUsed(e.node), 0);

check('more than 40,000 rules, as the slides say', () => assert.ok(alice.rules.length > 40000, String(alice.rules.length)));

// Examples from the Lecture 4 slides.
for (const [input, expected] of [["Don't you think so?", 'DO NOT YOU THINK SO'], ["What's your name?", 'WHAT IS YOUR NAME'], ["I can't believe it!", 'I CAN NOT BELIEVE IT']]) {
    check(`normalizes ${input}`, () => assert.deepEqual(normalized(input), [expected]));
}
check('splits sentences', () => assert.deepEqual(normalized('Hello. How are you?'), ['HELLO', 'HOW ARE YOU']));

check('redirects: "Hello, how are you today?" uses several rules', () => {
    const [node] = alice.trace('Hello, how are you today?').nodes;
    assert.equal(node.match.pattern, '_ TODAY');
    assert.equal(rulesUsed(node), 4);
});
check('remembers a name', () => {
    alice.reply('My name is Ada');
    assert.equal(alice.variables.name, 'Ada');
    assert.match(alice.reply('What is my name?').response, /Ada/);
    alice.reset();
    assert.doesNotMatch(alice.reply('What is my name?').response, /Ada/);
});
check('uses her last sentence: "What?" after a joke gives the punchline', () => {
    let withThat = 0;
    for (let i = 0; i < 30; i++) {
        alice.reset();
        alice.reply('Tell me a joke');
        const { match } = alice.reply('What?').nodes[0];
        if (match.that) withThat++;
    }
    assert.ok(withThat > 0, 'no rule with <that> was used in 30 tries');
});
check('trace() changes nothing', () => {
    alice.trace('My name is Ada');
    assert.equal(alice.variables.name, undefined);
    assert.equal(alice.history.length, 0);
});
check('answers who she is', () => assert.match(alice.reply('What is your name?').response, /alice/i));
check('ignores case, extra spaces, and repeated punctuation', () => {
    for (const input of ['WHAT IS YOUR NAME', '  what   is your name  ', 'What is your name???', "what\u2019s your name"]) assert.match(alice.reply(input).response, /alice/i, input);
});
check('possessives reach the rules written for them, and read normally in the reply', () => {
    const [node] = alice.trace("My dog's name is Rex").nodes;
    assert.equal(node.normalized, 'MY DOG S NAME IS REX');
    assert.equal(node.match.pattern, 'MY _ S NAME IS *');
    assert.equal(tidy("why is Ada s dog sad?"), "Why is Ada's dog sad?");
    assert.equal(tidy('Dr. Richard S. Wallace'), 'Dr. Richard S. Wallace');
});
check('texting shorthand is redirected', () => {
    for (const input of ['how r u', 'thx']) assert.ok(rulesUsed(alice.trace(input).nodes[0]) > 1, input);
});
check('takes a new name, and keeps the whole of a long wildcard', () => {
    alice.reply('My name is Ada');
    alice.reply('Call me Grace');
    assert.equal(alice.variables.name, 'Grace');
    const [node] = alice.trace('I like chocolate ice cream').nodes;
    assert.ok(node.stars.some(words => words.endsWith('chocolate ice cream')) || /ICE CREAM/.test(node.match.pattern));
});
check('a fact sets the topic', () => {
    alice.reply('What is the capital of France?');
    assert.equal(alice.variables.topic, 'france');
});
check('every rule: loops of redirects end, and no template tag is left unread', () => {
    let limited = 0;
    for (const [pattern] of alice.rules) {
        const trace = alice.trace(pattern.replace(/[*_]/g, 'robots'));
        if (trace.limited) limited++;
        assert.ok(trace.response.length > 0, pattern);
    }
    assert.ok(limited > 0 && limited < 30, `${limited} rules loop`); // such as WHAT IS ELEPHANT, in the original files
});
check('the offensive answers left out by convert-aiml-to-json.py stay out', () => {
    const text = JSON.stringify(data.rules);
    for (const answer of ['Young Miss jetson', 'Christie Love', 'You are too old for me', 'raped yourself', 'men who doubt their own masculinity']) assert.ok(!text.includes(answer), answer);
});

// The interpreter on a few rules made to test it: nested tags, <that>, and <srai>.
const small = new Alice();
await small.loadPatterns({ files: ['test'], rules: [
    ['LOOP', '<srai>LOOP</srai>', 0],
    ['FAN', '<srai>FAN</srai> <srai>FAN</srai>', 0],
    ['NEST *', '<think><set name="topic"><uppercase><star/></uppercase></set></think><get name="topic"/>: <random><li><srai>DEEP <star/></srai></li></random>', 0],
    ['DEEP *', '<person/> and <srai>END</srai>', 0], ['END', 'done', 0],
    ['SWAP * AND *', '<star index="2"/> then <star/>', 0],
    ['ASK', 'Well. Do you like red cars?', 0], ['YES', 'Tell me about <thatstar/>.', 0, 'DO YOU LIKE *'],
    ['*', 'star', 0], ['_ FIRST', 'underscore', 0], ['WORD FIRST', 'word', 0], ['WORD *', 'word star', 0]
] });
const says = input => small.reply(input).response;
check('nested tags', () => {
    small.reset();
    assert.equal(says('nest my dog likes me'), 'MY DOG LIKES ME: your dog likes you and done');
    assert.equal(small.variables.topic, 'MY DOG LIKES ME');
    assert.equal(says('swap cats and dogs'), 'Dogs then cats');
});
check('<srai> that never ends is stopped quickly', () => {
    for (const input of ['loop', 'fan']) {
        const started = performance.now();
        assert.equal(small.trace(input).limited, true);
        assert.ok(performance.now() - started < 500);
    }
});
check('<that> looks at the last sentence of the reply just before', () => {
    small.reset();
    assert.equal(says('yes'), 'Star');
    says('ask');
    assert.equal(says('Yes!'), 'Tell me about red cars.');
    assert.equal(says('yes'), 'Star');
});
check('"_" beats a word, and a word beats "*"', () => {
    assert.equal(says('word first'), 'Underscore');
    assert.equal(says('word second'), 'Word star');
});
check('punctuation is tidy where templates are joined', () => {
    assert.equal(tidy('Hi there!. My logic is fine..'), 'Hi there! My logic is fine.');
    assert.equal(tidy('Wait... what ?'), 'Wait... what?');
});

const inputs = [
    'Hello', 'Hello, how are you today?', 'What is your name?', 'Who created you?', 'What does ALICE stand for?',
    'How are you different from ELIZA?', 'Are you a robot?', 'What is AIML?', 'Tell me a joke', 'What is the meaning of life?',
    'My name is Bob', 'What is my name?', 'Do you think?', 'Can you learn?', 'Are you alive?', 'What is your purpose?',
    'Where do you live?', 'How old are you?', 'What is artificial intelligence?', 'Do you have feelings?', 'Thank you. Goodbye.',
    'I am sad about my exam', 'What is the capital of France?', 'asdf qwerty', 'Goodbye'
];
check('a long conversation: no leftover tags, no broken punctuation, quick', () => {
    for (let round = 0; round < 20; round++) for (const input of inputs) {
        const started = performance.now();
        const { response } = alice.reply(input);
        const time = performance.now() - started;
        assert.ok(response.length > 0, `nothing for "${input}"`);
        assert.doesNotMatch(response, /<\/?(srai|star|random|li|think|set|get|bot|that|condition|sr)\b/i, `${input} -> ${response}`);
        assert.doesNotMatch(response, /[!?]\.(?!\.)|(?<!\.)\.\.(?!\.)|undefined|\bnull\b/, `${input} -> ${response}`);
        assert.ok(time < 200, `${input} took ${time.toFixed(0)} ms`);
    }
});
check('odd input gets an answer', () => {
    for (const input of ['', '   ', '...', '\u{1F600}', '<b>hi</b><script>x</script>', '\u00BFC\u00F3mo est\u00E1s?', '你好', 'word '.repeat(2000)]) {
        assert.ok(alice.reply(input).response.length > 0, JSON.stringify(input.slice(0, 20)));
    }
});

alice.reset();
console.log('\nA sample conversation:');
for (const input of inputs.slice(0, 12)) console.log(`  YOU: ${input}\n  ALICE: ${alice.reply(input).response}`);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
