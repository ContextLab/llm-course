/**
 * Texts to try. Each `notice` was checked against the real tokenizers;
 * tests/test-tokenization.mjs fails if one of these claims stops being true.
 */
export const EXAMPLES = [
    {
        key: 'words', label: 'Common and rare words',
        text: "The unhappiest researchers couldn't preprocess data!",
        notice: 'Frequent words such as “researchers” stay whole. The rare “unhappiest” is cut up, and the cuts differ: each tokenizer learned its pieces from different text, with a different rule. The pieces are frequent strings, not always meaningful parts (“unh”, “pies”).'
    },
    {
        key: 'strawberry', label: 'Letters in “strawberry”',
        text: 'How many times does the letter r appear in strawberry?',
        view: 'ids',
        stay: true, // the note asks for an edit, so it stays while the text is edited
        notice: 'This is all a model receives: numbers. In each list “strawberry” is a single number, and nothing about that number says it contains three r’s. A model has to pick up spellings from other text, which is one reason that counting letters is hard. Now delete everything but “strawberry”: without the space in front, the GPT models and Qwen3 need three tokens.'
    },
    {
        key: 'numbers', label: 'Numbers',
        text: '12345 + 67890 = 80235, and pi is 3.14159265.',
        notice: 'GPT-2 cuts 12345 into 123 and 45, but 67890 into 6, 78 and 90, so digits that belong in the same column end up in different places. That makes arithmetic harder to learn. Add GPT-4o (groups of up to three digits) and Qwen3 (always one digit per token): newer tokenizers follow a fixed rule, at the price of more tokens.'
    },
    {
        key: 'code', label: 'Code',
        text: "def greet(name):\n    if name:\n        print('Hello, ' + name)",
        notice: 'GPT-2 was built for web text and spends a token on every space of the indentation. Add GPT-4o or Qwen3 to see a whole run of spaces become one token. BERT and T5 throw the line breaks and indentation away, so the code cannot be rebuilt.'
    },
    {
        key: 'emoji', label: 'Emoji',
        text: 'I love pizza 🍕 and coffee ☕! 👩‍🔬',
        notice: 'A computer stores 🍕 as four bytes. GPT-2 has a token for every byte, so it can spell any emoji out of several tokens. BERT and T5 have no entry for these emoji and no way to spell them: the model only learns that something unknown was there.'
    },
    {
        key: 'chinese', label: 'Chinese',
        text: '这是中文。',
        notice: 'GPT-2 cuts some characters into pieces that are not even whole characters. BERT and T5 lose characters that they never learned. Add GPT-4o or Qwen3, which learned from much more Chinese text: “这是” (this is) and “中文” (Chinese) are single tokens.'
    },
    {
        key: 'long', label: 'Very long words',
        text: 'antidisestablishmentarianism supercalifragilisticexpialidocious',
        notice: 'No tokenizer has these words in its vocabulary, yet none of them fails. A tokenizer that only knew whole words would have to give up here. Look for pieces that mean something (“anti”, “ism”) and pieces that do not (“idis”, “xp”).'
    },
    {
        key: 'spelling', label: 'Capitals and typos',
        text: 'tokenization Tokenization TOKENIZATION tokenizashun',
        notice: 'To GPT-2 these are four different sequences, and the word in capitals and the misspelled one cost twice as many tokens. BERT (this version) turns everything into lowercase first, so the first three are identical to it.'
    }
];

