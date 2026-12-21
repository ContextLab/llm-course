/**
 * A small neural part-of-speech tagger and dependency parser that runs in the browser.
 *
 * shonenash/electra-small-tagger-parser: ELECTRA-small (a transformer like BERT,
 * 14 million parameters) trained to reproduce spaCy's en_core_web_sm. One network
 * outputs Penn tags and scores for every possible head of every word; a second,
 * tiny one names the relation between a word and its head.
 *
 * `lib` is Transformers.js, passed in so that this also runs in Node.
 */

export const PARSER_MODEL = 'shonenash/electra-small-tagger-parser';
// Pinned: a change to the repository cannot change what the class sees.
const REVISION = '56da4cd41f1ad5f5fc5b5b24dd29f859202ec459';
/** The model's own tokenizer sits in a subfolder Transformers.js cannot read; this is the same vocabulary. */
export const PARSER_TOKENIZER = 'Xenova/bert-base-uncased';

const TAGS = ['$', "''", ',', '-LRB-', '-RRB-', '.', ':', 'ADD', 'AFX', 'CC', 'CD', 'DT', 'EX', 'FW', 'HYPH', 'IN', 'JJ', 'JJR', 'JJS',
    'LS', 'MD', 'NFP', 'NN', 'NNP', 'NNPS', 'NNS', 'PDT', 'POS', 'PRP', 'PRP$', 'RB', 'RBR', 'RBS', 'RP', 'SYM', 'TO', 'UH', 'VB', 'VBD',
    'VBG', 'VBN', 'VBP', 'VBZ', 'WDT', 'WP', 'WP$', 'WRB', 'XX', '``'];
const LABELS = ['ROOT', 'acl', 'acomp', 'advcl', 'advmod', 'agent', 'amod', 'appos', 'attr', 'aux', 'auxpass', 'case', 'cc', 'ccomp',
    'compound', 'conj', 'csubj', 'csubjpass', 'dative', 'dep', 'det', 'dobj', 'expl', 'intj', 'mark', 'meta', 'neg', 'nmod', 'npadvmod',
    'nsubj', 'nsubjpass', 'nummod', 'oprd', 'parataxis', 'pcomp', 'pobj', 'poss', 'preconj', 'predet', 'prep', 'prt', 'punct', 'quantmod',
    'relcl', 'xcomp'];

const UNKNOWN = 100, CLS = 101, SEP = 102;
const MAX_PIECES = 500;        // the network reads at most 512 word pieces
const MAX_PIECES_PER_WORD = 20;

/**
 * The network lowercases its input, so it takes each word's capitalization as a separate input.
 * These are the codes it was trained with: shape_of in util/prepare_data.py of the author's
 * repository, https://github.com/ShonenAsh/text-analyzer. As in Python's str.istitle, a capital
 * may only start a run of letters: "Dartmouth" and "O'Brien" are titles, "iPhone" is not.
 */
export function wordShape(word) {
    const TITLE = 0, UPPER = 1, LOWER = 2, DIGITS = 3, OTHER = 4;
    if (/^\p{Nd}+$/u.test(word)) return DIGITS;
    const lower = /\p{Ll}/u.test(word), upper = /\p{Lu}/u.test(word);
    if (upper && !lower) return UPPER;
    if (lower && !upper) return LOWER;
    if (upper && !/[\p{Lu}\p{Ll}]\p{Lu}|(?<![\p{Lu}\p{Ll}])\p{Ll}/u.test(word)) return TITLE;
    return OTHER;
}

export function softmax(scores) {
    let max = -Infinity;
    for (const s of scores) if (s > max) max = s;
    const exps = Array.from(scores, (s) => Math.exp(s - max));
    const sum = exps.reduce((a, b) => a + b, 0);
    return exps.map((e) => e / sum);
}

const argmax = (values, from = 0) => {
    let best = from;
    for (let i = from + 1; i < values.length; i++) if (values[i] > values[best]) best = i;
    return best;
};

/**
 * Best tree over the words (Chu-Liu/Edmonds), with exactly one word attached to the root.
 * @param {number[][]} scores scores[d][h] for dependent d and head h; index 0 is the root
 * @returns {number[]} heads, heads[0] = -1
 */
export function bestTree(scores) {
    const n = scores.length;
    // A large penalty on every root arc makes the best tree use only one of them.
    const penalized = scores.map((row) => row.map((s, h) => (h === 0 ? s - 1e6 : s)));
    return edmonds(penalized, n);
}

function edmonds(scores, n) {
    const heads = Array(n).fill(-1);
    for (let d = 1; d < n; d++) {
        for (let h = 0; h < n; h++) {
            if (h !== d && scores[d][h] > -Infinity && (heads[d] < 0 || scores[d][h] > scores[d][heads[d]])) heads[d] = h;
        }
    }
    const cycle = findCycle(heads);
    if (!cycle) return heads;

    // Contract the cycle to one node (the last index), solve the smaller problem, expand again.
    const inCycle = new Set(cycle);
    const rest = heads.map((_, i) => i).filter((i) => !inCycle.has(i));
    const c = rest.length;
    const smaller = Array.from({ length: c + 1 }, () => Array(c + 1).fill(-Infinity));
    const enter = [], leave = [];
    rest.forEach((d, i) => {
        rest.forEach((h, j) => { if (i !== j) smaller[i][j] = scores[d][h]; });
        for (const h of cycle) if (scores[d][h] > smaller[i][c]) { smaller[i][c] = scores[d][h]; leave[i] = h; }
        for (const k of cycle) {
            const gain = scores[k][d] - scores[k][heads[k]];
            if (gain > smaller[c][i]) { smaller[c][i] = gain; enter[i] = k; }
        }
    });
    const solved = edmonds(smaller, c + 1);
    const result = [...heads];
    rest.forEach((d, i) => { if (i > 0) result[d] = solved[i] === c ? leave[i] : rest[solved[i]]; });
    result[enter[solved[c]]] = rest[solved[c]];
    return result;
}

