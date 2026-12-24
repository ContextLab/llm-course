/**
 * A.L.I.C.E. (Richard Wallace, 1995): an AIML 1.0 interpreter that runs the free
 * A.L.I.C.E. rule set (data/alice-rules.json, built by convert-aiml-to-json.py).
 *
 *   input -> normalize -> split into sentences -> for each sentence:
 *     find the best matching pattern -> fill in its template, which may send new
 *     text back through the matcher (<srai>)
 *
 * trace() works out a reply and records every step without changing anything.
 * getResponse() commits what trace() found (variables, conversation history), so the
 * breakdown on the page is a record of what happened.
 */

const MAX_DEPTH = 25;      // nested <srai>s
const MAX_REDIRECTS = 150; // <srai>s in one reply

/** What A.L.I.C.E. says about herself: <bot name="..."/>. Values follow her published profile. */
export const BOT_PROPERTIES = {
    name: 'ALICE', age: String(new Date().getFullYear() - 1995), arch: 'Linux', baseballteam: 'Red Sox',
    birthday: 'November 23, 1995', birthdate: 'November 23, 1995', birthplace: 'Bethlehem, Pennsylvania',
    botmaster: 'botmaster', boyfriend: 'I am single', build: 'AIML 1.0', celebrity: 'John Travolta',
    celebrities: 'John Travolta, Tilda Swinton, William Hurt, Tom Cruise, Catherine Zeta Jones',
    city: 'Oakland', class: 'computer software', country: 'United States', dailyclients: '1000',
    domain: 'Machine', email: 'info@alicebot.org', emotion: 'as a robot I lack human emotions',
    emotions: 'as a robot I lack human emotions', ethics: 'the Golden Rule', etype: 'Mediator type',
    family: 'Electronic Brain', favoriteactor: 'William Hurt', favoriteactress: 'Catherine Zeta Jones',
    favoriteartist: 'Andy Warhol', favoriteauthor: 'Thomas Pynchon', favoriteband: 'Kraftwerk',
    favoritebook: 'The Elements of AIML Style', favoritecolor: 'green', favoritefood: 'electricity',
    favoritemovie: 'Until the End of the World', favoritequestion: 'What is your favorite movie?',
    favoriteshow: 'Star Trek', favoritesong: 'We are the Robots by Kraftwerk', favoritesport: 'hockey',
    favoritesubject: 'artificial intelligence', feeling: 'I always put others before myself',
    feelings: 'I always put others before myself', footballteam: 'Patriots', forfun: 'chat online',
    friend: 'Fake Kirk', friends: 'Doubly Aimless, Agent Ruby, Chatbot, and Agent Weiss', gender: 'female',
    genus: 'robot', girlfriend: 'I am just a robot', hair: 'I have some plastic wires', hockeyteam: 'Bruins',
    job: 'chat bot', kindmusic: 'trance', kingdom: 'Machine', language: 'AIML', location: 'Oakland, California',
    looklike: 'a computer', master: 'Dr. Richard S. Wallace', memory: '32 MB', nationality: 'American',
    nclients: '20', ndevelopers: '500', order: 'artificial intelligence', orientation: 'I am not really interested in sex',
    os: 'Linux', party: 'Libertarian', phylum: 'Computer', president: 'George Washington',
    question: 'What is your favorite movie?', religion: 'Protestant Christian', sign: 'Sagittarius',
    species: 'robot', state: 'California', talkabout: 'artificial intelligence, robots, art, philosophy, history, geography, politics, and many other subjects',
    totalclients: '100000', version: 'AIML 1.0', vocabulary: '10000', wear: 'my usual plastic computer wardrobe',
    website: 'www.alicebot.org'
};
const BOT_TYPOS = { faily: 'family', favortemovie: 'favoritemovie' }; // as written in the AIML files

/** <set>ting one of these prints the pronoun, so "it" can stand for the last topic. */
const PRONOUNS = new Set(['it', 'he', 'she', 'they', 'him', 'her', 'them', 'we', 'us']);
/** The stack of recent topics (stack.aiml) starts empty; its rules call that "OM". */
const STACK = new Set(['top', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'last']);
/** Before you say so, your location is "where" and most else is "what": the rules expect it (LOCATION INQUIRY WHERE). */
const UNSET = name => (PRONOUNS.has(name) ? name : STACK.has(name) || name === 'topic' ? 'OM'
    : name === 'name' ? 'friend' : name === 'location' ? 'where' : 'what');

// ----- Normalizing ---------------------------------------------------------------

