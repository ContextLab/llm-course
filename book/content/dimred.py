# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "marimo>=0.25.2",
#     "bertopic>=0.17.4",
#     "datamapplot>=0.7.3",
#     "hdbscan>=0.8.44",
#     "hypertools>=1.2.1",
#     "matplotlib>=3.11",
#     "numpy>=2.5",
#     "plotly>=7.2",
#     "scikit-learn>=1.10",
#     "umap-learn>=0.6.1",
# ]
# ///

import marimo

__generated_with = "0.25.2"
app = marimo.App()


@app.cell
def _():
    import marimo as mo

    return (mo,)


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    # Dimensionality Reduction & Interactive Visualization

    **PSYC 51.17: Models of Language and Communication**

    **Companion to Lecture 13**

    ---

    ## Learning Objectives

    By the end of this session, you will:

    1. Apply PCA, t-SNE, and UMAP to reduce embedding dimensions
    2. Understand the trade-offs between different reduction methods
    3. Use HyperTools for quick, publication-ready visualizations
    4. Generate human-readable topic labels with BERTopic
    5. Create interactive visualizations with datamapplot

    ## Setup

    Read this page as is, or press **Open in molab** at the top to run and change the code. Nothing to install. The first run downloads the dataset (about 14 MB), and the whole notebook takes a few minutes to run.
    """)
    return


@app.cell
def _():
    import warnings
    warnings.filterwarnings('ignore')  # First, so it also covers the imports below

    import numpy as np
    import matplotlib.pyplot as plt
    import re
    from sklearn.datasets import fetch_20newsgroups
    from sklearn.feature_extraction.text import TfidfVectorizer, CountVectorizer
    from sklearn.decomposition import TruncatedSVD, PCA, LatentDirichletAllocation
    from sklearn.manifold import TSNE
    import umap
    import hdbscan
    from bertopic import BERTopic
    from bertopic.dimensionality import BaseDimensionalityReduction
    from bertopic.vectorizers import ClassTfidfTransformer
    import hypertools as hyp
    import datamapplot
    import textwrap

    np.random.seed(42)

    print("✓ All imports successful!")
    return (
        BERTopic,
        BaseDimensionalityReduction,
        ClassTfidfTransformer,
        CountVectorizer,
        LatentDirichletAllocation,
        PCA,
        TSNE,
        TfidfVectorizer,
        TruncatedSVD,
        datamapplot,
        fetch_20newsgroups,
        hdbscan,
        hyp,
        np,
        plt,
        re,
        textwrap,
        umap,
    )


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 1: Loading and Cleaning Data

    We'll use the **20 Newsgroups dataset** - a classic text classification benchmark. The raw data contains email artifacts (addresses, headers, quoted text) that we need to clean before analysis.
    """)
    return


@app.cell
def _(fetch_20newsgroups):
    # Select 8 diverse categories
    categories = [
        'sci.space',
        'sci.med',
        'rec.sport.hockey',
        'rec.sport.baseball',
        'talk.politics.misc',
        'talk.religion.misc',
        'comp.graphics',
        'comp.os.ms-windows.misc'
    ]

    print("Loading 20 Newsgroups dataset...")
    newsgroups = fetch_20newsgroups(
        subset='all',
        categories=categories,
        shuffle=True,
        random_state=42,
        remove=('headers', 'footers', 'quotes')
    )

    raw_documents = newsgroups.data
    all_labels = newsgroups.target
    label_names = newsgroups.target_names

    print(f"\n✓ Loaded {len(raw_documents)} documents across {len(categories)} categories")
    return all_labels, label_names, raw_documents


