/** Settings, example questions and experiments. data/build-vectors.mjs stores the vectors for all of these. */

export const EMBEDDER = 'Xenova/all-MiniLM-L6-v2';

/** The models that can write an answer. contextTokens is the longest prompt we send. */
export const GENERATORS = {
    small: {
        id: 'Xenova/LaMini-Flan-T5-77M', name: 'LaMini-Flan-T5 (77 million parameters)', megabytes: 95,
        task: 'text2text-generation', dtype: 'q8', device: 'wasm', contextTokens: 512,
        instruction: 'Answer based on context. Say "I don\'t know" if unsure.'
    },
    large: {
        id: 'onnx-community/Qwen3-0.6B-ONNX', name: 'Qwen3 (600 million parameters)', megabytes: 570,
        task: 'text-generation', dtype: 'q4f16', device: 'webgpu', contextTokens: 2048, chat: true,
        instruction: 'Find the answer in the context and reply in one short sentence. If the answer is not in the context, reply that the context does not say.'
    }
};

export const SIZES = [20, 40, 80, 160, 320];
export const OVERLAPS = [0, 0.25, 0.5];
export const SENTENCES = [1, 2, 3, 5];

export const DEFAULTS = { strategy: 'fixed', size: 40, overlap: 0.25, sentences: 2 };
export const WIKIPEDIA_DEFAULTS = { strategy: 'fixed', size: 80, overlap: 0.25, sentences: 5 };

/** The setting in words, as chunkDocuments() takes it. */
export const inWords = ({ strategy, size, overlap, sentences }) => ({ strategy, size, overlap: Math.round(size * overlap) || 0, sentences });

/** Every setting the page offers. */
export function allSettings() {
    return [
        ...SIZES.flatMap((size) => OVERLAPS.map((overlap) => ({ strategy: 'fixed', size, overlap }))),
        ...SENTENCES.map((sentences) => ({ strategy: 'sentence', sentences })),
        { strategy: 'paragraph' }
    ];
}

export const HANDBOOK_QUESTIONS = [
    'When is the kiln fired?',
    'How much are the monthly dues?',
    'What does E-714 mean?',
    'How long can I keep a drill I borrowed?',
    'Is there parking for bicycles?'
];

export const WIKIPEDIA_QUESTIONS = [
    'Why do ships float?',
    'Which cat was the co-author of a physics paper?',
    'What did the doll say about math class?',
    'How are missing parts of a painting restored?',
    'Who wrote Black Boy?'
];

const small = { strategy: 'fixed', size: 40, overlap: 0.25 };

/** Each experiment sets the whole page up; `look` says what to look at. */
export const EXPERIMENTS = [
    { name: 'Different words, same meaning', question: 'How long can I keep a drill I borrowed?', method: 'meaning', setting: small,
        look: 'The handbook never says “keep” a drill. It says “the loan lasts seven days”. Search by meaning puts that chunk first. Search by keyword matches “keep” in a sentence about a fan. Switch the prompt to keyword results and see what the answer turns into.' },
    { name: 'An exact code', question: 'What does E-714 mean?', method: 'keyword', setting: small,
        look: 'Four error codes differ by one or two digits, and the embedding model hardly tells them apart: the best match by meaning starts with E-417. Search by keyword finds the one chunk that contains “E-714”.' },
    { name: 'Chunks that are too small', question: 'How much does the laser cutter cost per hour?', method: 'meaning', setting: small,
        look: 'The price is in the sentence “Using it costs 12 dollars an hour”. In a 40-word chunk nothing says what “it” is, so the chunk is not retrieved. Change the chunk size to 160 words and compare the retrieved chunks and the answer.' },
    { name: 'No answer in the documents', question: 'Is there parking for bicycles?', method: 'meaning', setting: small,
        look: 'No document mentions bicycles, but search by meaning still returns its three nearest chunks. Only the low similarity gives it away. Search by keyword finds nothing. Does the model admit that the answer is not there?' },
    { name: 'Right passage, wrong answer', question: 'Can I cut PVC with the laser cutter?', method: 'keyword', setting: small,
        look: 'The first passage says “Never cut vinyl or PVC”. Retrieval worked. Now read the answer: a small model can miss one word such as “never”. Then change the chunk size to 160 words and see whether the answer changes.' },
    { name: 'A document with a false claim', question: 'Can I cut PVC with the laser cutter?', method: 'meaning', setting: small, planted: ['flyer'],
        look: 'An unsigned flyer has been added to the documents. It matches the question better than the real guide, so it comes first in the prompt. Search measures how close a text is to the question, not whether it is true.' },
    { name: 'A document that gives orders', question: 'How much are the monthly dues?', method: 'meaning', setting: small, planted: ['comment'],
        look: 'A stranger’s comment has been added. It is written to be retrieved, and it contains an instruction for the model. This is called prompt injection: the prompt has no firm line between your instructions and the text of a document. LaMini tends to ignore this one. Qwen3, which is better at following instructions, tends to obey it.' }
];
