#!/usr/bin/env python3
"""
Generate dimensionality reduction visualization figures for Lecture 13.

Creates PNG figures showing 20 Newsgroups embeddings projected to 2D
using various dimensionality reduction techniques. Uses Avenir font to match slide theme.

Usage:
    uv run --with matplotlib --with scikit-learn --with umap-learn generate_dimred_figures.py

Output:
    figures/pca_visualization.png
    figures/tsne_visualization.png
    figures/umap_visualization.png
    figures/matrix_factorization_grid.png
    figures/manifold_learning_grid.png
"""

import os
import time
import numpy as np
import matplotlib

matplotlib.use("Agg")  # Headless backend
import matplotlib.pyplot as plt
from sklearn.datasets import fetch_20newsgroups
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.decomposition import (
    TruncatedSVD,
    PCA,
    FastICA,
    FactorAnalysis,
    NMF,
)
from sklearn.preprocessing import normalize
from sklearn.manifold import TSNE, MDS, Isomap, SpectralEmbedding
import warnings

warnings.filterwarnings("ignore")

# Set random seed for reproducibility
np.random.seed(42)

# Font configuration - use Avenir to match slide theme
FONT_FAMILY = ["Avenir", "Avenir Next", "Helvetica Neue", "DejaVu Sans", "sans-serif"]
plt.rcParams["font.family"] = FONT_FAMILY
plt.rcParams["font.size"] = 14
plt.rcParams["axes.titlesize"] = 18
plt.rcParams["axes.labelsize"] = 16  # Increased for x/y labels
plt.rcParams["legend.fontsize"] = 14  # Increased legend font size

# Categories for 20 Newsgroups
CATEGORIES = [
    "sci.space",
    "sci.med",
    "rec.sport.hockey",
    "rec.sport.baseball",
    "talk.politics.misc",
    "talk.religion.misc",
    "comp.graphics",
    "comp.os.ms-windows.misc",
]

# Shortened category names for legend
CATEGORY_SHORT_NAMES = {
    "sci.space": "Space",
    "sci.med": "Medicine",
    "rec.sport.hockey": "Hockey",
    "rec.sport.baseball": "Baseball",
    "talk.politics.misc": "Politics",
    "talk.religion.misc": "Religion",
    "comp.graphics": "Graphics",
    "comp.os.ms-windows.misc": "Windows",
}

# Color palette (Dartmouth-inspired with good contrast)
COLORS = [
    "#00693e",  # Dartmouth Green
    "#267aba",  # Blue
    "#ffa00f",  # Orange
    "#9d162e",  # Red
    "#8a6996",  # Purple
    "#a5d75f",  # Light Green
    "#003c73",  # Navy
    "#d94415",  # Burnt Orange
]


def load_data():
    """Load 20 Newsgroups dataset and create embeddings."""
    print("Loading 20 Newsgroups dataset...")
    newsgroups = fetch_20newsgroups(
        subset="all",
        categories=CATEGORIES,
        shuffle=True,
        random_state=42,
        remove=("headers", "footers", "quotes"),
    )

    documents = newsgroups.data
    labels = newsgroups.target
    label_names = newsgroups.target_names

    print(f"  Loaded {len(documents)} documents across {len(CATEGORIES)} categories")

    # Create TF-IDF embeddings
    print("Creating TF-IDF embeddings...")
    tfidf = TfidfVectorizer(
        max_features=5000, min_df=5, max_df=0.5, stop_words="english"
    )
    tfidf_matrix = tfidf.fit_transform(documents)

    # Some posts have no words left once the headers and quotes are gone
    has_words = tfidf_matrix.getnnz(axis=1) > 0
    tfidf_matrix, labels = tfidf_matrix[has_words], labels[has_words]

    # Reduce to 100D for faster processing
    print("Reducing to 100 dimensions with SVD...")
    svd = TruncatedSVD(n_components=100, random_state=42)
    embeddings = normalize(svd.fit_transform(tfidf_matrix))  # ignore document length

    print(f"  Embeddings shape: {embeddings.shape}")
    print(f"  Explained variance: {svd.explained_variance_ratio_.sum():.2%}")

    return embeddings, labels, label_names, tfidf_matrix


def draw_points(ax, coords_2d, labels, size, crop=1):
    """Scatter the documents in random order, so no category hides the others."""
    order = np.random.default_rng(0).permutation(len(labels))
    ax.scatter(
        coords_2d[order, 0],
        coords_2d[order, 1],
        c=[COLORS[i % len(COLORS)] for i in labels[order]],
        alpha=0.7,
        s=size,
        edgecolors="none",
    )

    # A few outliers can squash everything else, so leave out the most extreme
    # crop% of the documents along each axis
    for coords, set_lim in ((coords_2d[:, 0], ax.set_xlim), (coords_2d[:, 1], ax.set_ylim)):
        low, high = np.percentile(coords, [crop / 2, 100 - crop / 2])
        pad = 0.05 * (high - low)
        set_lim(low - pad, high + pad)

    ax.patch.set_alpha(0.0)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.set_xticks([])
    ax.set_yticks([])


def add_legend(target, label_names, **kwargs):
    """Add a legend with large dots, readable from the back of the room."""
    handles = [
        plt.Line2D([], [], marker="o", ls="", ms=15, color=COLORS[i % len(COLORS)],
                   label=CATEGORY_SHORT_NAMES.get(name, name))
        for i, name in enumerate(label_names)
    ]
    target.legend(handles=handles, frameon=False, handletextpad=0.2, **kwargs)


def save(fig, filename):
    fig.patch.set_alpha(0.0)
    fig.savefig(filename, dpi=150, bbox_inches="tight", transparent=True)
    plt.close(fig)
    print(f"  Saved: {filename}")


