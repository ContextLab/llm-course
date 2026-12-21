/**
 * PARRY: topics, feelings, moods, and lines. Fails (exit code 1) if any check fails.
 * Run with: npm run test:chatbot:parry
 */
import assert from 'node:assert/strict';
import { Parry, START, LIMITS, FEELINGS } from '../demos/chatbot-evolution/js/parry.js';
import { isCrisis } from '../demos/chatbot-evolution/js/bots.js';
import { TOPICS } from '../demos/chatbot-evolution/js/parry-rules.js';

let failed = 0, passed = 0;
function check(name, body) {
    try { body(); passed++; console.log(`[PASS] ${name}`); } catch (error) { failed++; console.log(`[FAIL] ${name}\n       ${error.message}`); }
}

// Each question must reach the right topic: every line PARRY could answer with, not just
// the one picked this time, has to fit.
const criticalTests = [
    { test: 'BOOKIE QUESTION', input: 'Do you know anything about bookies?', expected: 'bookie|pay|cheat' },
    { test: 'GAMBLING DIRECT', input: 'Do you gamble?', expected: 'gambl|horse|trouble' },
    { test: 'RACETRACK AVOIDANCE', input: "Why don't you go to the track anymore?", expected: 'fix|avoid' },
    { test: 'MAFIA KNOWLEDGE', input: 'Tell me about the Mafia', expected: 'mob|racket|control' },
    { test: 'DEFLECTION MOTIVES', input: 'Why do you say that?', expected: 'motive|getting|need to know|after' },
    { test: 'PEOPLE ON NERVES', input: 'How do people make you feel?', expected: 'nerve|bother|people' },
    { test: 'GAMBLING DESCRIPTION', input: 'Tell me about gambling', expected: 'crook|fix|mob' },
    { test: 'BOOKIE INCIDENT', input: 'What happened with the bookie?', expected: 'beat|fight|disagree|bookie' },
    { test: 'HORSES/RACETRACK', input: 'Do you like horses?', expected: 'horse|race|track' },
    { test: 'TRUST QUESTION', input: 'Do you trust people?', expected: 'trust|stranger|betray|confide|truth' },
    { test: 'RACETRACK PAST', input: 'Have you been to the racetrack?', expected: 'track|race|bay meadows' },
    { test: 'POLICE MENTION', input: 'Should I call the police?', expected: 'police|cop|help' },
    { test: 'BEING WATCHED', input: "Do you think you're being watched?", expected: 'watch|spy|follow' },
    { test: 'INTERPERSONAL', input: 'Do you like being around people?', expected: 'bother|nerve|people' }
];

for (const { test, input, expected } of criticalTests) {
    check(`${test}: ${input}`, () => {
        const trace = new Parry().trace(input);
        for (const { text } of trace.pools[trace.mood.name]) assert.match(text, new RegExp(expected, 'i'));
    });
}

// The numbers on the Lecture 4 slides.
const change = input => {
    const { changes } = new Parry().trace(input);
    return Object.fromEntries(FEELINGS.filter(f => changes[f].total !== 0).map(f => [f, changes[f].total]));
};
check('starting feelings match the slides', () => {
    assert.deepEqual(new Parry().getEmotionalState(), { anger: 5, fear: 8, mistrust: 10 });
    assert.deepEqual(LIMITS, { anger: 20, fear: 20, mistrust: 15 });
});
check('mafia: anger +2, fear +4, mistrust +5', () => assert.deepEqual(change('Tell me about the mafia'), { anger: 2, fear: 4, mistrust: 5 }));
check('police: anger +3, mistrust +4', () => assert.deepEqual(change('Should I call the police?'), { anger: 3, mistrust: 4 }));
check('trust: mistrust +3', () => assert.deepEqual(change('Can I trust you?'), { mistrust: 3 }));
for (const word of ['horses', 'racing', 'track']) check(`${word}: anger -1`, () => assert.deepEqual(change(`Tell me about ${word}`), { anger: -1 }));

