/** K-means, DBSCAN and hierarchical clustering, plus the silhouette score. */

export class ClusteringEngine {
    /** @param {() => number} random pass a seeded generator for repeatable k-means */
    constructor(random = Math.random) {
        this.random = random;
        this.clusters = null;
        this.centroids = null;
    }

    /**
     * Cluster data points
     */
    async cluster(data, method, params) {
        let clusters;
        switch (method) {
            case 'kmeans':
                clusters = await this.kmeans(data, params.k);
                break;
            case 'dbscan':
                clusters = await this.dbscan(data, params.eps, params.minSamples);
                break;
            default:
                throw new Error(`Unknown clustering method: ${method}`);
        }

        this.clusters = clusters;
        return clusters;
    }

    /**
     * K-means clustering: the best of several k-means++ starts (lowest inertia).
     */
    async kmeans(data, k, maxIterations = 100, restarts = 10) {
        if (k > data.length) throw new Error(`Cannot make ${k} clusters from ${data.length} points.`);
        let best = null;
        for (let attempt = 0; attempt < restarts; attempt++) {
            const result = this.kmeansOnce(data, k, maxIterations);
            if (!best || result.inertia < best.inertia) best = result;
            await new Promise(resolve => setTimeout(resolve, 0)); // let messages through
        }
        this.centroids = best.centroids;
        this.inertia = best.inertia;
        return best.assignments;
    }

    kmeansOnce(data, k, maxIterations) {
        const n = data.length;
        const d = data[0].length;
        let centroids = this.initializeCentroidsKMeansPlusPlus(data, k);
        let assignments = null;
        let inertia = 0;

        for (let iteration = 0; iteration < maxIterations; iteration++) {
            // Assignment step: each point joins its nearest centroid
            const next = Array(n);
            const gaps = Array(n);
            for (let i = 0; i < n; i++) {
                let minDist = Infinity;
                for (let j = 0; j < k; j++) {
                    const dist = this.squaredDistance(data[i], centroids[j]);
                    if (dist < minDist) { minDist = dist; next[i] = j; }
                }
                gaps[i] = minDist;
            }
            inertia = gaps.reduce((sum, gap) => sum + gap, 0);
            if (assignments && next.every((val, idx) => val === assignments[idx])) break;
            assignments = next;

            // Update step: move each centroid to the mean of its points
            const counts = Array(k).fill(0);
            const sums = Array.from({ length: k }, () => new Float64Array(d));
            for (let i = 0; i < n; i++) {
                const sum = sums[assignments[i]];
                counts[assignments[i]]++;
                for (let j = 0; j < d; j++) sum[j] += data[i][j];
            }
            centroids = sums.map((sum, c) => {
                if (counts[c] > 0) return Array.from(sum, (v) => v / counts[c]);
                // An empty cluster restarts at the point that is worst served now
                const farthest = gaps.indexOf(Math.max(...gaps));
                gaps[farthest] = -1;
                return Array.from(data[farthest]);
            });
        }
        return { assignments, centroids, inertia };
    }

    /**
     * K-means++ initialization
     */
    initializeCentroidsKMeansPlusPlus(data, k) {
        const n = data.length;
        const centroids = [Array.from(data[Math.floor(this.random() * n)])];
        const nearest = Array(n).fill(Infinity); // squared distance to the nearest centroid so far
        while (centroids.length < k) {
            const latest = centroids[centroids.length - 1];
            let total = 0;
            for (let j = 0; j < n; j++) {
                nearest[j] = Math.min(nearest[j], this.squaredDistance(data[j], latest));
                total += nearest[j];
            }
            // Choose the next centroid with probability proportional to squared distance
            let threshold = this.random() * total;
            let chosen = n - 1;
            for (let j = 0; j < n; j++) {
                threshold -= nearest[j];
                if (threshold < 0) { chosen = j; break; }
            }
            centroids.push(Array.from(data[chosen]));
        }
        return centroids;
    }