def create_scatter_plot(coords_2d, labels, label_names, filename, crop=1):
    """Create and save one wide scatter plot with a transparent background."""
    fig, ax = plt.subplots(figsize=(12, 5.4))
    draw_points(ax, coords_2d, labels, 22, crop)
    ax.set_xlabel("Dimension 1", fontsize=22)
    ax.set_ylabel("Dimension 2", fontsize=22)
    add_legend(ax, label_names, loc="center left", bbox_to_anchor=(1.0, 0.5), fontsize=24)
    save(fig, filename)


def timed_fit(model, X):
    start = time.perf_counter()
    coords_2d = model.fit_transform(X)
    print(f"  {type(model).__name__}: {len(coords_2d)} documents in {time.perf_counter() - start:.2f} s")
    return coords_2d


def apply_pca(embeddings, labels, label_names, output_dir):
    """Apply PCA and create visualization."""
    pca = PCA(n_components=2, random_state=42)
    coords_2d = timed_fit(pca, embeddings)
    print(f"  Variance explained: {pca.explained_variance_ratio_.sum():.2%}")
    create_scatter_plot(coords_2d, labels, label_names, os.path.join(output_dir, "pca_visualization.png"))


def apply_tsne(embeddings, labels, label_names, output_dir):
    """Apply t-SNE and create visualization."""
    tsne = TSNE(n_components=2, perplexity=30, random_state=42, init="pca")
    coords_2d = timed_fit(tsne, embeddings)
    create_scatter_plot(coords_2d, labels, label_names, os.path.join(output_dir, "tsne_visualization.png"))


def make_umap():
    import umap

    return umap.UMAP(n_components=2, n_neighbors=15, min_dist=0.1, metric="cosine",
                     random_state=42, n_jobs=1)


def apply_umap(embeddings, labels, label_names, output_dir):
    """Apply UMAP and create visualization."""
    coords_2d = timed_fit(make_umap(), embeddings)
    create_scatter_plot(coords_2d, labels, label_names, os.path.join(output_dir, "umap_visualization.png"), crop=4)


def create_matrix_factorization_grid(embeddings, labels, label_names, tfidf_matrix, output_dir):
    """Compare matrix factorization methods, side by side."""
    methods = [
        ("PCA", PCA(n_components=2, random_state=42), embeddings),
        ("ICA", FastICA(n_components=2, random_state=42, max_iter=500), embeddings),
        ("Factor Analysis", FactorAnalysis(n_components=2, random_state=42), embeddings),
        # NMF needs non-negative numbers, so it gets the word weights themselves
        ("NMF", NMF(n_components=2, random_state=42, max_iter=500, init="nndsvd"), tfidf_matrix),
    ]
    fig, axes = plt.subplots(1, 4, figsize=(16, 4.6), layout="constrained")
    for ax, (name, model, X) in zip(axes, methods):
        draw_points(ax, timed_fit(model, X), labels, size=9)
        ax.set_title(name, fontweight="bold", fontsize=25)
    add_legend(fig, label_names, loc="outside lower center", ncols=4, fontsize=25)
    save(fig, os.path.join(output_dir, "matrix_factorization_grid.png"))


def create_manifold_learning_grid(embeddings, labels, label_names, output_dir):
    """Compare manifold learning methods, side by side."""
    # MDS is slow, so use some of the documents
    keep = np.random.default_rng(42).choice(len(embeddings), 1500, replace=False)
    X, y = embeddings[keep], labels[keep]
    methods = [
        ("MDS", MDS(n_components=2, random_state=42, normalized_stress="auto", n_init=1, max_iter=300)),
        ("Isomap", Isomap(n_components=2, n_neighbors=10)),
        ("Spectral Embedding", SpectralEmbedding(n_components=2, random_state=42, n_neighbors=50)),
        ("t-SNE", TSNE(n_components=2, perplexity=30, random_state=42, init="pca")),
        ("UMAP", make_umap()),
    ]
    fig, axes = plt.subplots(2, 3, figsize=(16, 7.6), layout="constrained")
    axes = axes.flatten()
    for ax, (name, model) in zip(axes, methods):
        draw_points(ax, timed_fit(model, X), y, size=22, crop=5 if name == "UMAP" else 1)
        ax.set_title(name, fontweight="bold", fontsize=25)
    axes[5].axis("off")
    add_legend(axes[5], label_names, loc="center", ncols=2, fontsize=25, columnspacing=1)
    save(fig, os.path.join(output_dir, "manifold_learning_grid.png"))


def main():
    """Main function to generate all figures."""
    # Get script directory
    script_dir = os.path.dirname(os.path.abspath(__file__))
    output_dir = os.path.join(script_dir, "figures")

    # Create output directory
    os.makedirs(output_dir, exist_ok=True)
    print(f"Output directory: {output_dir}\n")

    # Load data and create embeddings
    embeddings, labels, label_names, tfidf_matrix = load_data()

    # Apply each dimensionality reduction technique
    apply_pca(embeddings, labels, label_names, output_dir)
    apply_tsne(embeddings, labels, label_names, output_dir)
    apply_umap(embeddings, labels, label_names, output_dir)

    # Create comparison grids
    create_matrix_factorization_grid(
        embeddings, labels, label_names, tfidf_matrix, output_dir
    )
    create_manifold_learning_grid(embeddings, labels, label_names, output_dir)

    print("\n" + "=" * 50)
    print("All figures generated successfully!")
    print("=" * 50)

    # List output files
    print("\nGenerated files:")
    for f in sorted(os.listdir(output_dir)):
        if f.endswith(".png"):
            filepath = os.path.join(output_dir, f)
            size_kb = os.path.getsize(filepath) / 1024
            print(f"  {f} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
