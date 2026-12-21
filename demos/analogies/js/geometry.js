/** Flat pictures of high-dimensional points. */

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const scaled = (v, c) => v.map((x) => x * c);

/** A repeatable stream of random numbers in [0, 1). */
export function seededRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function randomDirection(random, dims) {
    return Array.from({ length: dims }, () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()));
}

/** Remove the parts of v that lie along `axes`, then scale to length 1. */
function orthonormal(v, axes) {
    let out = v;
    for (const axis of axes) { const c = dot(out, axis); out = out.map((x, i) => x - c * axis[i]); }
    const length = Math.sqrt(dot(out, out));
    return length < 1e-9 ? null : scaled(out, 1 / length);
}

function center(points) {
    const mean = points[0].map((_, j) => points.reduce((s, p) => s + p[j], 0) / points.length);
    return points.map((p) => p.map((x, j) => x - mean[j]));
}

function project(centered, axes) {
    const flat = centered.map((p) => axes.map((axis) => dot(p, axis)));
    const total = centered.reduce((s, p) => s + dot(p, p), 0);
    const kept = flat.reduce((s, p) => s + dot(p, p), 0);
    return { points: flat, share: total ? kept / total : 1 };
}

/**
 * Principal component analysis: the flat view that keeps as much of the spread
 * between the points as any flat view can. `share` is the fraction kept.
 */
export function bestView(points) {
    const centered = center(points);
    const random = seededRandom(1);
    const axes = [];
    for (let k = 0; k < 2; k++) {
        let axis = orthonormal(randomDirection(random, points[0].length), axes);
        for (let step = 0; step < 300; step++) {
            // One round of power iteration on the covariance matrix, without building it.
            const next = new Array(axis.length).fill(0);
            for (const p of centered) { const c = dot(p, axis); for (let j = 0; j < next.length; j++) next[j] += c * p[j]; }
            const cleaned = orthonormal(next, axes);
            if (!cleaned) break;
            const change = 1 - Math.abs(dot(cleaned, axis));
            axis = cleaned;
            if (change < 1e-12) break;
        }
        axes.push(axis);
    }
    return project(centered, axes);
}

/** The same points seen along two random directions. */
export function randomView(points, seed) {
    const random = seededRandom(seed);
    const axes = [];
    while (axes.length < 2) {
        const axis = orthonormal(randomDirection(random, points[0].length), axes);
        if (axis) axes.push(axis);
    }
    return project(center(points), axes);
}
