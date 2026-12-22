# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "marimo>=0.25.2",
#     "matplotlib>=3.11",
#     "numpy>=2.5",
#     "pandas>=3.1",
#     "scikit-learn>=1.10",
#     "seaborn>=0.13.2",
#     "torch>=2.16",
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
    # Text Classification Workshop
    **PSYC 51.17: Models of Language and Communication**

    **Companion to Lecture 7**

    ---

    ## Learning Objectives

    By the end of this session, you will:

    1. Build text classifiers from scratch using scikit-learn
    2. Understand different text representation methods (BoW, TF-IDF)
    3. Compare Naive Bayes, Logistic Regression, and Neural approaches
    4. Evaluate classifier performance using appropriate metrics
    5. Perform advanced analyses: cross-validation, learning curves, and visualizations

    ## Setup

    Read this page as is, or press **Open in molab** at the top to run and change the code. Nothing to install. The first run downloads the dataset (about 14 MB).
    """)
    return


@app.cell
def _():
    # Core imports
    import numpy as np
    import pandas as pd
    import matplotlib.pyplot as plt
    import seaborn as sns

    # Scikit-learn imports
    from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
    from sklearn.naive_bayes import MultinomialNB
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
    from sklearn.pipeline import Pipeline

    # Utilities
    from collections import Counter
    import textwrap
    import warnings
    warnings.filterwarnings('ignore')

    # Set random seeds for reproducibility
    np.random.seed(42)

    # Plotting style
    plt.style.use('seaborn-v0_8-whitegrid')
    plt.rcParams['figure.figsize'] = (10, 6)
    plt.rcParams['font.size'] = 12

    print("All imports successful!")
    return (
        CountVectorizer,
        Counter,
        LogisticRegression,
        MultinomialNB,
        Pipeline,
        TfidfVectorizer,
        accuracy_score,
        classification_report,
        confusion_matrix,
        np,
        pd,
        plt,
        sns,
        textwrap,
    )


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---
    ## Part 1: Loading Real Data

    We'll use the **20 Newsgroups** dataset - a classic text classification benchmark containing posts from 20 different newsgroups (early internet discussion forums from the 1990s). For this workshop, we'll focus on 4 distinct categories to keep things manageable.

    ### Why these categories?

    - **sci.space**: Science discussions about space exploration
    - **rec.sport.hockey**: Sports discussions about hockey
    - **comp.graphics**: Computer graphics discussions
    - **misc.forsale**: Buying and selling items

    These categories have distinct vocabularies, making them a good starting point for classification.
    """)
    return


@app.cell
def _(np):
    from sklearn.datasets import fetch_20newsgroups

    # Select 4 categories that are relatively distinct
    categories = [
        'sci.space',           # Science discussions about space
        'rec.sport.hockey',    # Sports discussions about hockey
        'comp.graphics',       # Computer graphics
        'misc.forsale'         # Buying and selling items
    ]

    # Load training data
    print("Loading 20 Newsgroups dataset...")
    train_data_raw = fetch_20newsgroups(
        subset='train',
        categories=categories,
        shuffle=True,
        random_state=42,
        remove=('headers', 'footers', 'quotes')  # Remove metadata to make it harder!
    )

    # Load test data
    test_data_raw = fetch_20newsgroups(
        subset='test',
        categories=categories,
        shuffle=True,
        random_state=42,
        remove=('headers', 'footers', 'quotes')
    )

    # Filter out empty/whitespace-only documents
    # Some documents become empty after header/footer/quote removal
    def filter_empty_docs(data):
        """Remove documents that are empty or contain only whitespace."""
        non_empty_indices = [i for i, doc in enumerate(data.data) if doc.strip()]
        filtered_data = type('FilteredData', (), {})()
        filtered_data.data = [data.data[i] for i in non_empty_indices]
        filtered_data.target = np.array([data.target[i] for i in non_empty_indices])
        filtered_data.target_names = data.target_names
        return filtered_data, len(data.data) - len(non_empty_indices)

    train_data, n_empty_train = filter_empty_docs(train_data_raw)
    test_data, n_empty_test = filter_empty_docs(test_data_raw)

    print(f"\nLoaded {len(train_data_raw.data)} training documents, removed {n_empty_train} empty")
    print(f"Loaded {len(test_data_raw.data)} test documents, removed {n_empty_test} empty")
    print(f"\nUsing {len(train_data.data)} training and {len(test_data.data)} test documents")
    print(f"Categories: {train_data.target_names}")
    return test_data, train_data


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Explore the Data Distribution
    """)
    return


@app.cell
def _(Counter, plt, train_data):
    # Look at class distribution
    train_labels = [train_data.target_names[i] for i in train_data.target]
    label_counts = Counter(train_labels)

    # Create a nicely styled bar chart
    _fig, _ax = plt.subplots(figsize=(8, 5))
    _colors = ['#2ecc71', '#3498db', '#9b59b6', '#e74c3c']
    _bars = _ax.bar(label_counts.keys(), label_counts.values(), color=_colors, edgecolor='black')

    # Add value labels on bars
    for _bar, _count in zip(_bars, label_counts.values()):
        _ax.text(_bar.get_x() + _bar.get_width()/2, _bar.get_height() + 5, 
                str(_count), ha='center', va='bottom', fontsize=11, fontweight='bold')

    _ax.set_xlabel('Category', fontsize=12)
    _ax.set_ylabel('Number of Documents', fontsize=12)
    _ax.set_title('Training Set Class Distribution', fontsize=14, fontweight='bold')
    plt.xticks(rotation=45, ha='right')
    _ax.set_ylim(0, max(label_counts.values()) + 50)
    plt.tight_layout()
    plt.show()

    print("\nClass distribution:")
    for label, _count in sorted(label_counts.items()):
        _pct = _count / len(train_data.data) * 100
        print(f"  {label}: {_count} documents ({_pct:.1f}%)")
    return


@app.cell
def _(textwrap, train_data):
    def show_examples(data, n_per_category=1):
        """
        Show example documents from each category.
        Skips empty documents to show meaningful examples.
        """
        for category_id in range(len(data.target_names)):
            category = data.target_names[category_id]
            print(f"\n{'='*80}")
            print(f"Category: {category}")
            print(f"{'='*80}")
        
            # Find non-empty documents in this category
            category_docs = [
                i for i, target in enumerate(data.target) 
                if target == category_id and len(data.data[i].strip()) > 50
            ]
        
            # Show first n non-empty docs
            for i, doc_id in enumerate(category_docs[:n_per_category], 1):
                text = data.data[doc_id]
                # Clean and truncate for display
                preview = ' '.join(text.split())[:400]  # Collapse whitespace
                print(f"\nExample {i}:")
                print(textwrap.fill(f"{preview}...", 80))

    show_examples(train_data, n_per_category=1)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Exercise 1: Data Exploration

    1. What patterns do you notice in the different categories?
    2. What words/phrases might be good indicators of each category?
    3. Are there any categories that might be hard to distinguish? Why?
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    **Your answers here:**

    1. Patterns:
    2. Indicator words:
    3. Difficult distinctions:
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---
    ## Part 2: Feature Engineering for Text

    Machine learning models need numerical inputs, but our data is text. We need to convert text to numbers - this is called **feature extraction** or **vectorization**.

    ### Key Question: How do we represent text as numbers?
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Method 1: Bag of Words (BoW)

    The simplest approach: create a vocabulary of all words, then count how many times each word appears in each document.

    **Example:**

    - Document: "The cat sat on the mat"
    - Vocabulary: [cat, mat, on, sat, the]
    - BoW Vector: [1, 1, 1, 1, 2]

    **Pros:** Simple, interpretable

    **Cons:** Loses word order, common words dominate
    """)
    return


