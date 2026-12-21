/**
 * Named entities from DistilBERT fine-tuned on CoNLL-2003 news text (dslim/distilbert-NER).
 * It labels each word B-PER (a person's name begins), I-PER (it continues), and so on; O means no name.
 */

export const NER_MODEL = 'onnx-community/distilbert-NER-ONNX';
const MAX_PIECES = 500;

/** Join B-/I- labels into spans of words: [{first, last, type, p}]. */
export function joinLabels(labels) {
    const spans = [];
    labels.forEach(({ label, p }, i) => {
        if (label === 'O') return;
        const type = label.slice(2);
        const previous = spans.at(-1);
        if (label[0] === 'I' && previous?.last === i - 1 && previous.type === type) {
            previous.last = i;
            previous.p = Math.min(previous.p, p);
        } else {
            spans.push({ first: i, last: i, type, p });
        }
    });
    return spans;
}

/**
 * @param {{lib: object, tokenizer: object, model: object}} net from loadModel()
 * @param {{text: string, start: number, end: number}[]} words one sentence
 * @returns {Promise<{start: number, end: number, type: string, p: number}[]>} character spans
 */
export async function neuralEntities({ lib, tokenizer, model }, words) {
    const spans = [];
    for (let from = 0; from < words.length;) {
        const ids = [tokenizer.convert_tokens_to_ids?.('[CLS]') ?? 101], first = [];
        let i = from;
        for (; i < words.length; i++) {
            const pieces = tokenizer.encode(words[i].text, { add_special_tokens: false }).slice(0, 20);
            if (!pieces.length) pieces.push(100);
            if (ids.length + pieces.length > MAX_PIECES) break;
            first.push(ids.length);
            ids.push(...pieces);
        }
        ids.push(102);
        const row = (values) => new lib.Tensor('int64', BigInt64Array.from(values, BigInt), [1, values.length]);
        const { logits } = await model({ input_ids: row(ids), attention_mask: row(ids.map(() => 1)) });
        const size = logits.dims[2];
        const labels = first.map((position) => {
            const scores = Array.from(logits.data.slice(position * size, (position + 1) * size));
            const max = Math.max(...scores);
            const sum = scores.reduce((total, s) => total + Math.exp(s - max), 0);
            return { label: model.config.id2label[scores.indexOf(max)], p: 1 / sum };
        });
        for (const span of joinLabels(labels)) {
            spans.push({ start: words[from + span.first].start, end: words[from + span.last].end, type: span.type, p: span.p });
        }
        from = i;
    }
    return spans;
}