@app.cell
def _(all_labels, np, raw_documents, re, textwrap):
    def clean_text(text):
        """Clean text by removing email artifacts and non-readable content."""
        # Remove email addresses
        text = re.sub(r'\S+@\S+', '', text)
        # Remove URLs
        text = re.sub(r'http\S+|www\.\S+', '', text)
        # Remove file paths
        text = re.sub(r'[A-Za-z]:\\[\w\\]+', '', text)
        text = re.sub(r'/[\w/]+\.\w+', '', text)
        # Remove non-ASCII characters (garbage strings)
        text = text.encode('ascii', 'ignore').decode('ascii')
        # Remove sequences of consonants (gibberish like 'xvnzq')
        text = re.sub(r'\b[bcdfghjklmnpqrstvwxz]{5,}\b', '', text, flags=re.IGNORECASE)
        # Remove hex/base64 patterns
        text = re.sub(r'\b[0-9a-fA-F]{8,}\b', '', text)
        # Remove very long "words" (often encoded data)
        text = re.sub(r'\b\w{25,}\b', '', text)
        # Normalize whitespace
        text = re.sub(r'\s+', ' ', text).strip()
        return text

    print("Cleaning documents...")
    documents = [clean_text(doc) for doc in raw_documents]

    # Filter out empty or very short documents
    valid_mask = np.array([len(doc.split()) >= 10 for doc in documents])
    documents = [doc for doc, valid in zip(documents, valid_mask) if valid]
    labels = all_labels[valid_mask]

    print(f"✓ Cleaned {len(documents)} documents (removed {sum(~valid_mask)} short/empty docs)")

    # Show example
    print(f"\nExample document (first 300 chars):")
    print(textwrap.fill(documents[0][:300] + "...", 80))
    return documents, labels


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 2: Creating Embeddings (LSA vs LDA)

    We'll compare two classic approaches to document embeddings:

    - **LSA (Latent Semantic Analysis)**: TF-IDF + SVD - finds linear combinations of terms
    - **LDA (Latent Dirichlet Allocation)**: Probabilistic topic model - finds interpretable topics
    """)
    return


@app.cell
def _(TfidfVectorizer, TruncatedSVD, documents):
    # === LSA: TF-IDF + SVD ===
    print("=== LSA (Latent Semantic Analysis) ===")
    print("Creating TF-IDF matrix...")
    tfidf = TfidfVectorizer(
        max_features=5000,
        min_df=5,
        max_df=0.5,
        stop_words='english',
        token_pattern=r'\b[a-zA-Z]{3,}\b'  # Only alphabetic tokens, 3+ chars
    )
    tfidf_matrix = tfidf.fit_transform(documents)
    print(f"  TF-IDF matrix shape: {tfidf_matrix.shape}")

    # Reduce to 100D with SVD
    print("Reducing to 100 dimensions with SVD...")
    svd = TruncatedSVD(n_components=100, random_state=42)
    lsa_embeddings = svd.fit_transform(tfidf_matrix)

    print(f"  LSA embeddings shape: {lsa_embeddings.shape}")
    print(f"  Explained variance: {svd.explained_variance_ratio_.sum():.2%}")
    return (lsa_embeddings,)


@app.cell
def _(CountVectorizer, LatentDirichletAllocation, documents):
    # === LDA (Latent Dirichlet Allocation) ===
    print("\n=== LDA (Latent Dirichlet Allocation) ===")
    print("Creating count matrix for LDA...")

    # LDA needs raw counts, not TF-IDF
    count_vectorizer = CountVectorizer(
        max_features=5000,
        min_df=5,
        max_df=0.5,
        stop_words='english',
        token_pattern=r'\b[a-zA-Z]{3,}\b'
    )
    count_matrix = count_vectorizer.fit_transform(documents)
    print(f"  Count matrix shape: {count_matrix.shape}")

    # Fit LDA with 20 topics
    print("Fitting LDA (20 topics)...")
    lda = LatentDirichletAllocation(
        n_components=20,
        random_state=42,
        max_iter=10,  # Keep fast for demo
        learning_method='online'
    )
    lda_embeddings = lda.fit_transform(count_matrix)

    print(f"  LDA embeddings shape: {lda_embeddings.shape}")
    print(f"  (Each document is a distribution over {lda.n_components} topics)")
    return count_vectorizer, lda, lda_embeddings


@app.cell
def _(count_vectorizer, lda):
    # Show top words for each LDA topic
    print("\nLDA Topics (top 8 words each):")
    print("=" * 60)
    feature_names = count_vectorizer.get_feature_names_out()
    for topic_idx, topic in enumerate(lda.components_):
        _top_words = [feature_names[i] for i in topic.argsort()[:-9:-1]]
        print(f"Topic {topic_idx:2d}: {', '.join(_top_words)}")
    return


@app.cell
def _(mo):
    # Choose which embeddings to use for the rest of the notebook
    # Try switching between LSA and LDA to see the difference!
    embedding_choice = mo.ui.dropdown(options=['LSA', 'LDA'], value='LSA', label='Embeddings to visualize')
    embedding_choice
    return (embedding_choice,)


@app.cell
def _(embedding_choice, lda_embeddings, lsa_embeddings):
    embeddings = lsa_embeddings if embedding_choice.value == 'LSA' else lda_embeddings
    print(f"Using {embedding_choice.value} embeddings for visualization {embeddings.shape}")
    return (embeddings,)


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 💡 LSA vs LDA

    | Aspect | LSA | LDA |
    |--------|-----|-----|
    | **Method** | Matrix factorization (SVD) | Probabilistic generative model |
    | **Output** | Continuous latent dimensions | Topic distributions |
    | **Interpretability** | Dimensions are abstract | Topics have clear word lists |
    | **Speed** | Very fast | Slower (iterative) |
    | **Best for** | Downstream ML | Human-readable topics |
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 3: Quick Visualization with HyperTools

    [HyperTools](https://hypertools.readthedocs.io/) is a Python library for visualizing high-dimensional data. It automatically handles dimensionality reduction and creates publication-ready plots with minimal code.
    """)
    return


