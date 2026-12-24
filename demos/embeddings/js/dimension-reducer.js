/**
 * PCA, t-SNE and UMAP, written out in plain JavaScript.
 *
 * All three take the data as one flat Float32Array (n rows of d numbers) and
 * return a flat Float64Array (n rows of `dims` numbers).
 *
 *  - PCA is exact (full eigendecomposition), so its variance shares are exact.
 *  - t-SNE is the exact O(n²) algorithm with scikit-learn's default settings.
 *  - UMAP follows umap-learn's default settings, with exact nearest neighbors
 *    and a PCA starting layout (umap-learn's init="pca").
 *
 * The iterative methods are async: they call `onFrame(layout, fractionDone)`
 * now and then, and stop when it resolves to false.
 */

/** Small seeded random number generator (mulberry32), so that runs can be repeated. */
export function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function gaussian(random) {
    return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

/** All pairwise Euclidean distances as an n × n Float32Array. */
export function distanceMatrix(X, n, d) {
    const D = new Float32Array(n * n);
    for (let i = 0; i < n; i++) {
        const a = i * d;
        for (let j = i + 1; j < n; j++) {
            const b = j * d;
            let sum = 0;
            for (let k = 0; k < d; k++) {
                const diff = X[a + k] - X[b + k];
                sum += diff * diff;
            }
            D[i * n + j] = D[j * n + i] = Math.sqrt(sum);
        }
    }
    return D;
}

/** For each point, the indices of its k nearest other points, nearest first. */
export function nearestNeighbors(D, n, k) {
    const out = new Int32Array(n * k);
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < n; i++) {
        const row = D.subarray(i * n, i * n + n);
        const sorted = order.filter((j) => j !== i).sort((a, b) => row[a] - row[b] || a - b);
        for (let r = 0; r < k; r++) out[i * k + r] = sorted[r];
    }
    return out;
}

/**
 * Eigenvalues and eigenvectors of a symmetric m × m matrix, largest first.
 * Householder reduction to tridiagonal form, then QL iterations
 * (the classic EISPACK tred2/tql2 pair).
 * @returns {{values: Float64Array, vectors: Float64Array}} vectors[r * m + k] is entry r of eigenvector k
 */