    /**
     * DBSCAN clustering. As in scikit-learn, minSamples counts the point itself.
     * Returns 0 for noise and 1, 2, ... for clusters.
     */
    async dbscan(data, eps, minSamples, distance) {
        const n = data.length;
        const labels = Array(n).fill(-1); // -1 means unclassified
        let clusterId = 0;

        // Compute all pairwise distances (can be optimized with spatial indexing)
        const neighbors = this.findNeighbors(data, eps, distance);

        for (let i = 0; i < n; i++) {
            if (labels[i] !== -1) continue; // Already classified

            const neighborIndices = neighbors[i];

            if (neighborIndices.length + 1 < minSamples) {
                labels[i] = -2; // Mark as noise
                continue;
            }

            // Start new cluster
            clusterId++;
            labels[i] = clusterId;

            // Expand cluster
            const seeds = [...neighborIndices];
            const queued = new Set(seeds);
            let seedIdx = 0;

            while (seedIdx < seeds.length) {
                const current = seeds[seedIdx];

                if (labels[current] === -2) {
                    // Change noise to border point
                    labels[current] = clusterId;
                } else if (labels[current] === -1) {
                    // Unclassified point
                    labels[current] = clusterId;

                    const currentNeighbors = neighbors[current];
                    if (currentNeighbors.length + 1 >= minSamples) {
                        // Add neighbors to seeds
                        for (let j = 0; j < currentNeighbors.length; j++) {
                            if (!queued.has(currentNeighbors[j])) {
                                queued.add(currentNeighbors[j]);
                                seeds.push(currentNeighbors[j]);
                            }
                        }
                    }
                }

                seedIdx++;
            }

            // Allow UI to update
            if (i % 10 === 0) {
                await new Promise(resolve => setTimeout(resolve, 0));
            }
        }

        // Convert noise points (-2) to cluster 0, and renumber clusters
        const uniqueClusters = new Set(labels.filter(l => l > 0));
        const clusterMap = {};
        let newId = 1;

        uniqueClusters.forEach(id => {
            clusterMap[id] = newId++;
        });

        return labels.map(label => {
            if (label === -1 || label === -2) return 0; // Noise
            return clusterMap[label];
        });
    }

    /**
     * Find neighbors within epsilon distance
     */
    findNeighbors(data, eps, distance = (i, j) => this.euclideanDistance(data[i], data[j])) {
        const neighbors = data.map(() => []);
        for (let i = 0; i < data.length; i++) {
            for (let j = i + 1; j < data.length; j++) {
                if (distance(i, j) <= eps) {
                    neighbors[i].push(j);
                    neighbors[j].push(i);
                }
            }
        }
        return neighbors;
    }

    /**
     * Euclidean distance between two points
     */
    euclideanDistance(a, b) {
        return Math.sqrt(this.squaredDistance(a, b));
    }

    squaredDistance(a, b) {
        let sum = 0;
        for (let i = 0; i < a.length; i++) {
            const diff = a[i] - b[i];
            sum += diff * diff;
        }
        return sum;
    }

    /**
     * Get cluster statistics
     */
    getClusterStats() {
        if (!this.clusters) {
            return null;
        }

        const stats = {};
        this.clusters.forEach((cluster, idx) => {
            if (!stats[cluster]) {
                stats[cluster] = {
                    count: 0,
                    points: []
                };
            }
            stats[cluster].count++;
            stats[cluster].points.push(idx);
        });

        return stats;
    }

    /**
     * Mean silhouette: how much closer points are to their own cluster than to
     * the next one (-1 to 1). A point alone in its cluster scores 0, following
     * Rousseeuw (1987) and scikit-learn. NaN when there is only one cluster.
     * @param distance optional (i, j) => distance, to reuse a distance matrix
     */
    computeSilhouetteScore(data, clusters, distance = (i, j) => this.euclideanDistance(data[i], data[j])) {
        const n = data.length;
        const ids = [...new Set(clusters)];
        if (ids.length < 2) return NaN;
        const index = clusters.map((c) => ids.indexOf(c));
        const sizes = ids.map((_, c) => index.filter((v) => v === c).length);
        let total = 0;
        for (let i = 0; i < n; i++) {
            const own = index[i];
            if (sizes[own] === 1) continue;
            const sums = new Float64Array(ids.length);
            for (let j = 0; j < n; j++) if (j !== i) sums[index[j]] += distance(i, j);
            const a = sums[own] / (sizes[own] - 1);
            let b = Infinity;
            for (let c = 0; c < ids.length; c++) if (c !== own) b = Math.min(b, sums[c] / sizes[c]);
            total += Math.max(a, b) > 0 ? (b - a) / Math.max(a, b) : 0;
        }
        return total / n;
    }