@app.cell
def _(embeddings, hyp, label_names, labels):
    # Create category labels for coloring ('talk.politics.misc' becomes 'politics')
    short_names = [name.removesuffix('.misc').split('.')[-1] for name in label_names]
    short_labels = [short_names[l] for l in labels]

    # HyperTools makes visualization easy - one line for PCA!
    print("Visualizing with HyperTools (PCA)...")
    hyp.plot(embeddings, '.', hue=short_labels, reduce='PCA', ndims=2,
             title='20 Newsgroups - PCA via HyperTools', legend=True, show=False)
    return short_labels, short_names


@app.cell
def _(embeddings, hyp, short_labels):
    # Switch to UMAP with one parameter change
    print("Visualizing with HyperTools (UMAP)...")
    hyp.plot(embeddings, '.', hue=short_labels, reduce='UMAP', ndims=2,
             title='20 Newsgroups - UMAP via HyperTools', legend=True,
             random_state=42, show=False)
    return


@app.cell
def _(embeddings, hyp, short_labels):
    # 3D visualization
    print("Interactive 3D visualization (rotate with mouse!)...")
    hyp.plot(embeddings, '.', hue=short_labels, reduce='UMAP', ndims=3,
             title='20 Newsgroups - 3D UMAP', legend=True,
             random_state=42, backend='plotly', show=False)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 💡 HyperTools Features

    HyperTools provides:

    - **One-liner visualizations**: Just `hyp.plot(data)` with optional parameters
    - **Multiple reducers**: PCA, t-SNE, UMAP, and more via `reduce=`
    - **2D and 3D**: Set `ndims=2` or `ndims=3`
    - **Automatic legends**: Pass `hue=` for categorical coloring
    - **Animations**: Visualize trajectories through high-dimensional space
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 4: Manual Dimensionality Reduction

    Let's understand what HyperTools is doing under the hood by applying each method manually.
    """)
    return


@app.cell
def _(mo):
    # UMAP settings to play with (the plots below update when you move a slider):
    # n_neighbors is how many neighbors each point looks at; min_dist is how tightly points may pack
    n_neighbors = mo.ui.slider(5, 50, step=5, value=15, label='n_neighbors', show_value=True)
    min_dist = mo.ui.slider(0.0, 0.9, step=0.1, value=0.1, label='min_dist', show_value=True)
    mo.vstack([n_neighbors, min_dist])
    return min_dist, n_neighbors


@app.cell
def _(
    PCA,
    TSNE,
    embeddings,
    labels,
    min_dist,
    n_neighbors,
    plt,
    short_names,
    umap,
):
    # Apply PCA manually
    print("Applying PCA...")
    pca = PCA(n_components=2, random_state=42)
    pca_2d = pca.fit_transform(embeddings)

    print(f"  Variance explained: {sum(pca.explained_variance_ratio_):.2%}")

    # Apply t-SNE manually
    print("\nApplying t-SNE...")
    tsne_2d = TSNE(n_components=2, perplexity=30, random_state=42).fit_transform(embeddings)
    print("  t-SNE complete!")

    # Apply UMAP manually
    print("\nApplying UMAP...")
    reducer = umap.UMAP(n_components=2, n_neighbors=n_neighbors.value, min_dist=min_dist.value,
                        metric='cosine', random_state=42)
    umap_2d = reducer.fit_transform(embeddings)
    print(f"  UMAP complete!")

    # Compare side-by-side
    _fig, axes = plt.subplots(1, 3, figsize=(16, 6))

    for _ax, coords, title in zip(axes, [pca_2d, tsne_2d, umap_2d], ['PCA', 't-SNE', 'UMAP']):
        for i, _name in enumerate(short_names):
            mask = labels == i
            _ax.scatter(coords[mask, 0], coords[mask, 1], 
                       label=_name, alpha=0.6, s=8)
        _ax.set_title(title, fontsize=14, fontweight='bold')

    axes[1].legend(loc='upper center', bbox_to_anchor=(0.5, -0.08), ncol=4, fontsize=11, markerscale=3)
    plt.tight_layout()
    plt.show()
    return (umap_2d,)


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 💡 Discussion: PCA vs t-SNE and UMAP

    - **PCA** finds linear projections that maximize variance
    - **t-SNE** and **UMAP** preserve local neighborhood structure
    - Notice how t-SNE and UMAP create tighter, more separated clusters
    - Do similar categories (such as baseball and hockey) end up near each other? UMAP often does this, but not always
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 5: HDBSCAN Clustering

    HDBSCAN automatically finds clusters without specifying k. It works especially well with UMAP embeddings.
    """)
    return


