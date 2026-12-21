/**
 * Latent Semantic Analysis (Deerwester et al., 1990): a truncated singular value
 * decomposition, X = U S V^T, of the word-by-document matrix.
 */

import { seededRandom } from './text.js';

/** Make the columns of a rows x cols matrix (row-major) orthonormal, by modified Gram-Schmidt done twice. */
function orthonormalize(M, rows, cols) {
    // Work column by column in contiguous memory.
    const C = new Float64Array(M.length);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) C[c * rows + r] = M[r * cols + c];
    for (let c = 0; c < cols; c++) {
        const col = C.subarray(c * rows, (c + 1) * rows);
        let before = 0;
        for (const x of col) before += x * x;
        for (let pass = 0; pass < 2; pass++) {
            for (let p = 0; p < c; p++) {
                const prev = C.subarray(p * rows, (p + 1) * rows);
                let dot = 0;
                for (let r = 0; r < rows; r++) dot += col[r] * prev[r];
                for (let r = 0; r < rows; r++) col[r] -= dot * prev[r];
            }
        }
        let norm = 0;
        for (const x of col) norm += x * x;
        // A column that was a combination of the earlier ones holds only rounding error: drop it.
        const scale = norm > before * 1e-20 && norm > 0 ? 1 / Math.sqrt(norm) : 0;
        for (let r = 0; r < rows; r++) col[r] *= scale;
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) M[r * cols + c] = C[c * rows + r];
    return M;
}

/** Eigenvalues and eigenvectors of a small symmetric matrix by Jacobi rotations, largest first. */
export function symmetricEigen(A, n) {
    const a = Float64Array.from(A);
    const v = new Float64Array(n * n);
    for (let i = 0; i < n; i++) v[i * n + i] = 1;
    for (let sweep = 0; sweep < 60; sweep++) {
        let off = 0, diagonal = 0;
        for (let i = 0; i < n; i++) {
            diagonal += a[i * n + i] ** 2;
            for (let j = i + 1; j < n; j++) off += a[i * n + j] ** 2;
        }
        if (off <= 1e-22 * diagonal) break;
        for (let p = 0; p < n; p++) {
            for (let q = p + 1; q < n; q++) {
                const apq = a[p * n + q];
                if (apq === 0) continue;
                const theta = (a[q * n + q] - a[p * n + p]) / (2 * apq);
                const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1), s = t * c;
                for (let k = 0; k < n; k++) {
                    const x = a[k * n + p], y = a[k * n + q];
                    a[k * n + p] = c * x - s * y; a[k * n + q] = s * x + c * y;
                }
                for (let k = 0; k < n; k++) {
                    const x = a[p * n + k], y = a[q * n + k];
                    a[p * n + k] = c * x - s * y; a[q * n + k] = s * x + c * y;
                }
                for (let k = 0; k < n; k++) {
                    const x = v[k * n + p], y = v[k * n + q];
                    v[k * n + p] = c * x - s * y; v[k * n + q] = s * x + c * y;
                }
            }
        }
    }
    const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j * n + j] - a[i * n + i]);
    return {
        values: order.map((i) => a[i * n + i]),
        vectors: order.map((i) => Float64Array.from({ length: n }, (_, k) => v[k * n + i]))
    };
}

/** Sparse document-by-word matrix from a corpus: raw counts, or counts weighted by TF-IDF with unit-length rows. */
export function documentWordMatrix(corpus, { tfidf = true } = {}) {
    const { numDocs, docStart, wordIds, docFrequency } = corpus;
    const rowStart = new Int32Array(numDocs + 1);
    const columns = [], values = [];
    const counts = new Map();
    for (let d = 0; d < numDocs; d++) {
        counts.clear();
        for (let i = docStart[d]; i < docStart[d + 1]; i++) counts.set(wordIds[i], (counts.get(wordIds[i]) || 0) + 1);
        const row = [...counts].map(([w, n]) => [w, tfidf ? (1 + Math.log(n)) * (Math.log((1 + numDocs) / (1 + docFrequency[w])) + 1) : n]);
        const length = tfidf ? Math.hypot(...row.map(([, x]) => x)) || 1 : 1;
        for (const [w, x] of row) { columns.push(w); values.push(x / length); }
        rowStart[d + 1] = columns.length;
    }
    return { numRows: numDocs, numCols: corpus.words.length, rowStart, columns: Int32Array.from(columns), values: Float64Array.from(values) };
}

