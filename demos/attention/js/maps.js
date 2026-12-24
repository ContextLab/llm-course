/** Attention weights of one model on one text, and simple questions about them. Also runs in Node. */

/** Make a token readable. `special` tokens such as [CLS] are kept as they are. */
export function visibleToken(text) {
    return text.replace(/\n/g, '↵').replace(/\t/g, '⇥').replace(/^ +/, (s) => '␣'.repeat(s.length))
        .replace(/[\p{Cc}\p{Cf}]/gu, (c) => `[U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}]`) || '∅';
}

/** The word a token spells, for finding repeats: no space or capitals. Empty for punctuation, markers and word pieces ("##ing"). */
const plainWord = (token) => (/^ ?[\p{L}\p{N}]+$/u.test(token) ? token.trim().toLowerCase() : '');

export class AttentionMaps {
    /**
     * @param {{layers: number, heads: number, causal: boolean}} spec
     * @param {string[]} tokens
     * @param {ArrayLike<number>} data weights in the order layer, head, asking token, answering token
     */
    constructor(spec, tokens, data) {
        this.layers = spec.layers;
        this.heads = spec.heads;
        this.causal = spec.causal;
        this.tokens = tokens;
        this.size = tokens.length;
        this.data = data;
        if (data.length !== this.layers * this.heads * this.size ** 2) throw new Error('The attention weights do not fit this text.');
        this.words = tokens.map(plainWord);
    }

    /** How one token spreads its attention: shares that add up to 1. */
    row(layer, head, from) {
        const start = ((layer * this.heads + head) * this.size + from) * this.size;
        const values = Array.from(this.data.slice(start, start + this.size));
        const total = values.reduce((a, b) => a + b, 0);
        return values.map((v) => v / total);
    }

    /** All rows of one head, or of the average over a layer's heads when head is null. */
    matrix(layer, head = null) {
        const rows = (h) => this.tokens.map((_, from) => this.row(layer, h, from));
        if (head !== null) return rows(head);
        const all = Array.from({ length: this.heads }, (_, h) => rows(h));
        return this.tokens.map((_, from) => this.tokens.map((_, to) => all.reduce((sum, m) => sum + m[from][to], 0) / this.heads));
    }

    /** Markers the tokenizer adds, such as [CLS] and [SEP]. They are not words. */
    isMarker(i) { return !this.causal && (i === 0 || i === this.size - 1); }

    /** Where a layer looks, averaged over heads and words: back, at itself, ahead, or at the markers. */
    directions(layer) {
        const total = { back: 0, self: 0, ahead: 0, markers: 0 };
        const askers = this.tokens.map((_, i) => i).filter((i) => !this.isMarker(i));
        const rows = this.matrix(layer);
        for (const from of askers) {
            rows[from].forEach((weight, to) => {
                const kind = this.isMarker(to) ? 'markers' : to < from ? 'back' : to > from ? 'ahead' : 'self';
                total[kind] += weight / askers.length;
            });
        }
        return total;
    }
}

/** Average share of its attention that a head puts on different tokens in two versions of the same text (0 = same, 1 = no overlap). */
export function difference(a, b, layer, head) {
    let sum = 0;
    for (let from = 0; from < a.size; from++) {
        const other = b.row(layer, head, from);
        sum += a.row(layer, head, from).reduce((d, w, to) => d + Math.abs(w - other[to]), 0) / 2;
    }
    return sum / a.size;
}