@app.cell
def _(hdbscan, plt, umap_2d):
    # Apply HDBSCAN to UMAP embeddings
    print("Applying HDBSCAN clustering...")
    clusterer = hdbscan.HDBSCAN(
        min_cluster_size=50,
        metric='euclidean',
        cluster_selection_method='eom',
        prediction_data=True
    )
    cluster_labels = clusterer.fit_predict(umap_2d)

    n_clusters = len(set(cluster_labels)) - (1 if -1 in cluster_labels else 0)
    n_noise = sum(cluster_labels == -1)

    print(f"\n✓ Found {n_clusters} clusters")
    print(f"✓ Noise points: {n_noise} ({n_noise/len(cluster_labels):.1%})")

    # Plot clusters
    _fig, _ax = plt.subplots(figsize=(10, 8))
    noise = cluster_labels == -1
    _ax.scatter(umap_2d[noise, 0], umap_2d[noise, 1], c='lightgray', alpha=0.6, s=20, label='Noise')
    scatter = _ax.scatter(umap_2d[~noise, 0], umap_2d[~noise, 1],
                         c=cluster_labels[~noise], cmap='nipy_spectral', alpha=0.6, s=20)
    _ax.legend()
    _ax.set_title(f'HDBSCAN Clusters (n={n_clusters})', fontsize=14, fontweight='bold')
    plt.colorbar(scatter, label='Cluster')
    plt.tight_layout()
    plt.show()
    return (clusterer,)


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 6: BERTopic for Human-Readable Labels

    BERTopic generates interpretable topic labels by finding the most representative words in each cluster using c-TF-IDF.
    """)
    return


@app.cell
def _(
    BERTopic,
    BaseDimensionalityReduction,
    ClassTfidfTransformer,
    CountVectorizer,
    clusterer,
    documents,
    hdbscan,
    umap_2d,
):
    # Create a custom vectorizer with strict filtering for clean topic words
    vectorizer = CountVectorizer(
        stop_words='english',
        min_df=5,
        max_df=0.5,
        token_pattern=r'\b[a-zA-Z]{3,15}\b',  # Only 3-15 char alphabetic words
        ngram_range=(1, 1)
    )

    # Create BERTopic model. BERTopic normally runs its own UMAP first; we skip that step
    # and give it our 2D UMAP coordinates, so its topics are the clusters from Part 5.
    print("Creating BERTopic model...")
    topic_model = BERTopic(
        umap_model=BaseDimensionalityReduction(),
        hdbscan_model=hdbscan.HDBSCAN(**clusterer.get_params()),
        vectorizer_model=vectorizer,
        ctfidf_model=ClassTfidfTransformer(reduce_frequent_words=True),
        calculate_probabilities=False,
        verbose=False
    )

    # Fit with our UMAP coordinates
    topics, _ = topic_model.fit_transform(documents, embeddings=umap_2d)

    # Get topic info
    topic_info = topic_model.get_topic_info()
    print("\n✓ BERTopic model created!")
    print(f"\nTopic Summary:")
    print(topic_info[['Topic', 'Count', 'Name']].head(15).to_string(index=False))
    return topic_info, topic_model, topics


@app.cell
def _(topic_model, topics):
    # Show top words for each topic
    print("\nTop Words per Topic:")
    print("=" * 60)
    for topic_id in sorted(set(topics)):
        if topic_id == -1:
            continue
        words = topic_model.get_topic(topic_id)
        if words:
            _top_words = ', '.join([w[0] for w in words[:8]])
            print(f"\nTopic {topic_id}: {_top_words}")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 💡 Discussion: Topic Quality

    - Are the topics interpretable? Can you guess what each topic is about?
    - Do the BERTopic clusters align with the original newsgroup categories?
    - Compare Topic words to the category names - how well do they match?
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 7: Interactive Visualization with datamapplot

    datamapplot creates beautiful, interactive visualizations. Each point is one document, and each label is a BERTopic topic.
    """)
    return


