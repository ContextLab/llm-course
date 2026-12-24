/**
 * The example searches, the labeled queries and the query pairs. Their vectors are in
 * query-vectors.json; after changing a text here, run scripts/build-query-vectors.mjs.
 */

export const PRESETS = [
    { group: 'Meaning finds it', queries: ['shipwreck', 'youngsters reciting difficult letters', 'Which company is developing flying cars?'] },
    { group: 'Exact words find it', queries: ['station code TVR', 'imaginary country invented by a slip of the tongue', 'ISO 21500'] },
    { group: 'Nothing to find', queries: ['how to reset a wifi password', 'asdf qwer'] }
];

export const TYPES = {
    exact: 'Names and codes',
    words: 'Described, some words in common',
    nowords: 'Described, no word in common',
    topic: 'Topics with several articles',
    question: 'Questions',
    none: 'No article answers these'
};

/**
 * Relevance labels, by Wikipedia page id. An article is relevant when it answers the query or when
 * its subject is what the query names. How they were made is explained on the page.
 */
export const LABELED = [
    { type: 'exact', query: 'FN 509', relevant: ['63367854'] }, // FN 509
    { type: 'exact', query: 'ISO 21500', relevant: ['42220484'] }, // ISO 21500
    { type: 'exact', query: 'WASP-19', relevant: ['25385572'] }, // WASP-19
    { type: 'exact', query: 'Cray Y-MP', relevant: ['855164'] }, // Cray Y-MP
    { type: 'exact', query: 'station code TVR', relevant: ['39954430'] }, // Thiruvarur Junction railway station
    { type: 'exact', query: 'HD 79498', relevant: ['36728974'] }, // HD 79498
    { type: 'words', query: 'keeping food cool without electricity', relevant: ['4168346'] }, // Pot-in-pot refrigerator
    { type: 'words', query: 'watching movies from your car', relevant: ['310594'] }, // Drive-in theater
    { type: 'words', query: 'imaginary country invented by a slip of the tongue', relevant: ['52844966'] }, // San Escobar
    { type: 'words', query: 'sideways curve of the spine and how doctors correct it', relevant: ['51305509'] }, // Management of scoliosis
    { type: 'words', query: 'counting past ten on your hands', relevant: ['2266631'] }, // Finger binary
    { type: 'words', query: 'blaze in the undersea rail link between England and France', relevant: ['846780'] }, // 1996 Channel Tunnel fire
    // Written for articles drawn at random, before any result was seen. No word is in the article (a test checks this).
    { type: 'nowords', query: 'wiring funds overseas informally', relevant: ['14132'] }, // Hawala
    { type: 'nowords', query: 'decades-long Scandinavian wellness survey', relevant: ['33526284'] }, // The Trøndelag Health Study
    { type: 'nowords', query: 'cliff where backpackers pose', relevant: ['36092922'] }, // McAfee Knob
    { type: 'nowords', query: 'inking permanent pictures, Victorian pioneer', relevant: ['51262673'] }, // Sutherland Macdonald
    { type: 'nowords', query: 'youngsters reciting difficult letters', relevant: ['42916919'] }, // 62nd Scripps National Spelling Bee
    { type: 'nowords', query: 'posh crisps marketed through exotic travel', relevant: ['9462628'] }, // Phileas Fogg snacks
    { type: 'topic', query: 'shipwreck', relevant: ['19555270', '27716624', '55376117', '63305832', '3701396', '8073514', '5086812', '64231036', '14273', '26587450', '11126210', '15894682'] }, // List of shipwrecks in 1992; Odyssey (tanker); Vittoria (ship); Japanese survey ship Hakuyo Maru (1929); HMY Mary; Edith Haisman; Japanese destroyer Niizuki; HMS Speedy (1918); HMS Dunraven; SS Letchworth (1942); USS Swallow (AM-65); USCGC Sebago (1930)
    { type: 'topic', query: 'earthquakes', relevant: ['68625914', '67541261', '31160949'] }, // 2021 Davao Oriental earthquake; 1894 Shōnai earthquake; Global Disaster Alert and Coordination System
    { type: 'topic', query: 'frog species', relevant: ['33204439', '12406745', '12367692', '12387313'] }, // Pulchrana grandocula; Quasipaa exilispinosa; Hyloxalus ruizi; Yunganastes mercedesae
    { type: 'topic', query: 'horror movies', relevant: ['38922803', '5158792', '7742723', '26738341', '39723708', '56260431'] }, // Chhayamoy; Def by Temptation; Cold Prey; Kill Theory; Hellhounds (film); 1996 Fangoria Chainsaw Awards
    { type: 'topic', query: 'steam locomotives', relevant: ['68552079', '66648553', '49200589', '160759'] }, // NS 1700 (steamlocomotive); Est 0.1 to 0.120; GCR Class 8F; Timothy Hackworth
    { type: 'topic', query: 'spiders', relevant: ['5826469', '50408588', '12971639'] }, // Naphrys; Pahanga; Segestria senoculata
    { type: 'question', query: 'Who built early steam locomotives?', relevant: ['160759'] }, // Timothy Hackworth
    { type: 'question', query: 'Which banknote is worth the most euros?', relevant: ['25645761'] }, // 500 euro note
    { type: 'question', query: 'Which company is developing flying cars?', relevant: ['53879605'] }, // Kitty Hawk Corporation
    { type: 'question', query: 'Where do women stay during their period?', relevant: ['59629780'] }, // Menstruation hut
    { type: 'question', query: 'What infection does a rash after a tick bite point to?', relevant: ['4373343'] }, // Erythema migrans
    { type: 'question', query: 'Which novel has a man who can talk to cats?', relevant: ['1769858'] }, // Kafka on the Shore
    { type: 'none', query: 'how to reset a wifi password', relevant: [] },
    { type: 'none', query: 'chocolate chip cookie recipe', relevant: [] },
    { type: 'none', query: 'cheap flights to Tokyo next weekend', relevant: [] },
    { type: 'none', query: 'bitcoin price prediction', relevant: [] }
];

/** Two requests that mean different things in nearly the same words. */
export const PAIRS = [
    { name: 'Word order', a: 'Greece invaded Turkey', b: 'Turkey invaded Greece' },
    { name: 'Not', a: 'animals that live in water', b: 'animals that do not live in water' },
    { name: 'Numbers', a: 'a football club founded in 1905', b: 'a football club founded in 1950' }
];

export const ALL_QUERIES = [...new Set([
    ...PRESETS.flatMap((p) => p.queries), ...LABELED.map((q) => q.query), ...PAIRS.flatMap((p) => [p.a, p.b])
])];