function findCycle(heads) {
    const state = Array(heads.length).fill(0);
    for (let start = 1; start < heads.length; start++) {
        const path = [];
        let node = start;
        while (node > 0 && state[node] === 0) { state[node] = 1; path.push(node); node = heads[node]; }
        if (node > 0 && state[node] === 1) return path.slice(path.indexOf(node));
        path.forEach((i) => { state[i] = 2; });
    }
    return null;
}

/**
 * Load the two networks. Transformers.js options such as progress_callback pass through.
 * With a progress_callback the library also looks for config.json and an onnx/ folder, which this
 * repository lacks, so the console shows a few harmless 404s.
 */
export async function loadParserModels(lib, options = {}) {
    // The files are already compressed to 8 bits; the CPU runs them in milliseconds, so no GPU is needed.
    const load = (file) => lib.PreTrainedModel.from_pretrained(PARSER_MODEL, {
        config: { model_type: 'custom' }, revision: REVISION, subfolder: '', model_file_name: file, dtype: 'fp32', device: 'wasm', ...options
    });
    // Together, so that download progress covers both files from the start.
    const results = await Promise.allSettled([load('parser.uint8'), load('bilinear')]);
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) {
        await Promise.all(results.map((r) => r.value?.dispose())); // a retry loads both again, from the browser's cache
        throw failed.reason;
    }
    const [network, labeler] = results.map((r) => r.value);
    return { network, labeler };
}

export class NeuralParser {
    constructor(lib, tokenizer, { network, labeler }) {
        Object.assign(this, { lib, tokenizer, network, labeler, cache: new Map() });
    }

    pieces(word) {
        const ids = this.tokenizer.encode(word, { add_special_tokens: false }).slice(0, MAX_PIECES_PER_WORD);
        return ids.length ? ids : [UNKNOWN];
    }

    /**
     * Tag and parse one sentence.
     * @param {string[]} words
     * @returns {Promise<{tags: {tag: string, p: number}[], head: number, headP: number, relation: string}[]>}
     *   head is the index of the head word, or -1 for the root; tags are sorted by probability
     */
    async parse(words) {
        const key = words.join(' ');
        if (this.cache.has(key)) return this.cache.get(key);
        const result = [];
        let batch = [], size = 0;
        const flush = async () => {
            const base = result.length;
            for (const word of await this.run(batch)) result.push({ ...word, head: word.head < 0 ? -1 : word.head + base });
            batch = []; size = 0;
        };
        for (const word of words) {
            const pieces = this.pieces(word);
            if (size + pieces.length > MAX_PIECES) await flush(); // absurdly long "sentence": parse it in parts
            batch.push({ word, pieces });
            size += pieces.length;
        }
        if (batch.length) await flush();
        if (this.cache.size > 300) this.cache.clear();
        this.cache.set(key, result);
        return result;
    }

    async run(batch) {
        const { Tensor } = this.lib;
        const ids = [CLS], first = [];
        for (const { pieces } of batch) { first.push(ids.length); ids.push(...pieces); }
        ids.push(SEP);
        const row = (values) => new Tensor('int64', BigInt64Array.from(values, BigInt), [1, values.length]);
        const out = await this.network({
            input_ids: row(ids), attention_mask: row(ids.map(() => 1)), word_index: row([0, ...first]), shapes: row(batch.map((b) => wordShape(b.word)))
        });

        const n = batch.length, size = n + 1;
        const arcs = out.attended_arcs.data;
        const headP = Array.from({ length: size }, (_, d) => softmax(arcs.slice(d * size, (d + 1) * size).map((s, h) => (h === d ? -1e9 : s))));
        const heads = bestTree(headP.map((row) => row.map((p) => Math.log(p + 1e-12))));

        const width = out.head_tag.dims[2];
        const headVectors = new Float32Array(n * width), depVectors = new Float32Array(n * width);
        for (let i = 0; i < n; i++) {
            const h = heads[i + 1], d = i + 1;
            headVectors.set(out.head_tag.data.subarray(h * width, (h + 1) * width), i * width);
            depVectors.set(out.dept_tag.data.subarray(d * width, (d + 1) * width), i * width);
        }
        const { scores } = await this.labeler({
            head: new Tensor('float32', headVectors, [n, width]), dep: new Tensor('float32', depVectors, [n, width])
        });

        return batch.map((_, i) => {
            const probabilities = softmax(out.pos_logits.data.slice(i * TAGS.length, (i + 1) * TAGS.length));
            const labelScores = scores.data.slice(i * LABELS.length, (i + 1) * LABELS.length);
            const head = heads[i + 1] - 1;
            return {
                tags: probabilities.map((p, t) => ({ tag: TAGS[t], p })).sort((a, b) => b.p - a.p),
                head,
                headP: headP[i + 1][head + 1],
                relation: head < 0 ? 'ROOT' : LABELS[argmax(labelScores, 1)]
            };
        });
    }
}
