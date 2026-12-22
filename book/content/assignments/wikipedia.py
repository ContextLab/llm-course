# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["marimo>=0.25.2", "marimo-grader-client>=0.2.4", "mograder>=0.3.28", "datamapplot>=0.2.2", "gensim>=4.4.0", "hdbscan>=0.8.44", "matplotlib>=3.11.2", "numpy>=2.5.5", "pandas>=3.1.2", "scikit-learn>=1.10.0", "sentence-transformers>=6.3.0", "torch>=2.16.0", "tqdm>=4.70.2", "umap-learn>=0.6.1"]
# ///

import marimo

__generated_with = "0.25.2"
app = marimo.App()


@app.cell
def _():
    import marimo as mo

    return (mo,)


@app.cell
def _():
    from marimo_grader_client import Grader

    g = Grader()
    return (g,)


@app.cell
def _(g):
    g.signin_button()
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    # Assignment 3: Exploring Document Embeddings

    **PSYC 51.17: Models of Language and Communication**

    **Due:** February 10, 2027 at 11:59 PM EST

    ---

    ## Overview

    *"You shall know a word by the company it keeps."* - J.R. Firth, 1957

    In this assignment, you will explore how machines represent the meaning of documents. Working with Wikipedia articles, you will:

    - Implement ~10 different embedding approaches (classical to modern)
    - Create visualizations using UMAP, clustering, and DataMapPlot
    - Evaluate embeddings through a document matching task
    - Reflect critically on what different methods capture about meaning

    ---

    ## Table of Contents

    1. [Setup and Data Loading](#setup-and-data-loading)
    2. [Part 1: Implement Embedding Methods (40 pts)](#part-1-implement-embedding-methods-40-points)
    3. [Part 2: Visualization (25 pts)](#part-2-visualization-25-points)
    4. [Part 3: Document Matching Evaluation (20 pts)](#part-3-document-matching-evaluation-20-points)
    5. [Part 4: Reflection Essays (15 pts)](#part-4-reflection-essays-15-points)
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Setup and Data Loading

    This notebook lists the packages it needs, so there is nothing to install. To use another package, add it in the Packages panel.

    When you add code, keep two marimo rules in mind:

    - Each variable can be defined in only one cell. Start a name with an underscore (`_i`, `_fig`) to keep it private to its cell.
    - When you run a cell, marimo also reruns every cell that uses its variables. If that is slow, set **On cell change** to **lazy** in the runtime settings.

    First, let's download the Wikipedia dataset.
    """)
    return


@app.cell
def _():
    # Core imports
    import os
    import pickle
    import urllib.request
    import numpy as np
    import pandas as pd
    from tqdm.auto import tqdm
    import warnings
    warnings.filterwarnings('ignore')

    # Set random seed for reproducibility
    np.random.seed(42)

    # Check GPU availability
    import torch
    print(f"PyTorch version: {torch.__version__}")
    print(f"CUDA available: {torch.cuda.is_available()}")
    if torch.cuda.is_available():
        print(f"GPU: {torch.cuda.get_device_name(0)}")
    return np, os, pickle, urllib


@app.cell
def _(os, pickle, urllib):
    # Download the Wikipedia dataset
    dataset_url = 'https://www.dropbox.com/s/v4juxkc5v2rd0xr/wikipedia.pkl?dl=1'
    dataset_path = 'wikipedia.pkl'

    if not os.path.exists(dataset_path):
        print("Downloading dataset (~750MB). This may take a few minutes...")
        urllib.request.urlretrieve(dataset_url, dataset_path)
        print("Download complete!")
    else:
        print("Dataset already downloaded.")

    # Load the dataset
    print("Loading dataset...")
    with open(dataset_path, 'rb') as _f:
        wikipedia_full = pickle.load(_f)

    print(f"Total articles available: {len(wikipedia_full):,}")
    return (wikipedia_full,)


@app.cell
def _(wikipedia_full):
    # Explore dataset structure
    print("Dataset structure:")
    print(f"  Type: {type(wikipedia_full)}")
    print(f"  Keys per article: {wikipedia_full[0].keys()}")
    print(f"\nExample article:")
    print(f"  Title: {wikipedia_full[0]['title']}")
    print(f"  Text preview: {wikipedia_full[0]['text'][:300]}...")
    print(f"  ID: {wikipedia_full[0]['id']}")
    return


@app.cell
def _(np, wikipedia_full):
    # Create a working subset for development
    # START SMALL (5,000) for development, INCREASE for final submission (10,000-50,000)
    SUBSET_SIZE = 5000  # TODO: Increase this for your final submission!

    # Randomly sample articles
    indices = np.random.choice(len(wikipedia_full), size=SUBSET_SIZE, replace=False)
    wikipedia = [wikipedia_full[i] for i in indices]

    # Extract texts and titles for easy access
    texts = [article['text'] for article in wikipedia]
    titles = [article['title'] for article in wikipedia]

    print(f"Working with {len(wikipedia):,} articles")
    print(f"Average text length: {np.mean([len(t) for t in texts]):.0f} characters")
    return (texts,)


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---

    ## Part 1: Implement Embedding Methods (40 points)

    Implement **at least 10** different embedding approaches. Store all embeddings in a dictionary for easy comparison.

    **Required methods:**
    1. LSA (CountVectorizer + TruncatedSVD)
    2. TF-IDF + SVD
    3. Word2Vec (mean pooling)
    4. GloVe (mean pooling)
    5. FastText (mean pooling)
    6. Sentence-BERT (MiniLM)
    7. Sentence-BERT (MPNet)
    8. BGE
    9. E5
    10. One more of your choice (Nomic, Doc2Vec, OpenAI, etc.)
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 1. LSA (Latent Semantic Analysis)

    Uses **CountVectorizer** (raw term counts) + **TruncatedSVD**, as in Deerwester et al. (1990).

    Note: The original LSA paper used raw term-document matrices, NOT TF-IDF.
    """)
    return


@app.cell
def _():
    from sklearn.feature_extraction.text import CountVectorizer
    from sklearn.decomposition import TruncatedSVD

    def compute_lsa_embeddings(texts, n_components=300, max_features=10000):
        """
        Compute LSA embeddings using CountVectorizer + TruncatedSVD.
    
        Args:
            texts: List of document strings
            n_components: Number of SVD components (embedding dimensions)
            max_features: Maximum vocabulary size
    
        Returns:
            numpy array of shape (n_documents, n_components)
        """
        # TODO: Implement LSA
        # Step 1: Create term-document matrix with CountVectorizer
        # Step 2: Apply TruncatedSVD for dimensionality reduction
        # Step 3: Return the document embeddings
    
        raise NotImplementedError("Implement LSA embeddings")

    # Uncomment to compute:
    # lsa_embeddings = compute_lsa_embeddings(texts)
    # print(f"LSA embeddings shape: {lsa_embeddings.shape}")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 2. TF-IDF + SVD

    A variant of LSA using TF-IDF weighting instead of raw counts.
    """)
    return


@app.cell
def _():
    from sklearn.feature_extraction.text import TfidfVectorizer

    def compute_tfidf_svd_embeddings(texts, n_components=300, max_features=10000):
        """
        Compute TF-IDF + SVD embeddings.
    
        Args:
            texts: List of document strings
            n_components: Number of SVD components
            max_features: Maximum vocabulary size
    
        Returns:
            numpy array of shape (n_documents, n_components)
        """
        # TODO: Implement TF-IDF + SVD
    
        raise NotImplementedError("Implement TF-IDF + SVD embeddings")

    # Uncomment to compute:
    # tfidf_svd_embeddings = compute_tfidf_svd_embeddings(texts)
    # print(f"TF-IDF+SVD embeddings shape: {tfidf_svd_embeddings.shape}")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 3-5. Static Word Embeddings (Word2Vec, GloVe, FastText)

    Aggregate pre-trained word vectors to create document embeddings.
    """)
    return


@app.cell
def _():
    import gensim.downloader as api

    def compute_word_embedding_mean(texts, model, model_name="model"):
        """
        Compute document embeddings by averaging word vectors.
    
        Args:
            texts: List of document strings
            model: Loaded gensim word embedding model
            model_name: Name for progress bar
    
        Returns:
            numpy array of shape (n_documents, embedding_dim)
        """
        # TODO: Implement word embedding mean pooling
        # Step 1: Tokenize each document (simple: split on whitespace, lowercase)
        # Step 2: Get word vectors for words in the model's vocabulary
        # Step 3: Average the vectors (handle documents with no valid words)
    
        raise NotImplementedError("Implement word embedding mean pooling")

    return


@app.cell
def _():
    # 3. Word2Vec
    # NOTE: First run downloads ~1.6GB model
    # print("Loading Word2Vec model...")
    # w2v_model = api.load('word2vec-google-news-300')
    # w2v_embeddings = compute_word_embedding_mean(texts, w2v_model, "Word2Vec")
    # print(f"Word2Vec embeddings shape: {w2v_embeddings.shape}")
    return


@app.cell
def _():
    # 4. GloVe
    # print("Loading GloVe model...")
    # glove_model = api.load('glove-wiki-gigaword-300')
    # glove_embeddings = compute_word_embedding_mean(texts, glove_model, "GloVe")
    # print(f"GloVe embeddings shape: {glove_embeddings.shape}")
    return


@app.cell
def _():
    # 5. FastText
    # print("Loading FastText model...")
    # fasttext_model = api.load('fasttext-wiki-news-subwords-300')
    # fasttext_embeddings = compute_word_embedding_mean(texts, fasttext_model, "FastText")
    # print(f"FastText embeddings shape: {fasttext_embeddings.shape}")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 6-10. Transformer-Based Embeddings

    Use the `sentence-transformers` library for modern embedding models.
    """)
    return


@app.cell
def _():
    from sentence_transformers import SentenceTransformer

    def compute_transformer_embeddings(texts, model_name, batch_size=32):
        """
        Compute document embeddings using a sentence transformer model.
    
        Args:
            texts: List of document strings
            model_name: HuggingFace model name
            batch_size: Batch size for encoding
    
        Returns:
            numpy array of shape (n_documents, embedding_dim)
        """
        # TODO: Implement transformer embeddings
        # Step 1: Load the model with SentenceTransformer(model_name)
        # Step 2: Encode all texts with model.encode(texts, show_progress_bar=True, batch_size=batch_size)
        # Step 3: Return embeddings
    
        raise NotImplementedError("Implement transformer embeddings")

    return


@app.cell
def _():
    # 6. Sentence-BERT (MiniLM) - Fast and lightweight
    # minilm_embeddings = compute_transformer_embeddings(texts, 'all-MiniLM-L6-v2')
    # print(f"SBERT-MiniLM shape: {minilm_embeddings.shape}")
    return


@app.cell
def _():
    # 7. Sentence-BERT (MPNet) - Higher quality
    # mpnet_embeddings = compute_transformer_embeddings(texts, 'all-mpnet-base-v2')
    # print(f"SBERT-MPNet shape: {mpnet_embeddings.shape}")
    return


@app.cell
def _():
    # 8. BGE (BAAI General Embedding) - State-of-the-art
    # bge_embeddings = compute_transformer_embeddings(texts, 'BAAI/bge-small-en-v1.5')
    # print(f"BGE shape: {bge_embeddings.shape}")
    return


@app.cell
def _():
    # 9. E5 - Note: Requires "passage: " prefix for documents
    def compute_e5_embeddings(texts, model_name='intfloat/e5-small-v2'):
        """
        Compute E5 embeddings. E5 requires a prefix for documents.
        """
        # TODO: Implement E5 embeddings
        # Prepend "passage: " to each text before encoding
    
        raise NotImplementedError("Implement E5 embeddings")

    # e5_embeddings = compute_e5_embeddings(texts)
    # print(f"E5 shape: {e5_embeddings.shape}")
    return


@app.cell
def _():
    # 10. Your choice! Options:
    # - Nomic: 'nomic-ai/nomic-embed-text-v1.5' (requires trust_remote_code=True)
    # - Doc2Vec: Train on your corpus with gensim
    # - OpenAI: Use client.embeddings.create() if you have API access

    # your_choice_embeddings = ...
    # print(f"YourChoice shape: {your_choice_embeddings.shape}")
    return


@app.cell
def _():
    # Dictionary to store all embeddings
    # Uncomment each line when that method's embeddings are ready
    embeddings = {
        # 'LSA': lsa_embeddings,
        # 'TF-IDF+SVD': tfidf_svd_embeddings,
        # 'Word2Vec': w2v_embeddings,
        # 'GloVe': glove_embeddings,
        # 'FastText': fasttext_embeddings,
        # 'SBERT-MiniLM': minilm_embeddings,
        # 'SBERT-MPNet': mpnet_embeddings,
        # 'BGE': bge_embeddings,
        # 'E5': e5_embeddings,
        # 'YourChoice': your_choice_embeddings,
    }

    # Summary of all embeddings
    print("\n" + "="*50)
    print("EMBEDDING SUMMARY")
    print("="*50)
    for _name, _emb in embeddings.items():
        print(f"{_name:20s} shape: {_emb.shape}")
    print(f"\nTotal methods implemented: {len(embeddings)}")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---

    ## Part 2: Visualization (25 points)

    Create visualizations using UMAP, clustering, and DataMapPlot.

    **Required:**
    - UMAP reduction to 2D for all embedding methods
    - K-Means and HDBSCAN clustering
    - At least 5 DataMapPlot visualizations
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 2.1 UMAP Dimensionality Reduction
    """)
    return


@app.cell
def _():
    import umap

    def compute_umap_coords(embedding_matrix, n_neighbors=15, min_dist=0.1, metric='cosine'):
        """
        Reduce embeddings to 2D using UMAP.
    
        Args:
            embedding_matrix: numpy array (n_documents, embedding_dim)
            n_neighbors: UMAP parameter (default 15)
            min_dist: UMAP parameter (default 0.1)
            metric: Distance metric (default 'cosine')
    
        Returns:
            numpy array of shape (n_documents, 2)
        """
        # TODO: Implement UMAP reduction
        # reducer = umap.UMAP(n_neighbors=n_neighbors, min_dist=min_dist, metric=metric, random_state=42)
        # coords = reducer.fit_transform(embedding_matrix)
        # return coords
    
        raise NotImplementedError("Implement UMAP")

    # Compute UMAP for all embeddings
    umap_coords = {}
    # for _name, _emb in tqdm(embeddings.items(), desc="Computing UMAP"):
    #     umap_coords[_name] = compute_umap_coords(_emb)
    #     print(f"{_name}: {umap_coords[_name].shape}")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 2.2 Clustering (K-Means and HDBSCAN)
    """)
    return


@app.cell
def _():
    from sklearn.cluster import KMeans
    from sklearn.metrics import silhouette_score
    import hdbscan

    def compute_kmeans_clusters(embedding_matrix, n_clusters=20):
        """
        Cluster documents using K-Means.
    
        Returns:
            cluster_labels: numpy array of cluster assignments
            silhouette: Silhouette score
        """
        # TODO: Implement K-Means clustering
    
        raise NotImplementedError("Implement K-Means")

    def compute_hdbscan_clusters(embedding_matrix, min_cluster_size=50):
        """
        Cluster documents using HDBSCAN.
    
        Returns:
            cluster_labels: numpy array (-1 = noise)
            n_clusters: Number of clusters found
        """
        # TODO: Implement HDBSCAN clustering
    
        raise NotImplementedError("Implement HDBSCAN")

    return


@app.cell
def _():
    # Compute clusters for each embedding method
    kmeans_clusters = {}
    hdbscan_clusters = {}

    # for _name, _emb in embeddings.items():
    #     print(f"Clustering {_name}...")
    #     kmeans_clusters[_name], _sil = compute_kmeans_clusters(_emb, n_clusters=20)
    #     print(f"  K-Means silhouette: {_sil:.3f}")
    #     hdbscan_clusters[_name], _n_clust = compute_hdbscan_clusters(_emb)
    #     print(f"  HDBSCAN found {_n_clust} clusters")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 2.3 DataMapPlot Visualizations

    Create publication-quality visualizations using [DataMapPlot](https://github.com/TutteInstitute/datamapplot).
    """)
    return


@app.cell
def _():
    import datamapplot
    import matplotlib.pyplot as plt

    def create_datamap_visualization(umap_coords, labels, title, subtitle="", darkmode=False):
        """
        Create a DataMapPlot visualization.
    
        Args:
            umap_coords: 2D coordinates (n_samples, 2)
            labels: Label for each point (cluster name or "Unlabelled")
            title: Plot title
            subtitle: Plot subtitle
            darkmode: Use dark background
    
        Returns:
            fig, ax: Matplotlib figure and axes
        """
        # TODO: Create DataMapPlot visualization
        # fig, ax = datamapplot.create_plot(
        #     umap_coords,
        #     labels,
        #     title=title,
        #     sub_title=subtitle,
        #     label_wrap_width=20,
        #     darkmode=darkmode
        # )
        # return fig, ax
    
        raise NotImplementedError("Implement DataMapPlot visualization")

    return


@app.function
# Helper function to create cluster labels
def make_cluster_labels(cluster_ids, prefix="Cluster"):
    """Convert numeric cluster IDs to string labels. -1 becomes 'Unlabelled'."""
    labels = []
    for c in cluster_ids:
        if c == -1:
            labels.append("Unlabelled")
        else:
            labels.append(f"{prefix} {c}")
    return labels


@app.cell
def _():
    # TODO: Create at least 5 visualizations

    # Example 1: SBERT-MiniLM with K-Means
    # _labels = make_cluster_labels(kmeans_clusters['SBERT-MiniLM'])
    # _fig, _ax = create_datamap_visualization(
    #     umap_coords['SBERT-MiniLM'],
    #     _labels,
    #     "Wikipedia Articles",
    #     "Embedding: SBERT-MiniLM | Clustering: K-Means (k=20)"
    # )
    # plt.show()
    return


@app.cell
def _():
    # Visualization 2: Same embedding with HDBSCAN
    # ...
    return


@app.cell
def _():
    # Visualization 3: Different embedding method
    # ...
    return


@app.cell
def _():
    # Visualization 4: Another embedding method
    # ...
    return


@app.cell
def _():
    # Visualization 5: Comparison or additional analysis
    # ...
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Brief Analysis of Visualizations

    *TODO: Write 3-5 sentences about what you observe in the visualizations. Are there clear clusters? Do different methods produce different structures?*
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---

    ## Part 3: Document Matching Evaluation (20 points)

    Evaluate embedding quality through a document matching task:
    1. Split each document into first and second halves
    2. Embed each half separately
    3. For each first half, find the most similar second half
    4. Measure how often the correct second half is retrieved
    """)
    return


@app.cell
def _(texts):
    def split_documents(texts):
        """
        Split each document into first and second halves.
    
        Returns:
            first_halves: List of first half strings
            second_halves: List of second half strings
        """
        first_halves = []
        second_halves = []
    
        for text in texts:
            # Find approximate middle, avoiding word splits
            mid = len(text) // 2
            # Find next space to avoid cutting words
            while mid < len(text) and text[mid] != ' ':
                mid += 1
        
            first_halves.append(text[:mid].strip())
            second_halves.append(text[mid:].strip())
    
        return first_halves, second_halves

    # Split documents
    first_halves, second_halves = split_documents(texts)
    print(f"Split {len(texts)} documents into halves")
    print(f"\nExample:")
    print(f"First half: {first_halves[0][:150]}...")
    print(f"Second half: {second_halves[0][:150]}...")
    return


@app.cell
def _():
    from sklearn.metrics.pairwise import cosine_similarity

    def evaluate_document_matching(embeddings_first, embeddings_second):
        """
        Evaluate document matching accuracy.
    
        For each first-half embedding, find the most similar second-half embedding.
        A match is correct if it corresponds to the same original document.
    
        Args:
            embeddings_first: Embeddings of first halves (n_docs, dim)
            embeddings_second: Embeddings of second halves (n_docs, dim)
    
        Returns:
            accuracy_at_1: Fraction where correct match is rank 1
            accuracy_at_5: Fraction where correct match is in top 5
            mrr: Mean Reciprocal Rank
        """
        # TODO: Implement document matching evaluation
        # Step 1: Compute cosine similarity matrix (first_halves x second_halves)
        # Step 2: For each row, find ranking of the diagonal element (correct match)
        # Step 3: Compute accuracy@1, accuracy@5, and MRR
    
        # Hint:
        # similarity_matrix = cosine_similarity(embeddings_first, embeddings_second)
        # For document i, the correct match is at column i (diagonal)
        # Rank = 1 + number of items with higher similarity
    
        raise NotImplementedError("Implement document matching evaluation")

    return


@app.cell
def _():
    # Evaluate each embedding method
    # NOTE: You need to compute embeddings for the halves using each method

    results = []

    # for _name in embeddings.keys():
    #     print(f"Evaluating {_name}...")
    #
    #     # Compute embeddings for halves using the appropriate method
    #     # (You'll need to adapt this based on your embedding functions)
    #     # _emb_first = compute_embeddings_for_method(_name, first_halves)
    #     # _emb_second = compute_embeddings_for_method(_name, second_halves)
    #
    #     # Evaluate
    #     # _acc1, _acc5, _mrr = evaluate_document_matching(_emb_first, _emb_second)
    #
    #     # results.append({
    #     #     'Method': _name,
    #     #     'Accuracy@1': _acc1,
    #     #     'Accuracy@5': _acc5,
    #     #     'MRR': _mrr
    #     # })
    #     # print(f"  Acc@1: {_acc1:.3f}, Acc@5: {_acc5:.3f}, MRR: {_mrr:.3f}")
    return


@app.cell
def _():
    # Visualize results with bar plot and error bars
    def plot_results_with_error_bars(results, metric='MRR', n_bootstrap=1000):
        """
        Create a bar plot comparing embedding methods with bootstrap confidence intervals.

        Args:
            results: List of dicts with 'Method' and metric scores
            metric: Which metric to plot ('Accuracy@1', 'Accuracy@5', or 'MRR')
            n_bootstrap: Number of bootstrap samples for error bars
        """
        # TODO: Implement bar plot with error bars
        # Step 1: Sort results by metric value
        # Step 2: Use bootstrap resampling to compute confidence intervals
        # Step 3: Create horizontal bar plot with plt.barh()
        # Step 4: Add error bars with plt.errorbar() or xerr parameter
        # Step 5: Add labels, title, and formatting

        raise NotImplementedError("Implement bar plot visualization")

    # Example usage:
    # plot_results_with_error_bars(results, metric='MRR')
    # plt.tight_layout()
    # plt.show()
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Analysis of Document Matching Results

    *TODO: Write a brief analysis (3-5 sentences) based on your bar plot:*
    - *Which methods performed best? Are the differences statistically significant (non-overlapping error bars)?*
    - *Why do you think some methods outperformed others?*
    - *Were there any surprising results?*
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---

    ## Part 4: Reflection Essays (15 points)

    Write 1-2 short essays (300-500 words each) reflecting on your findings.
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Essay 1: Trade-offs Between Methods (Required)

    Discuss the trade-offs you observed between different embedding methods. Consider:

    - **Speed vs. quality**: Which methods are fast but lower quality? Which are slow but excellent?
    - **Interpretability**: Can you understand what LSA dimensions represent? How about transformer embeddings?
    - **What each method captures**: Do some methods capture topical similarity while others capture stylistic similarity?
    - **Practical recommendations**: When would you use each method in a real application?

    ---

    *Your essay here (300-500 words):*

    [Write your essay in this cell]
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Essay 2: What Is Meaning? (Or choose your own topic)

    Reflect on the deeper questions raised by this assignment:

    - What does it mean for a machine to "understand" meaning?
    - Do embeddings truly capture semantics, or just statistical patterns?
    - What aspects of human understanding are missing from these representations?
    - How do the limitations you observed connect to broader questions about AI and language?

    **Alternative**: Write about a topic of your choice related to embeddings, visualization, or semantic representation.

    ---

    *Your essay here (300-500 words):*

    [Write your essay in this cell]
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---

    ## Submission Checklist

    Before submitting, verify:

    - [ ] Notebook runs from start to finish without errors
    - [ ] At least 10 embedding methods implemented
    - [ ] UMAP coordinates computed for all methods
    - [ ] K-Means and HDBSCAN clustering implemented
    - [ ] At least 5 DataMapPlot visualizations created
    - [ ] Document matching evaluation complete with bar plot (including error bars)
    - [ ] Analysis of document matching results written
    - [ ] 1-2 reflection essays written (300-500 words each)
    - [ ] Code is reasonably commented and organized

    **To submit:** Sign in at the top of this notebook, then press **Submit** below. You can submit again until the deadline: February 10, 2027 at 11:59 PM EST.
    """)
    return


@app.cell
def _(g):
    g.submit_button("notebook")
    return


@app.cell
def _(g):
    g.feedback("notebook")
    return


if __name__ == "__main__":
    app.run()