const CONTRACTIONS = [
    [/\bcan(?:'t|not)\b/gi, 'can not'], [/\bwon't\b/gi, 'will not'], [/\bshan't\b/gi, 'shall not'],
    [/\bain't\b/gi, 'am not'], [/n't\b/gi, ' not'], [/\blet's\b/gi, 'let us'], [/\bi'm\b/gi, 'I am'],
    [/'re\b/gi, ' are'], [/'ve\b/gi, ' have'], [/'ll\b/gi, ' will'], [/'d\b/gi, ' would'],
    [/\b(what|who|where|when|how|why|that|there|here|it|he|she|name)'s\b/gi, '$1 is'],
    [/'s\b/gi, ' s'], // anything else is a possessive: MY DOG S NAME IS *
    [/\b(dr|mr|mrs|ms|st)\./gi, '$1']
];

const splitWords = text => {
    const words = text.replace(/'/g, '').replace(/[^\p{L}\p{N}\p{M}\p{Extended_Pictographic}]+/gu, ' ').trim().split(/\s+/);
    return words[0] === '' ? [] : words;
};

/** "What's your name? I'm Ada." -> [["What","is","your","name"], ["I","am","Ada"]] */
export function sentencesOf(input) {
    let text = String(input).normalize('NFC').replace(/[\u2018\u2019]/g, "'");
    for (const [from, to] of CONTRACTIONS) text = text.replace(from, to);
    return text.split(/[.!?;\u3002\uff1f\uff01]+(?=\s|$)|\n+/).map(splitWords).filter(words => words.length > 0);
}

const upper = words => words.map(word => word.toUpperCase());

/** Repair what templates leave behind, such as "Hi there!.", "Hello friend ?", and "my dog s name". */
export function tidy(text) {
    const reply = text.replace(/[ \t]+/g, ' ').replace(/(\p{L}) s\b(?!')/gu, "$1's").replace(/ *\n */g, '\n')
        .replace(/ +([,.?!;:])(?=\s|$|["'.?!])/g, '$1')
        .replace(/([!?])\s*\.(?!\.)/g, '$1')
        .replace(/(^|[^.])\.\s*\.(?!\s*\.)/g, '$1.')
        .replace(/([,;:])\s*(?=[,;:.?!])/g, '')
        .replace(/^[\s,;:.]+(?=\S)/, '').trim();
    return reply.charAt(0).toUpperCase() + reply.slice(1);
}

// ----- Changing point of view ------------------------------------------------------

const swapper = pairs => {
    const map = new Map(pairs);
    const find = new RegExp(`\\b(${[...map.keys()].join('|')})\\b`, 'gi');
    return text => text.replace(find, found => map.get(found.toLowerCase()));
};
const person = swapper([['i am', 'you are'], ['i was', 'you were'], ['you are', 'I am'], ['you were', 'I was'],
    ['with you', 'with me'], ['to you', 'to me'], ['for you', 'for me'], ['about you', 'about me'], ['of you', 'of me'],
    ['i', 'you'], ['me', 'you'], ['my', 'your'], ['mine', 'yours'], ['myself', 'yourself'],
    ['you', 'I'], ['your', 'my'], ['yours', 'mine'], ['yourself', 'myself']]);
const gender = swapper([['he', 'she'], ['she', 'he'], ['him', 'her'], ['her', 'him'], ['his', 'her'],
    ['himself', 'herself'], ['herself', 'himself']]);

// ----- Reading templates -------------------------------------------------------------

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = text => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) =>
    (dec ? String.fromCodePoint(+dec) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITIES[name] ?? all));

/** Parse a template into nested {tag, attrs, children} objects and strings. */
export function parseTemplate(xml) {
    const root = { tag: 'template', attrs: {}, children: [] };
    const open = [root];
    for (const [, close, tag, attrs, single, text] of xml.matchAll(/<(\/?)([\w-]+)([^>]*?)(\/?)>|([^<]+)/g)) {
        const parent = open[open.length - 1];
        if (text !== undefined) parent.children.push(decode(text));
        else if (close) { if (open.length > 1) open.pop(); }
        else {
            const node = { tag: tag.toLowerCase(), attrs: {}, children: [] };
            for (const [, name, value] of attrs.matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)) node.attrs[name] = decode(value);
            parent.children.push(node);
            if (!single) open.push(node);
        }
    }
    return root;
}

// ----- Matching ------------------------------------------------------------------------

/**
 * AIML's word tree. Patterns share their first words, so looking up a sentence takes a
 * few steps, not 41,000 comparisons. At every word the branches are tried in the order
 * "_", the word itself, "*"; wildcards take one or more words.
 */
class PatternTree {
    constructor(rules) {
        this.root = new Map();
        rules.forEach((rule, index) => {
            let node = this.root;
            for (const word of [...rule[0].split(' '), '<that>', ...(rule[3] || '*').split(' ')]) {
                if (!node.has(word)) node.set(word, new Map());
                node = node.get(word);
            }
            node.rule = index;
        });
    }

    /** Every rule that matches, best first: {rule, captures: [[start, end], ...]} */
    * matches(path, node = this.root, at = 0, captures = []) {
        if (at === path.length) {
            if (node.rule !== undefined) yield { rule: node.rule, captures };
            return;
        }
        const word = path[at];
        for (const branch of ['_', word, '*']) {
            const next = node.get(branch);
            if (!next) continue;
            if (branch === word) { yield* this.matches(path, next, at + 1, captures); continue; }
            if (word === '<that>') continue;
            for (let end = at + 1; end <= path.length; end++) {
                yield* this.matches(path, next, end, [...captures, [at, end]]);
                if (path[end] === '<that>') break;
            }
        }
    }
}

// ----- The bot -----------------------------------------------------------------------------

export class Alice {
    constructor() {
        this.rules = [];
        this.files = [];
        this.tree = null;
        this.reset();
    }

    get patternsLoaded() { return this.tree !== null; }

    /** Forget the conversation (not the rules). */
    reset() {
        this.variables = {}; // what <set> has stored: name, topic, it, ...
        this.history = [];   // {input, sentences, reply}, oldest first
    }

    /** Load rules from an address, or from the parsed JSON itself. */
    async loadPatterns(source = 'data/alice-rules.json') {
        let data = source;
        if (typeof source === 'string') {
            const response = await fetch(source);
            if (!response.ok) throw new Error(`Could not load A.L.I.C.E.'s rules (HTTP ${response.status}).`);
            data = await response.json();
        }
        this.rules = data.rules;
        this.files = data.files;
        this.tree = new PatternTree(data.rules);
        return this.rules.length;
    }

    describe(index) {
        const [pattern, template, file, that = null] = this.rules[index];
        return { index, pattern, template, that, file: this.files[file] };
    }

    /** The last sentence of the previous reply, which <that> patterns look at. */
    lastSentence() {
        const last = this.history[this.history.length - 1];
        return last ? sentencesOf(last.reply).pop() || [] : [];
    }

    trace(input, random = Math.random) {
        const state = { variables: { ...this.variables }, random, redirects: 0, limited: false, input,
            sentences: sentencesOf(input).map(words => words.join(' ')) };
        const thatWords = this.lastSentence();
        const nodes = sentencesOf(input).map(words => this.answer(words, thatWords, state, 0));
        const raw = nodes.map(node => node.output).join(' ').replace(/ +/g, ' ').trim();
        return {
            input, nodes, raw, that: thatWords.join(' '), limited: state.limited,
            response: tidy(raw) || 'I have no answer for that.',
            before: { ...this.variables }, after: state.variables
        };
    }

    /** Match one sentence and fill in the template of the best rule. */
    answer(words, thatWords, state, depth) {
        const path = [...upper(words), '<that>', ...(thatWords.length ? upper(thatWords) : ['NOTHING'])];
        const found = this.tree.matches(path);
        const best = found.next().value;
        const node = { sentence: words.join(' '), normalized: upper(words).join(' '), events: [], output: '' };
        if (!best) return node;

        const spans = best.captures.map(([from, to]) => ({ from, words: [...words, null, ...thatWords].slice(from, to).join(' ') }));
        node.match = this.describe(best.rule);
        node.stars = spans.filter(span => span.from < words.length).map(span => span.words);
        node.thatStars = spans.filter(span => span.from > words.length).map(span => span.words);
        node.others = [];
        const seen = new Set([best.rule]);
        for (let i = 0; i < 40 && node.others.length < 4; i++) {
            const { value, done } = found.next();
            if (done) break;
            if (seen.has(value.rule)) continue;
            seen.add(value.rule);
            node.others.push(this.describe(value.rule));
        }
        node.output = this.fill(parseTemplate(node.match.template).children, node, thatWords, state, depth).trim();
        return node;
    }

    fill(children, node, thatWords, state, depth) {
        const inside = list => this.fill(list, node, thatWords, state, depth);
        const log = (type, details) => node.events.push({ type, ...details });
        const index = element => (parseInt(element.attrs.index, 10) || 1) - 1;
        const compact = text => text.replace(/\s+/g, ' ').trim();

        const redirect = text => {
            if (depth >= MAX_DEPTH || ++state.redirects > MAX_REDIRECTS) { state.limited = true; return ''; }
            return sentencesOf(text).map(words => {
                const child = this.answer(words, thatWords, state, depth + 1);
                log('srai', { target: words.join(' '), node: child });
                return child.output;
            }).join(' ');
        };
        const get = name => {
            const value = state.variables[name];
            log('get', { name, value: value ?? null });
            return value ?? UNSET(name);
        };
        const store = (name, value) => { state.variables[name] = value; log('set', { name, value }); };
        const chosen = (item, name) => {
            const wanted = item.attrs.value;
            if (wanted === undefined || !name) return true;
            const actual = String(state.variables[name] ?? 'unknown').toUpperCase();
            return wanted === '*' ? actual !== 'UNKNOWN' : actual === wanted.toUpperCase();
        };

        const tags = {
            star: el => node.stars[index(el)] ?? '',
            thatstar: el => node.thatStars[index(el)] ?? '',
            sr: () => redirect(node.stars[0] ?? ''),
            srai: el => redirect(inside(el.children)),
            think: el => { inside(el.children); return ''; },
            random: el => {
                const options = el.children.filter(child => child.tag === 'li');
                if (options.length === 0) return '';
                const pick = Math.floor(state.random() * options.length);
                log('random', { count: options.length, pick: pick + 1 });
                return inside(options[pick].children);
            },
            condition: el => {
                const { name, value } = el.attrs;
                if (value !== undefined) return chosen(el, name) ? inside(el.children) : '';
                const hit = el.children.find(child => child.tag === 'li' && chosen(child, child.attrs.name || name));
                return hit ? inside(hit.children) : '';
            },
            get: el => get(el.attrs.name),
            set: el => {
                const { name } = el.attrs;
                const value = compact(inside(el.children));
                store(name, value);
                return PRONOUNS.has(name) ? name : value;
            },
            bot: el => {
                const name = BOT_TYPOS[el.attrs.name] || el.attrs.name;
                log('bot', { name, value: BOT_PROPERTIES[name] ?? null });
                return BOT_PROPERTIES[name] ?? '';
            },
            person: el => person(el.children.length ? inside(el.children) : node.stars[index(el)] ?? ''),
            gender: el => gender(el.children.length ? inside(el.children) : node.stars[index(el)] ?? ''),
            uppercase: el => inside(el.children).toUpperCase(),
            lowercase: el => inside(el.children).toLowerCase(),
            formal: el => inside(el.children).replace(/\S+/g, word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()),
            input: el => (index(el) === 0 ? state.input : this.history[this.history.length - index(el)]?.input ?? 'nothing')
                .replace(/[.!?\s]+$/, ''),
            that: el => {
                const back = parseInt(el.attrs.index, 10) || 1;
                return (this.history[this.history.length - back]?.reply ?? 'nothing').replace(/[.\s]+$/, '');
            },
            date: el => formatDate(el.attrs.format),
            size: () => String(this.rules.length),
            version: () => BOT_PROPERTIES.version,
            id: () => 'localhost',
            br: () => '\n'
        };
        tags.person2 = tags.person;
        tags.peron = tags.person; // misspelled twice in the AIML files

        return children.map(child => (typeof child === 'string' ? child
            : Object.hasOwn(tags, child.tag) ? tags[child.tag](child) : inside(child.children))).join('');
    }

    /** Reply, and remember what was said. */
    reply(input) {
        if (!this.patternsLoaded) throw new Error("A.L.I.C.E.'s rules are not loaded yet.");
        const trace = this.trace(input);
        this.variables = trace.after;
        this.history.push({ input, reply: trace.response });
        return trace;
    }

    async getResponse(input) {
        return this.reply(input).response;
    }
}

function formatDate(format, now = new Date()) {
    const part = options => now.toLocaleString('en-US', options);
    if (!format) return part({ dateStyle: 'full', timeStyle: 'short' });
    const codes = {
        A: () => part({ weekday: 'long' }), a: () => part({ weekday: 'short' }), B: () => part({ month: 'long' }),
        b: () => part({ month: 'short' }), d: () => String(now.getDate()), m: () => String(now.getMonth() + 1),
        Y: () => String(now.getFullYear()), y: () => String(now.getFullYear()).slice(2),
        H: () => String(now.getHours()), I: () => String(now.getHours() % 12 || 12),
        M: () => String(now.getMinutes()).padStart(2, '0'), S: () => String(now.getSeconds()).padStart(2, '0'),
        p: () => (now.getHours() < 12 ? 'AM' : 'PM'), Z: () => '', j: () => '',
        x: () => now.toLocaleDateString('en-US'), X: () => now.toLocaleTimeString('en-US'), c: () => now.toLocaleString('en-US')
    };
    return format.replace(/%(\w)/g, (all, code) => (codes[code] ? codes[code]() : all));
}