@app.cell
def _(CountVectorizer, np, test_data, train_data):
    # Create a Bag of Words vectorizer with common preprocessing steps
    bow_vectorizer = CountVectorizer(
        max_features=5000,      # Keep only top 5000 most frequent words
        min_df=2,               # Word must appear in at least 2 documents
        max_df=0.8,             # Skip words that appear in more than 80% of documents
        stop_words='english'    # Remove common words like 'the', 'is', 'at'
    )

    # Fit on training data and transform
    X_train_bow = bow_vectorizer.fit_transform(train_data.data)
    X_test_bow = bow_vectorizer.transform(test_data.data)

    print(f"Vocabulary size: {len(bow_vectorizer.vocabulary_)}")
    print(f"Training matrix shape: {X_train_bow.shape}")
    print(f"  - {X_train_bow.shape[0]} documents")
    print(f"  - {X_train_bow.shape[1]} features (unique words)")

    # Calculate sparsity
    sparsity = (1 - X_train_bow.nnz / np.prod(X_train_bow.shape)) * 100
    print(f"\nMatrix sparsity: {sparsity:.1f}%")
    print("  (Most entries are zero - documents only use a fraction of the vocabulary)")

    # Show some example words from the vocabulary
    feature_names = bow_vectorizer.get_feature_names_out()
    print(f"\nSample vocabulary words: {', '.join(feature_names[1000:1008])}")
    return X_test_bow, X_train_bow, bow_vectorizer, feature_names


