
import { ElizaEngine } from '../demos/eliza/js/eliza-engine.js';
import fs from 'fs';
const rulesData = JSON.parse(fs.readFileSync('./demos/eliza/data/eliza-rules.json', 'utf8'));

const engine = new ElizaEngine();
await engine.loadRules(rulesData);

console.log('--- Testing Memory Mechanism ---');

// 1. Input that should trigger memory saving
const input1 = "My dog is fuzzy";
console.log(`User: ${input1}`);
const response1 = engine.getResponse(input1);
console.log(`Bot: ${response1.response}`);

// Check if memory was saved
if (engine.memoryStack.length === 1 && engine.memoryStack[0] === input1) {
    console.log('✓ PASS: Memory saved correctly');
} else {
    console.error('✗ FAIL: Memory not saved');
    console.error('Memory stack:', engine.memoryStack);
    process.exit(1);
}

// 2. Input that triggers fallback (and thus memory recall)
const input2 = "GibberishXYZ";
console.log(`\nUser: ${input2}`);
const response2 = engine.getResponse(input2);
console.log(`Bot: ${response2.response}`);

// Check if response came from memory
if (response2.matchInfo && response2.matchInfo.fromMemory) {
    console.log('✓ PASS: Response generated from memory');
} else {
    console.error('✗ FAIL: Response not generated from memory');
    console.log('Match Info:', response2.matchInfo);
    process.exit(1);
}

// Check if memory was consumed
if (engine.memoryStack.length === 0) {
    console.log('✓ PASS: Memory consumed from stack');
} else {
    console.error('✗ FAIL: Memory not consumed from stack');
    console.error('Memory stack:', engine.memoryStack);
    process.exit(1);
}

// 3. Verify standard fallback still works when memory is empty
const input3 = "MoreGibberish";
console.log(`\nUser: ${input3}`);
const response3 = engine.getResponse(input3);
console.log(`Bot: ${response3.response}`);

if (!response3.matchInfo.fromMemory && (response3.matchInfo.keyword === 'fallback' || response3.matchInfo.keyword === 'xnone')) {
    console.log('✓ PASS: Standard fallback used when memory empty');
} else {
    console.error('✗ FAIL: Standard fallback not used');
    process.exit(1);
}

// 4. Memories come back oldest first, through the "$" pattern's own responses
engine.reset();
const check = (ok, name, actual) => {
    console.log(`${ok ? '✓ PASS' : '✗ FAIL'}: ${name}`);
    if (!ok) { console.error('Actual:', actual); process.exit(1); }
};
const ask = text => engine.getResponse(text);

let reply = ask('My dog is fuzzy');
check(reply.matchInfo.pattern === '* my *', 'The immediate reply comes from the pattern after "$ * my *"', reply.matchInfo);
ask('My car broke');
reply = ask('zzz');
check(reply.matchInfo.memoryInput === 'My dog is fuzzy' && reply.matchInfo.pattern === '$ * my *', 'First in, first out', reply.matchInfo);
check(reply.response === 'Your dog is fuzzy.', 'Recalled reply', reply.response);
reply = ask('zzz');
check(reply.response === "Let's discuss your car broke further.", 'Second recalled reply', reply.response);

// 5. What is and is not saved
engine.reset();
ask('I am sad about my mother');
check(engine.memoryStack.length === 0, 'A family member matches an earlier pattern, so nothing is saved', engine.memoryStack);
ask('My computer is slow');
check(engine.memoryStack.length === 0, 'A higher-ranked keyword answers first, so nothing is saved', engine.memoryStack);
engine.getResponse('My dog is fuzzy', true);
check(engine.memoryStack.length === 0, 'saveOverride: nothing is saved', engine.memoryStack);
for (let i = 0; i < 30; i++) ask(`My number is ${i}`);
check(engine.memoryStack.length === 20 && engine.memoryStack[0] === 'My number is 10', 'Keeps the 20 most recent', engine.memoryStack);

// 6. A rule set whose only matching pattern is a "$" pattern still replies
await engine.loadRules({ fallbacks: ['Hm.'], rules: [{ keyword: 'cat', patterns: [{ pattern: '$ * cat *', responses: ['A cat?', 'That cat.'] }] }] });
engine.reset();
check(ask('my cat').response === 'A cat?' && ask('zzz').response === 'That cat.' && ask('zzz').response === 'Hm.', 'A lone "$" pattern answers now and later');

console.log('\nAll memory tests passed!');