@app.cell
def _(documents, topic_info, topics):
    # Create labels for datamapplot
    print(f"Preparing {len(documents)} documents for visualization...")

    topic_names = []
    for t in topics:
        if t == -1:
            topic_names.append("Noise")
        else:
            info = topic_info.loc[topic_info.Topic == t, 'Name'].values
            if len(info) > 0:
                _name = info[0]
                # Simplify the name (remove topic ID prefix)
                topic_names.append(_name.split('_', 1)[-1] if '_' in _name else _name)
            else:
                topic_names.append(f"Topic {t}")

    # Truncate documents for hover text
    hover_texts = [doc[:250] + "..." if len(doc) > 250 else doc for doc in documents]

    print(f"✓ Prepared {len(topic_names)} labels")
    return hover_texts, topic_names


@app.cell
def _(datamapplot, documents, hover_texts, topic_names, umap_2d):
    # Create interactive plot
    print("Creating interactive visualization...")

    plot = datamapplot.create_interactive_plot(
        umap_2d,
        topic_names,
        hover_text=hover_texts,
        title="20 Newsgroups: Interactive Topic Map",
        sub_title=f"{len(documents)} documents, labeled by topic",
        enable_search=True,
        noise_label="Noise",
        darkmode=False,
        point_size_scale=8  # Scale point size for visibility
    )

    print("\n✓ Interactive plot ready!")
    print("  - Hover over points to see document text")
    print("  - Use the search bar to find specific topics")
    print("  - Scroll to zoom in/out")

    # Display the plot
    plot
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Summary

    | Method | Pros | Cons | Best For |
    |--------|------|------|----------|
    | **PCA** | Fast, deterministic, interpretable | Linear only, misses clusters | Quick exploration, preprocessing |
    | **t-SNE** | Beautiful cluster visualizations | Slow, layout depends on the random seed | Publication-quality figures |
    | **UMAP** | Fast, scalable, keeps some global structure | Less interpretable, layout depends on the random seed | Interactive dashboards, ML pipelines |
    | **HyperTools** | One-liner code, handles everything | Less customizable | Rapid prototyping, teaching |

    ### Best Practice Workflow

    ```
    Raw Text
          ↓
    Clean & Preprocess (remove garbage)
          ↓
    Embed (TF-IDF or sentence-transformers)
          ↓
    Reduce (UMAP to 2D)
          ↓
    Cluster (HDBSCAN)
          ↓
    Label (BERTopic)
          ↓
    Visualize (HyperTools or datamapplot)
    ```
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Further Exploration

    Try these exercises on your own:

    1. **Hyperparameter tuning**: Change `n_neighbors` and `min_dist` in UMAP with the sliders in Part 4. How do the clusters change?

    2. **Different embeddings**: Use `hyp.plot()` with different `reduce=` options: 'PCA', 'TSNE', 'UMAP', 'MDS', 'Isomap'. (MDS is very slow with this many documents. Try it on the first 1,000: `embeddings[:1000]` and `short_labels[:1000]`.)

    3. **3D exploration**: Use HyperTools' 3D mode to explore the data from different angles

    4. **Compare with ground truth**: How well do BERTopic clusters align with the original newsgroup labels?
    """)
    return


if __name__ == "__main__":
    app.run()