@app.cell
def _(X_train_bow, feature_names, np, train_data):
    # Find a good example document (not empty, with some repeated words) to visualize
    def find_good_example(data, X_vectorized, min_words=20, min_repeats=3):
        """Find a document with enough content to be interesting."""
        for idx in range(len(data.data)):
            counts = X_vectorized[idx]
            if counts.sum() >= min_words and counts.max() >= min_repeats:
                return idx
        return 0

    doc_idx = find_good_example(train_data, X_train_bow)
    _doc_bow = X_train_bow[doc_idx].toarray()[0]

    # Get non-zero features for this document
    nonzero_indices = np.nonzero(_doc_bow)[0]
    nonzero_features = [(feature_names[i], int(_doc_bow[i])) for i in nonzero_indices]
    nonzero_features.sort(key=lambda x: x[1], reverse=True)

    print(f"Document preview (first 300 chars):")
    print(f"'{train_data.data[doc_idx][:300].strip()}...'")
    print(f"\nCategory: {train_data.target_names[train_data.target[doc_idx]]}")
    print(f"Total unique words (after preprocessing): {len(nonzero_features)}")
    print(f"\nTop 15 words by count:")
    for _word, _count in nonzero_features[:15]:
        print(f"  {_word:<20} {_count}")
    return (doc_idx,)


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Method 2: TF-IDF (Term Frequency-Inverse Document Frequency)

    TF-IDF improves on BoW by downweighting common words and upweighting rare, informative words.

    $$\text{TF-IDF}(t, d) = \text{TF}(t, d) \times \text{IDF}(t)$$

    where:

    - **TF(t, d)** = frequency of term $t$ in document $d$
    - **IDF(t)** = $\log\frac{N}{\text{df}(t)}$ = inverse document frequency
      - $N$ = total number of documents
      - $\text{df}(t)$ = number of documents containing term $t$

    Scikit-learn uses a slightly different version: it adds 1 in a few places to avoid dividing by zero, then rescales each document's vector to length 1. We also ask for $1 + \log(\text{TF})$ in place of the raw count (`sublinear_tf=True`).

    **Intuition:** Words that appear frequently in ONE document but rarely across ALL documents are probably important for classification!
    """)
    return


@app.cell
def _(TfidfVectorizer, test_data, train_data):
    # Create TF-IDF vectorizer with same parameters
    tfidf_vectorizer = TfidfVectorizer(
        max_features=5000,
        min_df=2,
        max_df=0.8,
        stop_words='english',
        use_idf=True,
        sublinear_tf=True  # Use 1 + log(tf) instead of raw tf - helps with very frequent words
    )

    # Fit and transform
    X_train_tfidf = tfidf_vectorizer.fit_transform(train_data.data)
    X_test_tfidf = tfidf_vectorizer.transform(test_data.data)

    print(f"TF-IDF vocabulary size: {len(tfidf_vectorizer.vocabulary_)}")
    print(f"Training matrix shape: {X_train_tfidf.shape}")
    return X_test_tfidf, X_train_tfidf, tfidf_vectorizer


@app.cell
def _(
    X_train_bow,
    X_train_tfidf,
    bow_vectorizer,
    doc_idx,
    np,
    tfidf_vectorizer,
):
    # Compare BoW vs TF-IDF for the same document
    doc_tfidf = X_train_tfidf[doc_idx].toarray()[0]
    _doc_bow = X_train_bow[doc_idx].toarray()[0]

    tfidf_feature_names = tfidf_vectorizer.get_feature_names_out()
    nonzero_tfidf = np.nonzero(doc_tfidf)[0]

    # Build comparison table
    comparison = []
    for _i in nonzero_tfidf:
        _word = tfidf_feature_names[_i]
        # Find corresponding BoW count (word might be at different index)
        bow_idx = bow_vectorizer.vocabulary_.get(_word, None)
        bow_count = int(_doc_bow[bow_idx]) if bow_idx is not None else 0
        comparison.append((_word, bow_count, doc_tfidf[_i]))

    comparison.sort(key=lambda x: x[2], reverse=True)

    print("Comparing BoW vs TF-IDF for the same document:")
    print(f"\n{'Word':<20} {'BoW Count':<12} {'TF-IDF Score'}")
    print("-" * 50)
    for _word, bow_count, tfidf_score in comparison[:15]:
        print(f"{_word:<20} {bow_count:<12} {tfidf_score:.4f}")

    print("\n** Notice how TF-IDF reranks words by their informativeness! **")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Exercise 2: Feature Analysis

    1. Which words have high BoW counts but relatively lower TF-IDF scores? Why might this happen?
    2. Which words have high TF-IDF scores? What makes them informative for classification?
    3. Try creating a vectorizer with bigrams (word pairs) using `ngram_range=(1,2)`. What new features appear?
    """)
    return


@app.cell
def _():
    # Your experimental vectorizer here
    # Example:
    # bigram_vectorizer = TfidfVectorizer(
    #     ngram_range=(1, 2),  # Include unigrams and bigrams
    #     max_features=10000,
    #     min_df=2,
    #     stop_words='english'
    # )
    # X_train_bigram = bigram_vectorizer.fit_transform(train_data.data)
    # print(f"Vocabulary size with bigrams: {len(bigram_vectorizer.vocabulary_)}")
    # # Look at some bigram features
    # bigram_features = [f for f in bigram_vectorizer.get_feature_names_out() if ' ' in f]
    # print(f"Sample bigrams: {bigram_features[:20]}")
    None  # Delete this line when you add your code
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---
    ## Part 3: Building Classifiers

    Now let's train different types of classifiers and compare their performance.
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Classifier 1: Naive Bayes

    Naive Bayes assumes features are **independent** given the class label, and uses Bayes' theorem:

    $$P(y|x_1, x_2, ..., x_n) \propto P(y) \prod_{i=1}^n P(x_i|y)$$

    **Why "naive"?** Because the independence assumption is almost never true in text (word order matters, words co-occur). But surprisingly, it works well anyway!

    **Why it works for text:** Despite the wrong assumption, the classifier still learns which words are associated with which classes.
    """)
    return


@app.cell
def _(
    MultinomialNB,
    X_test_bow,
    X_train_bow,
    accuracy_score,
    classification_report,
    test_data,
    train_data,
):
    # Train Naive Bayes with BoW features
    print("Training Naive Bayes with BoW features...")
    nb_bow = MultinomialNB()
    nb_bow.fit(X_train_bow, train_data.target)

    # Predict on test set
    y_pred_nb_bow = nb_bow.predict(X_test_bow)
    acc_nb_bow = accuracy_score(test_data.target, y_pred_nb_bow)

    print(f"Test Accuracy: {acc_nb_bow:.4f}")
    print("\nClassification Report:")
    print(classification_report(test_data.target, y_pred_nb_bow, 
                                target_names=test_data.target_names, digits=3))
    return (acc_nb_bow,)


@app.cell
def _(
    MultinomialNB,
    X_test_tfidf,
    X_train_tfidf,
    accuracy_score,
    classification_report,
    test_data,
    train_data,
):
    # Train Naive Bayes with TF-IDF features
    print("Training Naive Bayes with TF-IDF features...")
    nb_tfidf = MultinomialNB()
    nb_tfidf.fit(X_train_tfidf, train_data.target)

    y_pred_nb_tfidf = nb_tfidf.predict(X_test_tfidf)
    acc_nb_tfidf = accuracy_score(test_data.target, y_pred_nb_tfidf)

    print(f"Test Accuracy: {acc_nb_tfidf:.4f}")
    print("\nClassification Report:")
    print(classification_report(test_data.target, y_pred_nb_tfidf, 
                                target_names=test_data.target_names, digits=3))
    return acc_nb_tfidf, y_pred_nb_tfidf


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Classifier 2: Logistic Regression

    Logistic Regression learns a **weight** for each feature (word) that indicates how much that word contributes to each class:

    $$P(y=k|x) = \frac{e^{w_k^T x}}{\sum_{j=1}^K e^{w_j^T x}}$$

    **Advantages over Naive Bayes:**

    - Doesn't assume feature independence
    - Weights are directly interpretable
    """)
    return


