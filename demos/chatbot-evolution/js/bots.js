/** What the page says about each chatbot. */

export const BOTS = [
    {
        id: 'eliza', name: 'ELIZA', year: 1966, kind: 'Hand-written rules',
        who: 'Joseph Weizenbaum, MIT',
        about: 'ELIZA plays a therapist. It looks for keywords, cuts up your sentence, and hands the pieces back as a question. This is the same engine and the same rules as in the ELIZA demo.',
        greeting: 'How do you do. Please tell me your problem.',
        breakdown: 'Rule Breakdown',
        examples: ['My exam is hard', 'Xyzzy', 'My mother never listens to me', 'I think computers are fascinating', 'Everybody hates me'],
        exampleHint: 'Try "My exam is hard" and then "Xyzzy" twice: nothing matches Xyzzy, so where does the first reply come from?',
        table: { source: 'Rules written by one person', memory: 'Sentences with "my" in them, to bring up later', picks: 'The next template in a fixed list' }
    },
    {
        id: 'parry', name: 'PARRY', year: 1972, kind: 'Rules plus feelings',
        who: 'Kenneth Colby, Stanford',
        about: 'Colby, a psychiatrist, wrote PARRY to test a theory of paranoia. PARRY plays one fictional man: he bet on horses, fought with a bookie, and believes the mob is after him. Psychiatrists who read transcripts could not reliably tell PARRY from real patients.',
        note: 'This is a small reconstruction, not Colby\'s program: the topics, numbers, and most lines were written for this demo. Lines marked 1972 are PARRY\'s own words. PARRY is a program playing a character. He is not a picture of people who live with schizophrenia.',
        greeting: 'Hello.',
        breakdown: 'Rule Breakdown',
        examples: ['Do you like horses?', 'Tell me about the mafia', 'Should I call the police?', 'Can I trust you?', "I'm sorry", 'What happened with the bookie?', 'Nice weather today'],
        exampleHint: 'Ask about horses, then the mafia, then horses again.',
        table: { source: 'Rules written by a small team', memory: 'Three feelings: anger, fear, and mistrust', picks: 'A line from the set that fits his mood' }
    },
    {
        id: 'alice', name: 'A.L.I.C.E.', year: 1995, kind: 'Rules at scale',
        who: 'Richard Wallace and volunteers',
        about: 'A.L.I.C.E. scales ELIZA\'s idea up to tens of thousands of rules, written in AIML, an XML language that Wallace designed. She won the Loebner Prize, a yearly Turing-test contest, in 2000, 2001, and 2004.',
        note: 'These are the original rules from the A.L.I.C.E. A.I. Foundation, free software under the GNU General Public License. Their facts, opinions, and jokes date from the 1990s and 2000s, and some are crude or out of date. This demo leaves out a few offensive answers.',
        greeting: 'Hi there!',
        breakdown: 'AIML Breakdown',
        examples: ['Hello, how are you today?', "What's your name?", 'My name is Ada', 'What is my name?', 'Tell me a joke', 'What?', 'What is the capital of France?', 'How are you different from ELIZA?', 'asdf qwerty'],
        exampleHint: 'Try "Tell me a joke" and then "What?": some rules look at what she said last.',
        table: { source: 'Rules written by Wallace and hundreds of volunteers', memory: 'Named variables, such as your name and the topic, and her last sentence', picks: 'The best matching rule; at random where a rule lists several answers' }
    },
    {
        id: 'blenderbot', name: 'BlenderBot', year: 2020, kind: 'Learned from conversations', neural: true,
        who: 'Facebook AI Research',
        about: 'Nobody wrote BlenderBot\'s answers. A neural network learned them from online discussions and from conversations that people wrote for training. An encoder reads the conversation; a decoder writes the reply one token at a time.',
        note: 'It chats smoothly, and it makes things up: a job, a pet, a fact. It was trained to sound like a person, not to be right.',
        greeting: null,
        breakdown: 'Word by word',
        examples: ['Hello, how are you today?', 'What is the capital of France?', 'Do you have any pets?', 'Are you a real person?', 'Tell me about the mafia'],
        exampleHint: 'Ask it about itself. Where do its answers come from?',
        table: { source: '90 million numbers learned from conversations', memory: 'The last three messages, read again every time', picks: 'The most probable next token, again and again' },
        facts: [['Released', '2020'], ['Parameters', '90 million (the smallest BlenderBot; the largest had 9.4 billion)'], ['Design', 'Transformer: an encoder with 8 layers and a decoder with 8 layers'],
            ['Learned from', 'Reddit discussions, then conversations written to be engaging, knowledgeable, and empathetic'], ['Vocabulary', '54,944 tokens, all lowercase'],
            ['In this demo', 'The last three messages, 8-bit weights, on your processor (CPU), always taking the most probable token after making repeated words less likely']]
    },
    {
        id: 'smollm', name: 'SmolLM2', year: 2024, kind: 'Language model with instructions', neural: true,
        who: 'Hugging Face',
        about: 'SmolLM2 is built like today\'s large chatbots. It first learned to predict the next token in trillions of tokens of text, then was trained further to follow instructions. It has one part, a decoder: your message and its answer are one long text that it keeps extending.',
        note: 'This is the smallest version, with 135 million parameters. Its answers are fluent and often wrong.',
        greeting: null,
        breakdown: 'Word by word',
        examples: ['Hello, how are you today?', 'What is the capital of France?', 'Write one sentence about snow', 'My name is Ada', 'What is my name?', 'Are you a real person?'],
        exampleHint: 'Open "What the model read" to see that your chat is only text with markers in it.',
        table: { source: '135 million numbers learned from trillions of tokens of text, then from examples of helpful answers', memory: 'The whole conversation, read again every time, until it gets too long', picks: 'The most probable next token, again and again' },
        facts: [['Released', '2024'], ['Parameters', '135 million'], ['Design', 'Transformer: a decoder with 30 layers and 9 attention heads'],
            ['Learned from', 'About 2 trillion tokens of web pages and code, then examples of instructions and answers'], ['Vocabulary', '49,152 tokens'],
            ['In this demo', 'Up to 500 tokens of conversation (250 on a CPU), 4-bit weights on a graphics card (GPU) or 8-bit on the processor (CPU), always taking the most probable token after making repeated words less likely']]
    }
];

/** The rule-based bots answer some messages with jokes or threats, so the page steps in and sends nothing. */
export { isCrisis } from '../../shared/js/crisis.js';