/** Article 1 of the Universal Declaration of Human Rights, in the UN's translations. */
export const LANGUAGES = [
    ['English', 'en', 'All human beings are born free and equal in dignity and rights. They are endowed with reason and conscience and should act towards one another in a spirit of brotherhood.'],
    ['Spanish', 'es', 'Todos los seres humanos nacen libres e iguales en dignidad y derechos y, dotados como están de razón y conciencia, deben comportarse fraternalmente los unos con los otros.'],
    ['Swahili', 'sw', 'Watu wote wamezaliwa huru, hadhi na haki zao ni sawa. Wote wamejaliwa akili na dhamiri, hivyo yapasa watendeane kindugu.'],
    ['Russian', 'ru', 'Все люди рождаются свободными и равными в своем достоинстве и правах. Они наделены разумом и совестью и должны поступать в отношении друг друга в духе братства.'],
    ['Chinese', 'zh', '人人生而自由，在尊严和权利上一律平等。他们赋有理性和良心，并应以兄弟关系的精神相对待。'],
    ['Japanese', 'ja', 'すべての人間は、生まれながらにして自由であり、かつ、尊厳と権利とについて平等である。人間は、理性と良心とを授けられており、互いに同胞の精神をもって行動しなければならない。'],
    ['Korean', 'ko', '모든 인간은 태어날 때부터 자유로우며 그 존엄과 권리에 있어 동등하다. 인간은 천부적으로 이성과 양심을 부여받았으며 서로 형제애의 정신으로 행동하여야 한다.'],
    ['Arabic', 'ar', 'يولد جميع الناس أحراراً ومتساوين في الكرامة والحقوق. وهم قد وهبوا العقل والوجدان وعليهم أن يعاملوا بعضهم بعضاً بروح الإخاء.'],
    ['Hindi', 'hi', 'सभी मनुष्यों को गौरव और अधिकारों के मामले में जन्मजात स्वतन्त्रता और समानता प्राप्त है। उन्हें बुद्धि और अन्तरात्मा की देन प्राप्त है और परस्पर उन्हें भाईचारे के भाव से बर्ताव करना चाहिए।'],
    ['Thai', 'th', 'มนุษย์ทั้งหลายเกิดมามีอิสระและเสมอภาคกันในเกียรติศักดิ์และสิทธิ ต่างมีเหตุผลและมโนธรรม และควรปฏิบัติต่อกันด้วยเจตนารมณ์แห่งภราดรภาพ']
].map(([label, lang, text]) => ({ label, lang, text }));

export const KINDS = [
    ['Everyday English', 'The bus was late again this morning, so we walked to school and talked about what to cook for dinner on Friday.'],
    ['Specialist English', 'Hippocampal pyramidal neurons exhibit heterosynaptic plasticity following optogenetic depolarization of entorhinal afferents.'],
    ['Numbers', '14159 26535 89793 23846 26433 83279 50288 41971 69399 37510 58209 74944 59230 78164 06286 20899'],
    ['Python code', "for i in range(10):\n    if i % 2 == 0:\n        total += values[i]\n    else:\n        print(f'skipped {i}')"],
    ['Web address', 'https://www.example.com/search?q=tokenization&lang=en&page=2&sort=date_desc&utm_source=newsletter#results'],
    ['Emoji', '😀🎉🚀🌍🍕🐙🧠📚🎻🦉🌶🧬🪐🛼🫠']
].map(([label, text]) => ({ label, text }));

const repeat = (counts) => counts.map(([word, n]) => Array(n).fill(word).join(' ')).join(' ');

/** Training texts, each with a word to try afterwards. */
export const TRAINING = [
    { label: 'low, lower, newest, widest', word: 'lowest', text: repeat([['low', 5], ['lower', 2], ['newest', 6], ['widest', 3]]) },
    { label: 'The lecture’s word list', word: 'lowest', text: 'low low low lower lower newest newest newest newest widest' },
    { label: 'Rhymes', word: 'chat', text: 'The cat sat on the mat while the rat ran past the hat. That cat sat and sat, and that rat ran and ran.' },
    { label: '-ing and -tion', word: 'motioning', text: 'Reading and writing and talking and thinking are actions. Attention to one action or relation, and the relation of motion to emotion, keeps the reading and the thinking moving.' }
];

export const ENCODING = [
    { label: 'unhappiness', text: 'unhappiness' },
    { label: 'strawberry, with and without a space', text: 'strawberry strawberry' },
    { label: 'the slide’s sentence', text: "I'm learning about tokenization!" },
    { label: 'an emoji', text: 'pizza 🍕' },
    { label: 'a made-up word', text: 'flibbertigibbeting' }
];