@app.cell
def _(
    LogisticRegression,
    X_test_tfidf,
    X_train_tfidf,
    accuracy_score,
    classification_report,
    test_data,
    train_data,
):
    # Train Logistic Regression with TF-IDF
    print("Training Logistic Regression with TF-IDF features...")
    lr = LogisticRegression(
        max_iter=1000,
        C=1.0,            # Regularization strength (smaller = more regularization)
        solver='lbfgs',   # Good general-purpose optimizer
        random_state=42
    )
    lr.fit(X_train_tfidf, train_data.target)

    y_pred_lr = lr.predict(X_test_tfidf)
    acc_lr = accuracy_score(test_data.target, y_pred_lr)

    print(f"Test Accuracy: {acc_lr:.4f}")
    print("\nClassification Report:")
    print(classification_report(test_data.target, y_pred_lr, 
                                target_names=test_data.target_names, digits=3))
    return acc_lr, lr, y_pred_lr


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Analyze Feature Weights

    One major advantage of Logistic Regression: we can see exactly which words are most predictive of each class!
    """)
    return


@app.cell
def _(lr, np, tfidf_vectorizer, train_data):
    def show_most_informative_features(vectorizer, classifier, class_names, n=10):
        """
        Show the most important features for each class in a linear classifier.
        """
        feature_names = vectorizer.get_feature_names_out()
    
        for i, category in enumerate(class_names):
            print(f"\n{'='*60}")
            print(f"Top features for: {category}")
            print(f"{'='*60}")
        
            # Get weights for this class
            weights = classifier.coef_[i]
        
            # Get top positive features
            top_indices = np.argsort(weights)[-n:]
        
            print(f"\n{'Word':<20} {'Weight':>10}")
            print("-" * 32)
            for idx in reversed(top_indices):
                print(f"{feature_names[idx]:<20} {weights[idx]:>10.4f}")

    show_most_informative_features(tfidf_vectorizer, lr, train_data.target_names, n=12)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Exercise 3: Feature Interpretation

    1. Do the top features for each class make sense? Which categories have the most distinctive vocabulary?
    2. Are there any surprising features with high weights?
    3. How might you improve the feature set based on these results?
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Classifier 3: Simple Neural Network with PyTorch

    Let's build a simple feedforward neural network for comparison. Neural networks can learn non-linear decision boundaries, but do they help for this task?
    """)
    return


@app.cell
def _(X_test_tfidf, X_train_tfidf, test_data, train_data):
    import torch
    import torch.nn as nn
    import torch.optim as optim
    from torch.utils.data import TensorDataset, DataLoader

    torch.manual_seed(42)  # Same starting weights and batches every time

    # Set device (GPU if available, otherwise CPU)
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f"Using device: {device}")

    # Convert sparse matrices to dense tensors
    X_train_tensor = torch.FloatTensor(X_train_tfidf.toarray()).to(device)
    y_train_tensor = torch.LongTensor(train_data.target).to(device)
    X_test_tensor = torch.FloatTensor(X_test_tfidf.toarray()).to(device)
    y_test_tensor = torch.LongTensor(test_data.target).to(device)

    # Create data loaders for mini-batch training
    train_dataset = TensorDataset(X_train_tensor, y_train_tensor)
    train_loader = DataLoader(train_dataset, batch_size=32, shuffle=True)

    print(f"Created {len(train_loader)} training batches")
    return X_test_tensor, device, nn, optim, torch, train_loader