    /**
     * Hierarchical clustering: start with every point alone and keep merging the
     * two closest clusters until k are left. After a merge, distances are updated
     * with the Lance-Williams rules, so the vectors are read only once.
     */
    async hierarchicalClustering(data, k, linkage = 'average', distance = (i, j) => this.euclideanDistance(data[i], data[j])) {
        const n = data.length;
        const D = new Float64Array(n * n);
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) D[i * n + j] = D[j * n + i] = distance(i, j);
        const members = Array.from({ length: n }, (_, i) => [i]);
        const alive = new Set(members.keys());
        const closest = (i) => {
            let best = -1;
            for (const j of alive) if (j !== i && (best < 0 || D[i * n + j] < D[i * n + best])) best = j;
            return best;
        };
        const near = Array.from({ length: n }, (_, i) => closest(i));

        while (alive.size > k) {
            let i = -1;
            for (const c of alive) if (i < 0 || D[c * n + near[c]] < D[i * n + near[i]]) i = c;
            const j = near[i];
            const ni = members[i].length, nj = members[j].length;
            alive.delete(j);
            for (const c of alive) {
                if (c === i) continue;
                const a = D[i * n + c], b = D[j * n + c];
                D[i * n + c] = D[c * n + i] = linkage === 'single' ? Math.min(a, b)
                    : linkage === 'complete' ? Math.max(a, b) : (ni * a + nj * b) / (ni + nj);
            }
            members[i] = members[i].concat(members[j]);
            if (alive.size < 2) break;
            for (const c of alive) {
                if (c === i || near[c] === i || near[c] === j) near[c] = closest(c);
                else if (D[c * n + i] < D[c * n + near[c]]) near[c] = i;
            }
            if (alive.size % 100 === 0) await new Promise(resolve => setTimeout(resolve, 0)); // let messages through
        }

        const assignments = Array(n);
        [...alive].forEach((c, cluster) => members[c].forEach((point) => { assignments[point] = cluster; }));
        return assignments;
    }

    /**
     * Distance between two clusters, computed directly from their points
     */
    clusterDistance(cluster1, cluster2, data, linkage) {
        if (linkage === 'single') {
            // Minimum distance
            let minDist = Infinity;
            for (let i of cluster1.points) {
                for (let j of cluster2.points) {
                    const dist = this.euclideanDistance(data[i], data[j]);
                    minDist = Math.min(minDist, dist);
                }
            }
            return minDist;
        } else if (linkage === 'complete') {
            // Maximum distance
            let maxDist = 0;
            for (let i of cluster1.points) {
                for (let j of cluster2.points) {
                    const dist = this.euclideanDistance(data[i], data[j]);
                    maxDist = Math.max(maxDist, dist);
                }
            }
            return maxDist;
        } else {
            // Average linkage
            let totalDist = 0;
            let count = 0;
            for (let i of cluster1.points) {
                for (let j of cluster2.points) {
                    totalDist += this.euclideanDistance(data[i], data[j]);
                    count++;
                }
            }
            return totalDist / count;
        }
    }

    /**
     * Compute centroid of cluster
     */
    computeCentroid(pointIndices, data) {
        const d = data[0].length;
        const centroid = Array(d).fill(0);

        pointIndices.forEach(idx => {
            for (let j = 0; j < d; j++) {
                centroid[j] += data[idx][j];
            }
        });

        return centroid.map(val => val / pointIndices.length);
    }
}
