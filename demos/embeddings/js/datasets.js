/** The collections of points that the page can draw. */
import { gaussian, seededRandom } from './dimension-reducer.js';

export const DIMS = 384;

/** Related kinds share a color family, so that neighborhoods of kinds are visible too. */
const THINGS = [
    ['Company', '#a78bfa', '#6d28d9'], ['School', '#d8b4fe', '#a21caf'],
    ['Artist', '#fb923c', '#c2410c'], ['Athlete', '#f87171', '#dc2626'], ['Public official', '#fbbf24', '#a16207'],
    ['Vehicle', '#cbd5e1', '#334155'],
    ['Building', '#d6a77a', '#92653a'], ['Natural place', '#c9b458', '#7c6f0f'], ['Village', '#e9cfa6', '#5f4a2f'],
    ['Animal', '#34d399', '#047857'], ['Plant', '#a3e635', '#4d7c0f'],
    ['Album', '#38bdf8', '#0369a1'], ['Film', '#6d9bf5', '#1d4ed8'], ['Written work', '#5eead4', '#0e7490']
];
const plain = (names) => {
    const palette = [['#fb923c', '#c2410c'], ['#38bdf8', '#0369a1'], ['#34d399', '#047857'], ['#a78bfa', '#6d28d9'], ['#fbbf24', '#a16207'],
        ['#f87171', '#dc2626'], ['#a3e635', '#4d7c0f'], ['#cbd5e1', '#334155'], ['#f0abfc', '#a21caf'], ['#5eead4', '#0e7490']];
    return names.map((name, i) => [name, ...palette[i % palette.length]]);
};

export const COLLECTIONS = {
    things: {
        name: 'Wikipedia: 14 kinds of thing', size: 630, file: 'things', kinds: THINGS,
        about: 'The opening lines of 630 real Wikipedia articles, 45 of each kind. The kinds come from DBpedia; the model never saw them. They only color the points.'
    },
    headlines: {
        name: 'Made-up headlines', size: 50, file: 'headlines',
        kinds: plain(['Technology', 'Sports', 'Politics', 'Entertainment', 'Science', 'Health', 'Business', 'World', 'Environment', 'Education']),
        about: 'Fifty invented headlines, five on each of ten topics. With so few points, the settings matter a lot.'
    },
    films: {
        name: 'Made-up film opinions', size: 30, file: 'films',
        kinds: [['Liked it', '#34d399', '#047857'], ['Mixed', '#cbd5e1', '#64748b'], ['Hated it', '#f87171', '#dc2626']],
        about: 'Thirty invented opinions about films. They share one topic and differ in feeling. Does the model separate the feelings?'
    },
    encyclopedia: {
        name: 'Wikipedia: random articles', size: 2000, file: 'encyclopedia', kinds: null,
        about: 'The beginnings of 2,000 randomly chosen real Wikipedia articles. Nobody has sorted them, so there is no right answer. t-SNE needs ten seconds or more here.'
    },
    noise: {
        name: 'Random numbers', size: 500, kinds: null, synthetic: true,
        about: 'Five hundred points in random directions in 384 dimensions, with no text behind them. There are no groups to find. Any group you see was made by the method.'
    },
    balls: {
        name: 'Three balls', size: 300, synthetic: true,
        kinds: [['Small ball', '#fb923c', '#c2410c'], ['Wide ball', '#38bdf8', '#0369a1'], ['Far ball', '#34d399', '#047857']],
        about: 'Three round clouds of 100 points in 384 dimensions. The wide ball is 4 times as wide as the other two, and the far ball is 5 times as far from the small one as the wide ball is. Which of these facts can you still see?'
    }
};

/** Scale every row to length 1, in place. */
export function normalizeRows(X, n, d) {
    for (let i = 0; i < n; i++) {
        let sq = 0;
        for (let k = 0; k < d; k++) sq += X[i * d + k] ** 2;
        const length = Math.sqrt(sq) || 1;
        for (let k = 0; k < d; k++) X[i * d + k] /= length;
    }
    return X;
}

export function randomDirections(n, seed = 11) {
    const random = seededRandom(seed);
    return normalizeRows(Float32Array.from({ length: n * DIMS }, () => gaussian(random)), n, DIMS);
}

export function threeBalls(each = 100, seed = 5) {
    const random = seededRandom(seed);
    const balls = [{ x: 0, y: 0, width: 1 }, { x: 100, y: 0, width: 4 }, { x: 0, y: 500, width: 1 }];
    const X = new Float32Array(3 * each * DIMS);
    balls.forEach((ball, b) => {
        for (let i = 0; i < each; i++) for (let k = 0; k < DIMS; k++) {
            X[(b * each + i) * DIMS + k] = ball.width * gaussian(random) + (k === 0 ? ball.x : k === 1 ? ball.y : 0);
        }
    });
    return X;
}

const cache = new Map();

/** @returns {Promise<{id, texts: {title?: string, text: string, kind?: number}[], X: Float32Array, unit: string}>} */
export async function loadCollection(id) {
    if (cache.has(id)) return cache.get(id);
    const info = COLLECTIONS[id];
    let result;
    if (info.synthetic) {
        const noise = id === 'noise';
        result = {
            id, unit: 'distance', X: noise ? randomDirections(info.size) : threeBalls(info.size / 3),
            texts: Array.from({ length: info.size }, (_, i) => (noise
                ? { text: `Random point ${i + 1}` }
                : { text: `${info.kinds[Math.floor(i / 100)][0]}, point ${i % 100 + 1}`, kind: Math.floor(i / 100) }))
        };
    } else {
        const get = async (file) => {
            const response = await fetch(new URL(`../data/${file}`, import.meta.url));
            if (!response.ok) throw new Error(`${file} could not be downloaded (error ${response.status}).`);
            return response;
        };
        const [json, vectors] = await Promise.all([
            get(`${info.file}.json`).then((r) => r.json()), get(`${info.file}.i8`).then((r) => r.arrayBuffer())
        ]);
        const X = Float32Array.from(new Int8Array(vectors));
        if (X.length !== json.texts.length * DIMS) throw new Error(`The vectors in ${info.file}.i8 do not match its texts.`);
        result = { id, unit: 'similarity', X: normalizeRows(X, json.texts.length, DIMS), texts: json.texts };
    }
    cache.set(id, result);
    return result;
}