@app.cell
def _(X_train_tfidf, device, nn, optim, train_data):
    class TextClassifier(nn.Module):
        """
        A simple feedforward neural network for text classification.
    
        Architecture:
        Input (5000) -> Hidden1 (256) -> Hidden2 (128) -> Output (4)
        """
        def __init__(self, input_dim, hidden_dim, output_dim, dropout=0.3):
            super(TextClassifier, self).__init__()
            self.fc1 = nn.Linear(input_dim, hidden_dim)
            self.fc2 = nn.Linear(hidden_dim, hidden_dim // 2)
            self.fc3 = nn.Linear(hidden_dim // 2, output_dim)
            self.dropout = nn.Dropout(dropout)
            self.relu = nn.ReLU()
        
        def forward(self, x):
            x = self.relu(self.fc1(x))
            x = self.dropout(x)
            x = self.relu(self.fc2(x))
            x = self.dropout(x)
            x = self.fc3(x)  # No activation - CrossEntropyLoss handles softmax
            return x

    # Initialize model
    input_dim = X_train_tfidf.shape[1]
    hidden_dim = 256
    output_dim = len(train_data.target_names)

    model = TextClassifier(input_dim, hidden_dim, output_dim).to(device)

    # Count parameters
    n_params = sum(p.numel() for p in model.parameters())
    print(f"Model architecture:")
    print(model)
    print(f"\nTotal parameters: {n_params:,}")

    # Loss and optimizer
    criterion = nn.CrossEntropyLoss()
    optimizer = optim.Adam(model.parameters(), lr=0.001)
    return criterion, model, optimizer


@app.cell
def _(criterion, model, optimizer, torch, train_loader):
    def train_model(model, train_loader, criterion, optimizer, epochs=10):
        """
        Train the neural network and track loss/accuracy.
        """
        model.train()
        history = {'loss': [], 'accuracy': []}
    
        for epoch in range(epochs):
            total_loss = 0
            correct = 0
            total = 0
        
            for batch_x, batch_y in train_loader:
                # Forward pass
                outputs = model(batch_x)
                loss = criterion(outputs, batch_y)
            
                # Backward pass
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
            
                # Track statistics
                total_loss += loss.item()
                _, predicted = torch.max(outputs.data, 1)
                total += batch_y.size(0)
                correct += (predicted == batch_y).sum().item()
        
            avg_loss = total_loss / len(train_loader)
            accuracy = correct / total
            history['loss'].append(avg_loss)
            history['accuracy'].append(accuracy)
        
            if (epoch + 1) % 2 == 0:
                print(f"Epoch [{epoch+1}/{epochs}] - Loss: {avg_loss:.4f}, Train Acc: {accuracy:.4f}")
    
        return history

    # Train the model
    print("Training neural network...\n")
    history = train_model(model, train_loader, criterion, optimizer, epochs=10)
    trained_model = model
    return history, trained_model


@app.cell
def _(history, plt):
    # Plot training curves
    _fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4))

    ax1.plot(range(1, len(history['loss'])+1), history['loss'], 'b-', linewidth=2)
    ax1.set_xlabel('Epoch')
    ax1.set_ylabel('Loss')
    ax1.set_title('Training Loss')
    ax1.grid(True, alpha=0.3)

    ax2.plot(range(1, len(history['accuracy'])+1), history['accuracy'], 'g-', linewidth=2)
    ax2.set_xlabel('Epoch')
    ax2.set_ylabel('Accuracy')
    ax2.set_title('Training Accuracy')
    ax2.set_ylim([0, 1.02])
    ax2.grid(True, alpha=0.3)

    plt.tight_layout()
    plt.show()
    return


@app.cell
def _(
    X_test_tensor,
    accuracy_score,
    classification_report,
    test_data,
    torch,
    trained_model,
):
    # Evaluate on test set
    trained_model.eval()
    with torch.no_grad():
        outputs = trained_model(X_test_tensor)
        _, predicted = torch.max(outputs.data, 1)
        y_pred_nn = predicted.cpu().numpy()

    acc_nn = accuracy_score(test_data.target, y_pred_nn)
    print(f"Neural Network Test Accuracy: {acc_nn:.4f}")
    print("\nClassification Report:")
    print(classification_report(test_data.target, y_pred_nn, 
                                target_names=test_data.target_names, digits=3))
    return (acc_nn,)


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---
    ## Part 4: Model Comparison and Analysis
    """)
    return


@app.cell
def _(acc_lr, acc_nb_bow, acc_nb_tfidf, acc_nn, np, pd, plt, test_data):
    # Compare all models
    results = pd.DataFrame({
        'Model': [
            'Naive Bayes (BoW)',
            'Naive Bayes (TF-IDF)',
            'Logistic Regression',
            'Neural Network'
        ],
        'Accuracy': [
            acc_nb_bow,
            acc_nb_tfidf,
            acc_lr,
            acc_nn
        ]
    }).sort_values('Accuracy', ascending=True)

    # Create visualization
    _fig, _ax = plt.subplots(figsize=(10, 5))
    _colors = plt.cm.viridis(np.linspace(0.3, 0.9, len(results)))
    _bars = _ax.barh(results['Model'], results['Accuracy'], color=_colors, edgecolor='black')

    # Add value labels
    for _bar, acc in zip(_bars, results['Accuracy']):
        _ax.text(acc + 0.005, _bar.get_y() + _bar.get_height()/2, 
                f'{acc:.3f}', va='center', fontsize=11, fontweight='bold')

    # What would we get by always guessing the most common category?
    guess_acc = np.bincount(test_data.target).max() / len(test_data.target)

    _ax.set_xlabel('Test Accuracy', fontsize=12)
    _ax.set_title('Model Comparison', fontsize=14, fontweight='bold')
    _ax.set_xlim([0, 1.1])
    _ax.axvline(x=guess_acc, color='red', linestyle='--', label=f'Always guess the most common category ({guess_acc:.0%})')
    _ax.legend(loc='upper center', bbox_to_anchor=(0.5, -0.15))
    plt.tight_layout()
    plt.show()

    print("\nResults Summary:")
    print(results.to_string(index=False))
    return


@app.cell
def _(confusion_matrix, plt, sns, test_data, y_pred_nb_tfidf):
    # Confusion matrix for best model (Naive Bayes with TF-IDF)
    cm = confusion_matrix(test_data.target, y_pred_nb_tfidf)

    _fig, _ax = plt.subplots(figsize=(10, 8))
    sns.heatmap(cm, annot=True, fmt='d', cmap='Blues',
                xticklabels=test_data.target_names,
                yticklabels=test_data.target_names,
                ax=_ax, annot_kws={'size': 14})
    _ax.set_xlabel('Predicted Label', fontsize=12)
    _ax.set_ylabel('True Label', fontsize=12)
    _ax.set_title('Confusion Matrix - Naive Bayes with TF-IDF', fontsize=14, fontweight='bold')
    plt.tight_layout()
    plt.show()

    # Calculate per-class accuracy
    print("\nPer-class accuracy:")
    for _i, _name in enumerate(test_data.target_names):
        class_total = cm[_i].sum()
        class_correct = cm[_i, _i]
        print(f"  {_name}: {class_correct}/{class_total} = {class_correct/class_total:.1%}")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Exercise 4: Error Analysis

    Let's examine where our logistic regression model makes mistakes. Understanding errors helps improve the model!
    """)
    return