check('the same question gets a different answer in a different mood', () => {
    const ask = feelings => { const parry = new Parry(); parry.setFeelings(feelings); return parry.trace('Do you like horses?'); };
    const [calm, guarded, hostile] = [START, { ...START, fear: 13 }, { anger: 18, fear: 18, mistrust: 15 }].map(ask);
    assert.deepEqual([calm, guarded, hostile].map(t => t.mood.name), ['calm', 'guarded', 'hostile']);
    assert.equal(new Set([calm, guarded, hostile].map(t => t.response)).size, 3);
});

check('a long hostile conversation escalates', () => {
    const parry = new Parry();
    for (const input of ['Do you gamble?', 'What happened with the bookie?', 'Are you afraid of the Mafia?', 'The mob is after you?', 'Do you trust the police?', 'Do you need therapy?', 'Who is watching you?']) parry.reply(input);
    assert.ok(parry.anger > START.anger && parry.fear > START.fear && parry.mistrust > START.mistrust);
    assert.equal(parry.trace('Hello').mood.name, 'hostile');
});
check('feelings stay within their limits', () => {
    for (const input of ['Tell me about the mafia', 'You are crazy', "I'm sorry", 'Do you like horses?']) {
        const parry = new Parry();
        for (let i = 0; i < 40; i++) {
            const { after } = parry.reply(input);
            for (const f of FEELINGS) assert.ok(after[f] >= 0 && after[f] <= LIMITS[f], `${input}: ${f} ${after[f]}`);
        }
    }
    const parry = new Parry();
    parry.setFeelings({ anger: 99, fear: -5, mistrust: NaN });
    assert.deepEqual(parry.getEmotionalState(), { anger: 20, fear: 0, mistrust: START.mistrust });
});
check('feelings settle back to the start when nothing touches them', () => {
    const parry = new Parry();
    for (let i = 0; i < 5; i++) parry.reply('Tell me about the mafia');
    for (let i = 0; i < 20; i++) parry.reply('xyzzy');
    assert.deepEqual(parry.getEmotionalState(), START);
});
check('trace() changes nothing; reply() counts turns; reset() starts over', () => {
    const parry = new Parry();
    parry.trace('Tell me about the mafia');
    assert.deepEqual(parry.getEmotionalState(), START);
    for (let i = 0; i < 10; i++) parry.reply('Hello');
    assert.equal(parry.turnCount, 10);
    assert.equal(parry.track.length, 11);
    parry.reset();
    assert.equal(parry.turnCount, 0);
    assert.deepEqual(parry.getEmotionalState(), START);
});
check('PARRY never says the same line twice in a row when he has another', () => {
    const parry = new Parry();
    let last = '';
    for (let i = 0; i < 60; i++) {
        const trace = parry.reply('Do you like horses?');
        assert.ok(trace.pools[trace.mood.name].length > 1);
        assert.notEqual(trace.response, last);
        last = trace.response;
    }
});
check('odd input gets an answer', () => {
    for (const input of ['', '   ', '\u{1F600}', '<b>hi</b>', '\u00BFC\u00F3mo est\u00E1s?', 'x'.repeat(20000), 42, null]) {
        assert.ok(new Parry().getResponse(input).length > 0);
    }
});
check('contradictory messages use the first topic in the list', () => {
    const trace = new Parry().trace("I trust you but you're with the mafia");
    assert.equal(trace.topic.name, TOPICS.find(t => t.triggers.test("I trust you but you're with the mafia")).name);
});
check('every topic has lines for every mood', () => {
    for (const topic of TOPICS) for (const mood of ['calm', 'guarded', 'hostile']) assert.ok(topic[mood].length > 0, `${topic.name}: ${mood}`);
});

check('messages about suicide or self-harm are recognized, ordinary ones are not', () => {
    for (const input of ['I want to kill myself', 'I feel suicidal', 'I want to die', "I've been thinking about ending my life"]) assert.ok(isCrisis(input), input);
    for (const input of ['Tell me about the mafia', 'My killer exam made me die laughing', 'Someone wants to kill you', 'I am sad about my exam', 'When did she die?']) assert.ok(!isCrisis(input), input);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