export function symmetricEigen(A, m) {
    const V = Float64Array.from(A);
    const d = new Float64Array(m), e = new Float64Array(m);
    const at = (i, j) => i * m + j;
    for (let j = 0; j < m; j++) d[j] = V[at(m - 1, j)];

    for (let i = m - 1; i > 0; i--) {
        let scale = 0, h = 0;
        for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
        if (scale === 0) {
            e[i] = d[i - 1];
            for (let j = 0; j < i; j++) {
                d[j] = V[at(i - 1, j)];
                V[at(i, j)] = 0;
                V[at(j, i)] = 0;
            }
        } else {
            for (let k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
            let f = d[i - 1];
            let g = f > 0 ? -Math.sqrt(h) : Math.sqrt(h);
            e[i] = scale * g;
            h -= f * g;
            d[i - 1] = f - g;
            for (let j = 0; j < i; j++) e[j] = 0;
            for (let j = 0; j < i; j++) {
                f = d[j];
                V[at(j, i)] = f;
                g = e[j] + V[at(j, j)] * f;
                for (let k = j + 1; k < i; k++) {
                    g += V[at(k, j)] * d[k];
                    e[k] += V[at(k, j)] * f;
                }
                e[j] = g;
            }
            f = 0;
            for (let j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
            const hh = f / (h + h);
            for (let j = 0; j < i; j++) e[j] -= hh * d[j];
            for (let j = 0; j < i; j++) {
                f = d[j];
                g = e[j];
                for (let k = j; k < i; k++) V[at(k, j)] -= f * e[k] + g * d[k];
                d[j] = V[at(i - 1, j)];
                V[at(i, j)] = 0;
            }
        }
        d[i] = h;
    }
    for (let i = 0; i < m - 1; i++) {
        V[at(m - 1, i)] = V[at(i, i)];
        V[at(i, i)] = 1;
        const h = d[i + 1];
        if (h !== 0) {
            for (let k = 0; k <= i; k++) d[k] = V[at(k, i + 1)] / h;
            for (let j = 0; j <= i; j++) {
                let g = 0;
                for (let k = 0; k <= i; k++) g += V[at(k, i + 1)] * V[at(k, j)];
                for (let k = 0; k <= i; k++) V[at(k, j)] -= g * d[k];
            }
        }
        for (let k = 0; k <= i; k++) V[at(k, i + 1)] = 0;
    }
    for (let j = 0; j < m; j++) { d[j] = V[at(m - 1, j)]; V[at(m - 1, j)] = 0; }
    V[at(m - 1, m - 1)] = 1;
    e[0] = 0;

    for (let i = 1; i < m; i++) e[i - 1] = e[i];
    e[m - 1] = 0;
    let f = 0, tst1 = 0;
    const eps = 2 ** -52;
    for (let l = 0; l < m; l++) {
        tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
        let mm = l;
        while (mm < m - 1 && Math.abs(e[mm]) > eps * tst1) mm++;
        if (mm > l) {
            let iterations = 0;
            do {
                if (++iterations > 200) throw new Error('The eigenvalue calculation did not converge.');
                let g = d[l];
                let p = (d[l + 1] - g) / (2 * e[l]);
                let r = Math.hypot(p, 1);
                if (p < 0) r = -r;
                d[l] = e[l] / (p + r);
                d[l + 1] = e[l] * (p + r);
                const dl1 = d[l + 1];
                let h = g - d[l];
                for (let i = l + 2; i < m; i++) d[i] -= h;
                f += h;
                p = d[mm];
                let c = 1, c2 = 1, c3 = 1, s = 0, s2 = 0;
                const el1 = e[l + 1];
                for (let i = mm - 1; i >= l; i--) {
                    c3 = c2; c2 = c; s2 = s;
                    g = c * e[i];
                    h = c * p;
                    r = Math.hypot(p, e[i]);
                    e[i + 1] = s * r;
                    s = e[i] / r;
                    c = p / r;
                    p = c * d[i] - s * g;
                    d[i + 1] = h + s * (c * g + s * d[i]);
                    for (let k = 0; k < m; k++) {
                        const row = k * m;
                        h = V[row + i + 1];
                        V[row + i + 1] = s * V[row + i] + c * h;
                        V[row + i] = c * V[row + i] - s * h;
                    }
                }
                p = -s * s2 * c3 * el1 * e[l] / dl1;
                e[l] = s * p;
                d[l] = c * p;
            } while (Math.abs(e[l]) > eps * tst1);
        }
        d[l] += f;
        e[l] = 0;
    }

    const order = Array.from({ length: m }, (_, i) => i).sort((a, b) => d[b] - d[a]);
    const values = new Float64Array(m), vectors = new Float64Array(m * m);
    order.forEach((from, to) => {
        values[to] = d[from];
        for (let r = 0; r < m; r++) vectors[at(r, to)] = V[at(r, from)];
    });
    return { values, vectors };
}

/**
 * Exact principal component analysis.
 * @returns {{layout: Float64Array, shares: Float64Array}} shares[i] is component i's share of the total variance
 */
export function pca(X, n, d, dims) {
    const mean = new Float64Array(d);
    for (let i = 0; i < n; i++) for (let k = 0; k < d; k++) mean[k] += X[i * d + k] / n;
    const C = new Float64Array(n * d);
    for (let i = 0; i < n; i++) for (let k = 0; k < d; k++) C[i * d + k] = X[i * d + k] - mean[k];

    // The n × n matrix C Cᵀ and the d × d matrix Cᵀ C share their non-zero eigenvalues: use the smaller one.
    const small = Math.min(n, d);
    const M = new Float64Array(small * small);
    if (n <= d) {
        for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
            let sum = 0;
            for (let k = 0; k < d; k++) sum += C[i * d + k] * C[j * d + k];
            M[i * n + j] = M[j * n + i] = sum;
        }
    } else {
        for (let i = 0; i < n; i++) for (let a = 0; a < d; a++) {
            const value = C[i * d + a];
            if (value === 0) continue;
            for (let b = a; b < d; b++) M[a * d + b] += value * C[i * d + b];
        }
        for (let a = 0; a < d; a++) for (let b = 0; b < a; b++) M[a * d + b] = M[b * d + a];
    }
    const { values, vectors } = symmetricEigen(M, small);
    const total = values.reduce((sum, v) => sum + Math.max(v, 0), 0) || 1;
    const shares = values.map((v) => Math.max(v, 0) / total);

    const layout = new Float64Array(n * dims);
    for (let c = 0; c < Math.min(dims, small); c++) {
        const size = Math.sqrt(Math.max(values[c], 0));
        for (let i = 0; i < n; i++) {
            let score = 0;
            if (n <= d) score = vectors[i * small + c] * size;
            else for (let k = 0; k < d; k++) score += C[i * d + k] * vectors[k * small + c];
            layout[i * dims + c] = score;
        }
        // The sign of a component is arbitrary. Make the largest score positive so results repeat.
        let extreme = 0;
        for (let i = 0; i < n; i++) if (Math.abs(layout[i * dims + c]) > Math.abs(extreme)) extreme = layout[i * dims + c];
        if (extreme < 0) for (let i = 0; i < n; i++) layout[i * dims + c] *= -1;
    }
    return { layout, shares };
}

function randomLayout(n, dims, spread, random) {
    return Float64Array.from({ length: n * dims }, () => spread * gaussian(random));
}

const breathe = async () => true;

// ---------------------------------------------------------------- t-SNE

/** Row-normalized Gaussian affinities whose widths give every point the same perplexity. */
export function conditionalProbabilities(D, n, perplexity) {
    const P = new Float64Array(n * n);
    const target = Math.log(perplexity);
    for (let i = 0; i < n; i++) {
        // Distances relative to the nearest neighbor: same probabilities, no underflow.
        let nearest = Infinity;
        for (let j = 0; j < n; j++) if (j !== i) nearest = Math.min(nearest, D[i * n + j] ** 2);
        let beta = 1, low = -Infinity, high = Infinity, sum = 0;
        for (let step = 0; step < 100; step++) {
            sum = 0;
            let weighted = 0;
            for (let j = 0; j < n; j++) {
                if (j === i) continue;
                const gap = D[i * n + j] ** 2 - nearest;
                const p = Math.exp(-gap * beta);
                P[i * n + j] = p;
                sum += p;
                weighted += gap * p;
            }
            const excess = Math.log(sum) + beta * weighted / sum - target;
            if (Math.abs(excess) < 1e-5) break;
            if (excess > 0) { low = beta; beta = high === Infinity ? beta * 2 : (beta + high) / 2; }
            else { high = beta; beta = low === -Infinity ? beta / 2 : (beta + low) / 2; }
        }
        for (let j = 0; j < n; j++) P[i * n + j] /= sum;
    }
    return P;
}

/**
 * Gradient of the Kullback-Leibler divergence between the neighborhoods in the
 * data (P, condensed: i < j only) and in the layout. The layout similarity is a
 * Student t distribution with 1 degree of freedom in 2D and 2 in 3D, as in scikit-learn.
 * @param {Float64Array} work scratch space, one number per pair
 * @param {boolean} measure also return the divergence itself (slower)
 */
export function tsneGradient(P, Y, n, dims, gradient, work, exaggeration = 1, measure = false) {
    // Always computed in 3D (a zero third coordinate for 2D), which keeps the inner loops short.
    const flat = dims < 3;
    let total = 0;
    for (let i = 0, at = 0; i < n; i++) {
        const x = Y[i * dims], y = dims > 1 ? Y[i * dims + 1] : 0, z = flat ? 0 : Y[i * dims + 2];
        for (let j = i + 1; j < n; j++, at++) {
            const dx = x - Y[j * dims], dy = dims > 1 ? y - Y[j * dims + 1] : 0, dz = flat ? 0 : z - Y[j * dims + 2];
            const sq = dx * dx + dy * dy + dz * dz;
            const base = flat ? 1 / (1 + sq) : 1 / (1 + sq / 2);
            work[at] = base;
            total += flat ? base : base * Math.sqrt(base);
        }
    }
    total *= 2;
    const factor = flat ? 4 : 3; // 2 (freedom + 1) / freedom
    let divergence = 0;
    gradient.fill(0);
    for (let i = 0, at = 0; i < n; i++) {
        const x = Y[i * dims], y = dims > 1 ? Y[i * dims + 1] : 0, z = flat ? 0 : Y[i * dims + 2];
        let gx = 0, gy = 0, gz = 0;
        for (let j = i + 1; j < n; j++, at++) {
            const base = work[at], p = P[at] * exaggeration;
            const q = (flat ? base : base * Math.sqrt(base)) / total;
            if (measure && p > 0) divergence += 2 * p * Math.log(p / Math.max(q, 1e-300));
            const pull = factor * (p - q) * base, o = j * dims;
            const fx = pull * (x - Y[o]);
            gx += fx; gradient[o] -= fx;
            if (dims > 1) { const fy = pull * (y - Y[o + 1]); gy += fy; gradient[o + 1] -= fy; }
            if (!flat) { const fz = pull * (z - Y[o + 2]); gz += fz; gradient[o + 2] -= fz; }
        }
        gradient[i * dims] += gx;
        if (dims > 1) gradient[i * dims + 1] += gy;
        if (!flat) gradient[i * dims + 2] += gz;
    }
    return divergence;
}

/**
 * t-SNE (van der Maaten & Hinton 2008), exact version, with scikit-learn's defaults:
 * early exaggeration 12 for 250 steps, 1,000 steps in all, automatic learning rate.
 * @param {Float64Array} start PCA layout, or null for a random start
 */
export async function tsne(D, n, dims, { perplexity = 30, start = null, seed = 1, steps = 1000, onFrame = breathe } = {}) {
    const conditional = conditionalProbabilities(D, n, Math.min(perplexity, n - 1.01));
    const P = new Float64Array(n * (n - 1) / 2);
    for (let i = 0, at = 0; i < n; i++) for (let j = i + 1; j < n; j++, at++) {
        P[at] = (conditional[i * n + j] + conditional[j * n + i]) / (2 * n);
    }
    let Y;
    if (start) {
        let squares = 0;
        for (let i = 0; i < n; i++) squares += start[i * dims] ** 2;
        const spread = Math.sqrt(squares / n) || 1;
        Y = start.map((v) => v / spread * 1e-4);
    } else {
        Y = randomLayout(n, dims, 1e-4, seededRandom(seed));
    }
    const learningRate = Math.max(n / 12 / 4, 50);
    const gradient = new Float64Array(n * dims), velocity = new Float64Array(n * dims);
    const gains = new Float64Array(n * dims).fill(1);
    const work = new Float64Array(P.length);
    let early = Math.min(250, Math.floor(steps / 4));
    for (let step = 0; step < steps; step++) {
        if (step === early) { velocity.fill(0); gains.fill(1); } // scikit-learn restarts its optimizer here
        tsneGradient(P, Y, n, dims, gradient, work, step < early ? 12 : 1);
        // When the data have no strong groups, exaggeration pulls all points into one spot, and a
        // spot has no way out again. Like scikit-learn, end that phase once nothing moves any more.
        if (step < early && (step + 1) % 50 === 0 && Math.hypot(...gradient) <= 1e-7) early = step + 1;
        const momentum = step < early ? 0.5 : 0.8;
        for (let i = 0; i < Y.length; i++) {
            gains[i] = velocity[i] * gradient[i] < 0 ? gains[i] + 0.2 : Math.max(gains[i] * 0.8, 0.01);
            velocity[i] = momentum * velocity[i] - learningRate * gains[i] * gradient[i];
            Y[i] += velocity[i];
        }
        if (await onFrame(Y, (step + 1) / steps) === false) return null;
    }
    return { layout: Y, divergence: tsneGradient(P, Y, n, dims, gradient, work, 1, true) };
}

// ---------------------------------------------------------------- UMAP

/**
 * The curve 1 / (1 + a x^(2b)) that best fits UMAP's target: 1 up to minDist,
 * then exponential decay. Least squares by Gauss-Newton with damping.
 */
export function fitCurve(minDist, spread = 1) {
    const xs = Array.from({ length: 300 }, (_, i) => i * spread * 3 / 299);
    const ys = xs.map((x) => (x < minDist ? 1 : Math.exp(-(x - minDist) / spread)));
    const error = (a, b) => xs.reduce((sum, x, i) => sum + (1 / (1 + a * x ** (2 * b)) - ys[i]) ** 2, 0);
    let a = 1, b = 1, damping = 1e-3, current = error(a, b);
    for (let step = 0; step < 500 && damping < 1e12; step++) {
        let aa = 0, ab = 0, bb = 0, ga = 0, gb = 0;
        xs.forEach((x, i) => {
            if (x === 0) return;
            const power = x ** (2 * b), f = 1 / (1 + a * power), residual = f - ys[i];
            const da = -power * f * f, db = -a * power * 2 * Math.log(x) * f * f;
            aa += da * da; ab += da * db; bb += db * db; ga += da * residual; gb += db * residual;
        });
        const p = aa * (1 + damping), q = bb * (1 + damping), det = p * q - ab * ab;
        const nextA = a - (q * ga - ab * gb) / det, nextB = b - (p * gb - ab * ga) / det;
        const next = nextA > 0 && nextB > 0 ? error(nextA, nextB) : Infinity;
        if (next < current) {
            const gain = current - next;
            [a, b, current, damping] = [nextA, nextB, next, damping / 10];
            if (gain < 1e-15) break;
        } else damping *= 10;
    }
    return { a, b };
}

/**
 * UMAP's weighted neighbor graph. As in umap-learn, `neighbors` counts the point itself.
 * @returns {{from: Int32Array, to: Int32Array, weight: Float64Array}} both directions of every edge
 */
export function fuzzyGraph(D, n, neighbors) {
    const k = Math.min(neighbors, n);
    const near = nearestNeighbors(D, n, k - 1);
    const target = Math.log2(k);
    const directed = Array.from({ length: n }, () => new Map());
    let meanAll = 0;
    for (let i = 0; i < n; i++) for (let r = 0; r < k - 1; r++) meanAll += D[i * n + near[i * (k - 1) + r]];
    meanAll /= n * k;
    for (let i = 0; i < n; i++) {
        const ids = near.subarray(i * (k - 1), (i + 1) * (k - 1));
        const dist = Array.from(ids, (j) => D[i * n + j]);
        const rho = dist.find((v) => v > 0) ?? 0; // distance to the nearest distinct neighbor
        let low = 0, high = Infinity, sigma = 1;
        for (let step = 0; step < 64; step++) {
            let sum = 0;
            for (const v of dist) sum += v - rho > 0 ? Math.exp(-(v - rho) / sigma) : 1;
            if (Math.abs(sum - target) < 1e-5) break;
            if (sum > target) { high = sigma; sigma = (low + high) / 2; }
            else { low = sigma; sigma = high === Infinity ? sigma * 2 : (low + high) / 2; }
        }
        const mean = dist.reduce((a, b) => a + b, 0) / k;
        sigma = Math.max(sigma, 1e-3 * (rho > 0 ? mean : meanAll));
        ids.forEach((j, r) => directed[i].set(j, dist[r] - rho <= 0 || sigma === 0 ? 1 : Math.exp(-(dist[r] - rho) / sigma)));
    }
    const from = [], to = [], weight = [];
    for (let i = 0; i < n; i++) {
        const partners = new Set(directed[i].keys());
        for (let j = 0; j < n; j++) if (directed[j].has(i)) partners.add(j);
        for (const j of partners) {
            const there = directed[i].get(j) || 0, back = directed[j].get(i) || 0;
            const w = there + back - there * back;
            if (w > 0) { from.push(i); to.push(j); weight.push(w); }
        }
    }
    return { from: Int32Array.from(from), to: Int32Array.from(to), weight: Float64Array.from(weight) };
}

/**
 * UMAP (McInnes, Healy & Melville 2018) with umap-learn's defaults: spread 1,
 * 5 negative samples per edge, learning rate 1, 500 passes.
 * @param {Float64Array} start PCA layout, or null for a random start
 */
export async function umap(D, n, dims, { neighbors = 15, minDist = 0.1, start = null, seed = 1, epochs = 500, onFrame = breathe } = {}) {
    const random = seededRandom(seed);
    const { from, to, weight } = fuzzyGraph(D, n, neighbors);
    const { a, b } = fitCurve(minDist);
    let Y;
    if (start) {
        const largest = start.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
        Y = start.map((v) => v / largest * 10 + 1e-4 * gaussian(random));
    } else {
        Y = Float64Array.from({ length: n * dims }, () => random() * 20 - 10);
    }
    // Move every axis to the range 0 to 10, as umap-learn does.
    for (let c = 0; c < dims; c++) {
        let low = Infinity, high = -Infinity;
        for (let i = 0; i < n; i++) { low = Math.min(low, Y[i * dims + c]); high = Math.max(high, Y[i * dims + c]); }
        for (let i = 0; i < n; i++) Y[i * dims + c] = 10 * (Y[i * dims + c] - low) / (high - low || 1);
    }
    const strongest = weight.reduce((m, w) => Math.max(m, w), 0);
    const active = [...weight.keys()].filter((e) => weight[e] >= strongest / epochs);
    const interval = active.map((e) => strongest / weight[e]); // strong edges are visited more often
    const due = Float64Array.from(interval);
    const dueNegative = Float64Array.from(interval, (v) => v / 5);
    const clip = (v) => Math.max(-4, Math.min(4, v));
    const diff = new Float64Array(dims);

    for (let epoch = 0; epoch < epochs; epoch++) {
        const alpha = 1 - epoch / epochs;
        for (let s = 0; s < active.length; s++) {
            if (due[s] > epoch) continue;
            const i = from[active[s]] * dims, j = to[active[s]] * dims;
            let sq = 0;
            for (let c = 0; c < dims; c++) { diff[c] = Y[i + c] - Y[j + c]; sq += diff[c] * diff[c]; }
            if (sq > 0) {
                const power = sq ** b;
                const pull = -2 * a * b * (power / sq) / (1 + a * power);
                for (let c = 0; c < dims; c++) {
                    const move = alpha * clip(pull * diff[c]);
                    Y[i + c] += move;
                    Y[j + c] -= move;
                }
            }
            due[s] += interval[s];
            const step = interval[s] / 5;
            const count = Math.floor((epoch - dueNegative[s]) / step);
            for (let m = 0; m < count; m++) {
                const other = Math.floor(random() * n) * dims;
                if (other === i) continue;
                sq = 0;
                for (let c = 0; c < dims; c++) { diff[c] = Y[i + c] - Y[other + c]; sq += diff[c] * diff[c]; }
                const push = 2 * b / ((0.001 + sq) * (1 + a * sq ** b));
                for (let c = 0; c < dims; c++) Y[i + c] += alpha * clip(push * diff[c]);
            }
            dueNegative[s] += Math.max(count, 0) * step;
        }
        if (await onFrame(Y, (epoch + 1) / epochs) === false) return null;
    }
    return { layout: Y };
}
