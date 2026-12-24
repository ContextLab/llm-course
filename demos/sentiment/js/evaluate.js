/** Scoring a method on labeled texts, and reading labeled texts that a visitor pastes. */

/** 95% Wilson interval for a proportion: sensible even for 0 of 10 or 10 of 10. */
export function interval(correct, n) {
    if (!n) return [0, 1];
    const z = 1.96, p = correct / n, d = 1 + z * z / n;
    const middle = (p + z * z / (2 * n)) / d;
    const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
    return [Math.max(0, middle - half), Math.min(1, middle + half)];
}

export const LABELS = ['positive', 'neutral', 'negative'];

/**
 * @param {{label?: string, answers: Record<string, {label: string, score: number}>}[]} rows
 * @param {string} method key into answers
 * @param {boolean} hasProbability whether score is a probability of "positive"
 */
export function measure(rows, method, hasProbability) {
    const graded = rows.filter((row) => row.label && row.answers[method]);
    const matrix = Object.fromEntries(LABELS.map((t) => [t, Object.fromEntries(LABELS.map((g) => [g, 0]))]));
    let correct = 0, sure = 0, sureWrong = 0;
    for (const { label, answers } of graded) {
        const answer = answers[method];
        matrix[label][answer.label]++;
        const right = answer.label === label;
        if (right) correct++;
        if (hasProbability && Math.max(answer.score, 1 - answer.score) >= 0.95) {
            sure++;
            if (!right) sureWrong++;
        }
    }
    const n = graded.length;
    return { n, correct, accuracy: n ? correct / n : 0, interval: interval(correct, n), matrix,
        neutral: LABELS.reduce((sum, t) => sum + matrix[t].neutral, 0), sure, sureWrong };
}

/** Same number of each label, chosen at random. */
export function balancedSample(items, size, random = Math.random) {
    const labels = [...new Set(items.map((item) => item.label))].sort();
    const chosen = labels.flatMap((label) => shuffle(items.filter((item) => item.label === label), random).slice(0, Math.round(size / labels.length)));
    return shuffle(chosen, random);
}

function shuffle(items, random) {
    const list = [...items];
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

const LABEL_NAMES = new Map([
    ...['positive', 'pos', '+'].map((name) => [name, 'positive']),
    ...['negative', 'neg', '-', '−'].map((name) => [name, 'negative']),
    ...['neutral', 'neu', 'mixed'].map((name) => [name, 'neutral'])
]);

/**
 * One text per line, optionally "label, text" or "text, label"; quoted CSV cells are understood.
 * Lines whose first or last cell is not a label are kept whole, commas and all.
 */
export function parseList(source, limit = 500) {
    const items = [];
    for (const line of source.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const cells = splitCells(trimmed);
        const first = LABEL_NAMES.get(cells[0].toLowerCase());
        const last = LABEL_NAMES.get(cells.at(-1).toLowerCase());
        let label, text;
        if (cells.length > 1 && first) { label = first; text = cells.slice(1).join(', '); }
        else if (cells.length > 1 && last) { label = last; text = cells.slice(0, -1).join(', '); }
        else if (/^"/.test(trimmed) && cells.length === 1) text = cells[0];
        else text = trimmed;
        if (items.length === 0 && /^(text|review|sentence)$/i.test(text) && !label) continue; // a header row
        if (/^(label|sentiment)\s*,\s*(text|review|sentence)$|^(text|review|sentence)\s*,\s*(label|sentiment)$/i.test(trimmed)) continue;
        if (text) items.push({ text, label });
    }
    return { items: items.slice(0, limit), dropped: Math.max(0, items.length - limit) };
}

function splitCells(line) {
    const cells = [];
    let cell = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (quoted) {
            if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
            else if (c === '"') quoted = false;
            else cell += c;
        } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
        else if (c === ',') { cells.push(cell.trim()); cell = ''; }
        else cell += c;
    }
    cells.push(cell.trim());
    return cells;
}

/** Quote a cell, and stop spreadsheets from running text that starts like a formula. */
export function csvCell(value) {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
