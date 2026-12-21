"""Reference values for tests/test-embeddings-clustering.mjs, from scikit-learn and umap-learn.

    python tests/embeddings-reference.py      (needs scikit-learn and umap-learn)

Input: the vectors shipped with the demo (demos/embeddings/data/things.i8). Output: tests/embeddings-reference.json
"""
import json
from pathlib import Path

import numpy as np
import sklearn
import umap
from scipy.stats import spearmanr
from sklearn.cluster import DBSCAN, AgglomerativeClustering, KMeans
from sklearn.decomposition import PCA
from sklearn.manifold import TSNE
from sklearn.metrics import adjusted_rand_score, pairwise_distances, silhouette_score
from sklearn.neighbors import NearestNeighbors
from umap.umap_ import find_ab_params, fuzzy_simplicial_set

here = Path(__file__).parent
data = here.parent / "demos/embeddings/data"
X = np.fromfile(data / "things.i8", dtype="int8").reshape(-1, 384).astype("float64")
X /= np.linalg.norm(X, axis=1, keepdims=True)
kinds = [t["kind"] for t in json.loads((data / "things.json").read_text())["texts"]]
D = pairwise_distances(X)
pairs = np.triu_indices(len(X), 1)


def kept(Y, k=10):
    near = [NearestNeighbors(n_neighbors=k).fit(Z).kneighbors(return_distance=False) for Z in (X, Y)]
    return float(np.mean([len(set(a) & set(b)) / k for a, b in zip(*near)]))


def scores(Y):
    return {"kept": kept(Y), "agreement": float(spearmanr(D[pairs], pairwise_distances(Y)[pairs]).statistic)}


pca = PCA(3, svd_solver="full").fit(X)  # the default picks an approximate solver at this size
Y = pca.transform(X)
out = {"versions": {"scikit-learn": sklearn.__version__, "umap-learn": umap.__version__},
       "pca": {"shares": pca.explained_variance_ratio_.tolist(), "abs_scores": np.abs(Y[:5]).tolist(), **scores(Y)}}
for dims in (2, 3):
    model = TSNE(dims, perplexity=30, method="exact", init="pca", random_state=0)
    out[f"tsne{dims}"] = {"divergence": float(model.fit(X).kl_divergence_), **scores(model.embedding_)}
    Y = umap.UMAP(n_components=dims, init="pca", random_state=0).fit_transform(X)
    out[f"umap{dims}"] = scores(Y)
out["curve"] = {str(m): [float(v) for v in find_ab_params(1.0, m)] for m in (0.0, 0.1, 0.5, 0.99)}
graph = fuzzy_simplicial_set(X, 15, np.random.RandomState(0), "euclidean")[0]
out["graph"] = {"edges": int((graph > 0).sum()), "sum": float(graph.sum())}
means = KMeans(14, n_init=10, random_state=0).fit(X)
out["kmeans14"] = {"inertia": float(means.inertia_), "labels": means.labels_.tolist(),
                   "silhouette": float(silhouette_score(X, means.labels_)), "match": float(adjusted_rand_score(kinds, means.labels_))}
out["dbscan"] = {"eps": 1.05, "min_samples": 5, "labels": DBSCAN(eps=1.05, min_samples=5).fit(X).labels_.tolist()}
for linkage in ("average", "single", "complete"):
    out[linkage] = AgglomerativeClustering(14, linkage=linkage).fit_predict(X).tolist()
(here / "embeddings-reference.json").write_text(json.dumps(out))