@app.cell
def _(lr, np, test_data, textwrap, tfidf_vectorizer, y_pred_lr):
    def analyze_misclassification(doc_idx, true_label, pred_label, data, vectorizer, classifier):
        """
        Analyze WHY a document was misclassified by examining feature contributions.
        """
        feature_names = vectorizer.get_feature_names_out()
        doc_vector = vectorizer.transform([data.data[doc_idx]]).toarray()[0]
    
        # Get words present in this document
        doc_word_indices = np.nonzero(doc_vector)[0]
    
        # Get classifier weights for true and predicted classes
        true_weights = classifier.coef_[true_label]
        pred_weights = classifier.coef_[pred_label]
    
        # Calculate contribution of each word: tfidf_value * weight
        contributions_to_pred = []
        contributions_to_true = []
    
        for word_idx in doc_word_indices:
            word = feature_names[word_idx]
            tfidf_val = doc_vector[word_idx]
            pred_contrib = tfidf_val * pred_weights[word_idx]
            true_contrib = tfidf_val * true_weights[word_idx]
        
            contributions_to_pred.append((word, pred_contrib, true_contrib))
            contributions_to_true.append((word, true_contrib, pred_contrib))
    
        # Sort by how much more each word favors the predicted (wrong) class than the true one
        contributions_to_pred.sort(key=lambda x: x[1] - x[2], reverse=True)
    
        return contributions_to_pred


    def show_errors(true_labels, predictions, data, vectorizer, classifier, n=3):
        """
        Show misclassified examples with analysis of WHY they were misclassified.
        """
        errors = np.where(true_labels != predictions)[0]
        print(f"Found {len(errors)} misclassified documents ({len(errors)/len(true_labels):.1%} error rate)\n")
    
        shown = 0
        for idx in errors:
            if shown >= n:
                break
            
            text = data.data[idx].strip()
            if len(text) < 50:  # Skip very short documents
                continue
        
            shown += 1
            true_label = true_labels[idx]
            pred_label = predictions[idx]
        
            print(f"{'='*80}")
            print(f"Error {shown}:")
            print(f"  True label:  {data.target_names[true_label]}")
            print(f"  Predicted:   {data.target_names[pred_label]}")
        
            # Show text preview
            preview = ' '.join(text.split())[:400]
            print(f"\nText preview:")
            print(textwrap.fill(f"{preview}...", 80, initial_indent='  ', subsequent_indent='  '))
        
            # Analyze why it was misclassified
            contributions = analyze_misclassification(
                idx, true_label, pred_label, data, vectorizer, classifier
            )
        
            if contributions:
                print(f"\n  WHY was it classified as '{data.target_names[pred_label]}'?")
                print(f"  Top words pushing toward WRONG class ('{data.target_names[pred_label]}'):")
                for word, pred_contrib, true_contrib in contributions[:5]:
                    print(f"    '{word}': {pred_contrib:+.3f} for {data.target_names[pred_label]}, "
                          f"{true_contrib:+.3f} for {data.target_names[true_label]}")
            
                # Show words that would have helped correct classification
                contributions_by_true = sorted(contributions, key=lambda x: x[2] - x[1], reverse=True)
                print(f"\n  Top words supporting CORRECT class ('{data.target_names[true_label]}'):")
                for word, pred_contrib, true_contrib in contributions_by_true[:5]:
                    print(f"    '{word}': {true_contrib:+.3f} for {data.target_names[true_label]}, "
                          f"{pred_contrib:+.3f} for {data.target_names[pred_label]}")
        
            print()

    show_errors(test_data.target, y_pred_lr, test_data, tfidf_vectorizer, lr, n=3)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    **Questions to consider:**

    1. **Ambiguous vocabulary**: Do any words appear with high weights for *both* the true and predicted class? These ambiguous words make classification harder.

    2. **Domain overlap**: Some documents might genuinely contain content from multiple categories (e.g., selling space-related items could overlap `misc.forsale` and `sci.space`).

    3. **Possible improvements**:
       - Add bigrams/trigrams to capture phrases like "for sale" or "space shuttle"
       - Use more sophisticated preprocessing (lemmatization, named entity recognition)
       - Try ensemble methods that combine multiple classifiers
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---
    ## Part 5: Advanced Analysis - Cross-Validation

    So far we've used a single train/test split. But how confident can we be in our results? **Cross-validation** gives us a more robust estimate of model performance.
    """)
    return


@app.cell
def _(
    CountVectorizer,
    LogisticRegression,
    MultinomialNB,
    Pipeline,
    TfidfVectorizer,
    train_data,
):
    from sklearn.model_selection import cross_val_score, StratifiedKFold

    # Use 5-fold cross-validation
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

    # Create pipelines for fair comparison (vectorizer + classifier)
    pipelines = {
        'NB + BoW': Pipeline([
            ('vectorizer', CountVectorizer(max_features=5000, min_df=2, max_df=0.8, stop_words='english')),
            ('classifier', MultinomialNB())
        ]),
        'NB + TF-IDF': Pipeline([
            ('vectorizer', TfidfVectorizer(max_features=5000, min_df=2, max_df=0.8, stop_words='english', sublinear_tf=True)),
            ('classifier', MultinomialNB())
        ]),
        'LR + TF-IDF': Pipeline([
            ('vectorizer', TfidfVectorizer(max_features=5000, min_df=2, max_df=0.8, stop_words='english', sublinear_tf=True)),
            ('classifier', LogisticRegression(max_iter=1000, random_state=42))
        ])
    }

    # Run cross-validation
    print("Running 5-fold cross-validation...\n")
    cv_results = {}
    for _name, pipeline in pipelines.items():
        scores = cross_val_score(pipeline, train_data.data, train_data.target, cv=cv, scoring='accuracy')
        cv_results[_name] = scores
        print(f"{_name}:")
        print(f"  Scores: {scores.round(4)}")
        print(f"  Mean: {scores.mean():.4f} (+/- {scores.std()*2:.4f})")
        print()
    return (cv_results,)


@app.cell
def _(cv_results, plt):
    # Visualize cross-validation results
    _fig, _ax = plt.subplots(figsize=(10, 6))

    positions = range(len(cv_results))
    bp = _ax.boxplot([cv_results[name] for name in cv_results.keys()], 
                    positions=positions, widths=0.6, patch_artist=True)

    # Color the boxes
    _colors = ['#3498db', '#2ecc71', '#e74c3c']
    for patch, _color in zip(bp['boxes'], _colors):
        patch.set_facecolor(_color)
        patch.set_alpha(0.7)

    _ax.set_xticklabels(cv_results.keys(), fontsize=11)
    _ax.set_ylabel('Accuracy', fontsize=12)
    _ax.set_title('5-Fold Cross-Validation Results', fontsize=14, fontweight='bold')
    _ax.set_ylim([0.85, 0.95])
    _ax.grid(axis='y', alpha=0.3)

    # Add mean markers
    means = [cv_results[name].mean() for name in cv_results.keys()]
    _ax.scatter(positions, means, color='black', s=100, zorder=5, marker='D', label='Mean')
    _ax.legend()

    plt.tight_layout()
    plt.show()
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---
    ## Part 6: Advanced Analysis - Learning Curves

    How much training data do we actually need? **Learning curves** show how performance changes as we add more training data.
    """)
    return