const timesDense = (X, B, k) => { // X (rows x cols) * B (cols x k)
    const out = new Float64Array(X.numRows * k);
    for (let r = 0; r < X.numRows; r++) {
        for (let e = X.rowStart[r]; e < X.rowStart[r + 1]; e++) {
            const x = X.values[e], b = X.columns[e] * k;
            for (let c = 0; c < k; c++) out[r * k + c] += x * B[b + c];
        }
    }
    return out;
};
const transposeTimesDense = (X, B, k) => { // X^T (cols x rows) * B (rows x k)
    const out = new Float64Array(X.numCols * k);
    for (let r = 0; r < X.numRows; r++) {
        for (let e = X.rowStart[r]; e < X.rowStart[r + 1]; e++) {
            const x = X.values[e], o = X.columns[e] * k;
            for (let c = 0; c < k; c++) out[o + c] += x * B[r * k + c];
        }
    }
    return out;
};

/**
 * The `rank` largest singular values of a sparse matrix, by randomized subspace iteration
 * (Halko, Martinsson & Tropp, 2011), the method behind scikit-learn's TruncatedSVD.
 * @returns words: numCols x rank (the columns are U_k in the lecture's X = U S V^T, where X is
 *          words x documents); docs: numRows x rank, each document's coordinates (V_k S_k)
 */
export function truncatedSVD(X, rank, { iterations = 6, seed = 1 } = {}) {
    const limit = Math.min(X.numRows, X.numCols);
    rank = Math.min(rank, limit);
    const k = Math.min(rank + 10, limit);
    const random = seededRandom(seed);
    const gaussian = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

    let W = orthonormalize(Float64Array.from({ length: X.numCols * k }, gaussian), X.numCols, k);
    for (let i = 0; i < iterations; i++) {
        const Q = orthonormalize(timesDense(X, W, k), X.numRows, k);
        W = orthonormalize(transposeTimesDense(X, Q, k), X.numCols, k);
    }
    // Within the subspace found, an exact decomposition is a k x k problem.
    const D = timesDense(X, W, k);
    const gram = new Float64Array(k * k);
    for (let r = 0; r < X.numRows; r++) {
        for (let i = 0; i < k; i++) for (let j = i; j < k; j++) gram[i * k + j] += D[r * k + i] * D[r * k + j];
    }
    for (let i = 0; i < k; i++) for (let j = 0; j < i; j++) gram[i * k + j] = gram[j * k + i];
    const { values, vectors } = symmetricEigen(gram, k);

    const project = (M, rows) => {
        const out = new Float64Array(rows * rank);
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < rank; c++) {
                let sum = 0;
                for (let i = 0; i < k; i++) sum += M[r * k + i] * vectors[c][i];
                out[r * rank + c] = sum;
            }
        }
        return out;
    };
    const words = project(W, X.numCols);
    const docs = project(D, X.numRows);

    // A singular vector's sign is arbitrary. Point each one so that its heaviest word is positive.
    for (let c = 0; c < rank; c++) {
        let extreme = 0;
        for (let w = 0; w < X.numCols; w++) if (Math.abs(words[w * rank + c]) > Math.abs(extreme)) extreme = words[w * rank + c];
        if (extreme >= 0) continue;
        for (let w = 0; w < X.numCols; w++) words[w * rank + c] *= -1;
        for (let d = 0; d < X.numRows; d++) docs[d * rank + c] *= -1;
    }
    let total = 0;
    for (const x of X.values) total += x * x;
    const singularValues = values.slice(0, rank).map((x) => Math.sqrt(Math.max(0, x)));
    return { rank, words, docs, singularValues, totalSquares: total };
}

/** Words whose vectors (the first `dims` columns of U) point in the most similar direction. */
export function nearestWords(svd, wordIndex, { dims = svd.rank, count = 12 } = {}) {
    const { rank, words } = svd;
    const numWords = words.length / rank;
    const target = words.subarray(wordIndex * rank, wordIndex * rank + dims);
    const length = (row) => { let s = 0; for (let c = 0; c < dims; c++) s += words[row * rank + c] ** 2; return Math.sqrt(s); };
    const targetLength = length(wordIndex);
    const scored = [];
    for (let w = 0; w < numWords; w++) {
        if (w === wordIndex) continue;
        const own = length(w);
        let dot = 0;
        for (let c = 0; c < dims; c++) dot += target[c] * words[w * rank + c];
        scored.push({ index: w, similarity: own && targetLength ? dot / (own * targetLength) : 0 });
    }
    return scored.sort((a, b) => b.similarity - a.similarity).slice(0, count);
}