@app.cell
def _(MultinomialNB, Pipeline, TfidfVectorizer, np, train_data):
    from sklearn.model_selection import learning_curve

    # Create the best pipeline
    best_pipeline = Pipeline([
        ('vectorizer', TfidfVectorizer(max_features=5000, min_df=2, max_df=0.8, stop_words='english', sublinear_tf=True)),
        ('classifier', MultinomialNB())
    ])

    # Calculate learning curve
    print("Computing learning curve (this may take a minute)...")
    train_sizes, train_scores, test_scores = learning_curve(
        best_pipeline, 
        train_data.data, 
        train_data.target,
        train_sizes=np.linspace(0.1, 1.0, 10),
        cv=5,
        scoring='accuracy',
        n_jobs=-1
    )

    # Calculate mean and std
    train_mean = train_scores.mean(axis=1)
    train_std = train_scores.std(axis=1)
    test_mean = test_scores.mean(axis=1)
    test_std = test_scores.std(axis=1)

    print("Done!")
    return test_mean, test_std, train_mean, train_sizes, train_std


@app.cell
def _(np, plt, test_mean, test_std, train_mean, train_sizes, train_std):
    # Plot learning curve
    _fig, _ax = plt.subplots(figsize=(10, 6))

    # Training score
    _ax.fill_between(train_sizes, train_mean - train_std, train_mean + train_std, alpha=0.2, color='blue')
    _ax.plot(train_sizes, train_mean, 'o-', color='blue', label='Training score', linewidth=2)

    # Cross-validation score
    _ax.fill_between(train_sizes, test_mean - test_std, test_mean + test_std, alpha=0.2, color='green')
    _ax.plot(train_sizes, test_mean, 'o-', color='green', label='Cross-validation score', linewidth=2)

    _ax.set_xlabel('Training Set Size', fontsize=12)
    _ax.set_ylabel('Accuracy', fontsize=12)
    _ax.set_title('Learning Curve - Naive Bayes with TF-IDF', fontsize=14, fontweight='bold')
    _ax.legend(loc='lower right', fontsize=11)
    _ax.set_ylim([0.7, 1.0])
    _ax.grid(True, alpha=0.3)

    plt.tight_layout()
    plt.show()

    # Smallest training set that comes within 1 percentage point of the full set
    plateau = train_sizes[np.argmax(test_mean >= test_mean[-1] - 0.01)]

    print("\nInsights from Learning Curve:")
    print(f"  - With only {train_sizes[2]:.0f} samples, we achieve {test_mean[2]:.1%} accuracy")
    print(f"  - With {plateau:.0f} samples, we are within 1 percentage point of using all {train_sizes[-1]:.0f} ({test_mean[-1]:.1%})")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---
    ## Part 7: Advanced Analysis - Document Embeddings Visualization

    Let's visualize how our TF-IDF representations separate the different categories using dimensionality reduction (PCA).
    """)
    return


@app.cell
def _(X_train_tfidf):
    from sklearn.decomposition import PCA

    # Use PCA for fast visualization
    print("Reducing TF-IDF dimensions for visualization...")

    pca_2 = PCA(n_components=2, random_state=42)
    X_pca_2 = pca_2.fit_transform(X_train_tfidf.toarray())

    print(f"Reduced from {X_train_tfidf.shape[1]} to 2 dimensions")
    print(f"Variance explained by 2 components: {pca_2.explained_variance_ratio_.sum():.1%}")
    return (X_pca_2,)


@app.cell
def _(X_pca_2, plt, train_data):
    # Create visualization
    _fig, _ax = plt.subplots(figsize=(12, 8))

    _colors = ['#2ecc71', '#3498db', '#9b59b6', '#e74c3c']
    markers = ['o', 's', '^', 'D']

    for _i, (_color, marker, _name) in enumerate(zip(_colors, markers, train_data.target_names)):
        mask = train_data.target == _i
        _ax.scatter(X_pca_2[mask, 0], X_pca_2[mask, 1], 
                   c=_color, marker=marker, label=_name, alpha=0.6, s=30, edgecolors='white')

    _ax.set_xlabel('First Principal Component', fontsize=12)
    _ax.set_ylabel('Second Principal Component', fontsize=12)
    _ax.set_title('Document Embeddings (TF-IDF + PCA)', fontsize=14, fontweight='bold')
    _ax.legend(loc='best', fontsize=10)
    _ax.grid(True, alpha=0.3)

    plt.tight_layout()
    plt.show()

    print("\nObservations:")
    print("  - Each category spreads toward its own region, with a lot of overlap near the middle")
    print("  - These 2 dimensions keep only a little of the variance, so some categories")
    print("    that overlap here are easier to tell apart in the full space")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---
    ## Part 8: Advanced Analysis - Word Importance Visualization

    Let's create a visualization of the most important words for each category.
    """)
    return


@app.cell
def _(lr, np, plt, tfidf_vectorizer, train_data):
    def plot_feature_importance(vectorizer, classifier, class_names, n_top=15):
        """
        Create a visualization of top features for each class.
        """
        feature_names = vectorizer.get_feature_names_out()
        n_classes = len(class_names)
    
        fig, axes = plt.subplots(2, 2, figsize=(14, 10))
        axes = axes.flatten()
        colors = ['#2ecc71', '#3498db', '#9b59b6', '#e74c3c']
    
        for i, (ax, name, color) in enumerate(zip(axes, class_names, colors)):
            # Get top features for this class
            weights = classifier.coef_[i]
            top_indices = np.argsort(weights)[-n_top:]
            top_features = [(feature_names[idx], weights[idx]) for idx in top_indices]
        
            words = [f[0] for f in top_features]
            scores = [f[1] for f in top_features]
        
            ax.barh(words, scores, color=color, edgecolor='black')
            ax.set_xlabel('Weight', fontsize=10)
            ax.set_title(f'{name}', fontsize=12, fontweight='bold')
            ax.grid(axis='x', alpha=0.3)
    
        plt.suptitle('Top Predictive Words by Category', fontsize=14, fontweight='bold', y=1.02)
        plt.tight_layout()
        plt.show()

    plot_feature_importance(tfidf_vectorizer, lr, train_data.target_names)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---
    ## Part 9: Class Imbalance (Real-World Challenge)

    What happens when some classes have many more examples than others? This is common in real applications!
    """)
    return


@app.cell
def _(X_train_tfidf, np, train_data):
    def create_imbalanced_dataset(X, y, target_names, imbalance_ratio=0.1):
        """
        Create an imbalanced dataset by downsampling some classes.
        """
        indices_to_keep = []
    
        for class_id in range(len(target_names)):
            class_indices = np.where(y == class_id)[0]
        
            if class_id == 0:  # Keep all of first class
                indices_to_keep.extend(class_indices)
            else:  # Downsample others
                n_to_keep = max(int(len(class_indices) * imbalance_ratio), 10)
                sampled = np.random.choice(class_indices, size=n_to_keep, replace=False)
                indices_to_keep.extend(sampled)
    
        return indices_to_keep

    # Create imbalanced training set
    np.random.seed(42)
    imbalanced_indices = create_imbalanced_dataset(
        X_train_tfidf, train_data.target, train_data.target_names
    )
    X_train_imb = X_train_tfidf[imbalanced_indices]
    y_train_imb = train_data.target[imbalanced_indices]

    print("Imbalanced class distribution:")
    for _i, _name in enumerate(train_data.target_names):
        _count = np.sum(y_train_imb == _i)
        _pct = _count / len(y_train_imb) * 100
        print(f"  {_name}: {_count} ({_pct:.1f}%)")
    return X_train_imb, y_train_imb


@app.cell
def _(
    LogisticRegression,
    X_test_tfidf,
    X_train_imb,
    classification_report,
    test_data,
    y_train_imb,
):
    # Train on imbalanced data WITHOUT handling imbalance
    lr_imb = LogisticRegression(max_iter=1000, random_state=42)
    lr_imb.fit(X_train_imb, y_train_imb)
    y_pred_imb = lr_imb.predict(X_test_tfidf)

    print("Results WITHOUT handling class imbalance:")
    print(classification_report(test_data.target, y_pred_imb, 
                                target_names=test_data.target_names, digits=3))
    return


@app.cell
def _(
    LogisticRegression,
    X_test_tfidf,
    X_train_imb,
    classification_report,
    test_data,
    y_train_imb,
):
    # Train WITH class weight balancing
    lr_balanced = LogisticRegression(
        max_iter=1000,
        class_weight='balanced',  # Automatically adjust for imbalance
        random_state=42
    )
    lr_balanced.fit(X_train_imb, y_train_imb)
    y_pred_balanced = lr_balanced.predict(X_test_tfidf)

    print("Results WITH balanced class weights:")
    print(classification_report(test_data.target, y_pred_balanced, 
                                target_names=test_data.target_names, digits=3))

    print("\nKey takeaway: class_weight='balanced' helps recover minority class performance!")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---
    ## Part 10: Discussion Questions

    1. **BoW vs TF-IDF**: When might you prefer one over the other? What are the trade-offs?

    2. **Linear vs Neural**: Why didn't the neural network significantly outperform logistic regression? When might you expect neural networks to do better?

    3. **Feature Engineering**: How important was feature engineering compared to model choice? What does this tell us about NLP?

    4. **Evaluation Metrics**: When might accuracy be a poor metric? What other metrics matter?

    5. **Scalability**: Which approach would scale best to millions of documents? Thousands of classes?

    6. **Interpretability**: Which models are most interpretable? Why does interpretability matter?
    """)
    return


if __name__ == "__main__":
    app.run()
