# /// script
# requires-python = ">=3.11"
# dependencies = ["marimo>=0.25.2", "marimo-grader-client>=0.2.4", "mograder>=0.3.28", "matplotlib>=3.11.2", "numpy>=2.5.5", "torch>=2.16.0", "tqdm>=4.70.2", "transformers>=5.27.1"]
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
    # Assignment 5: Build and Train a GPT Model

    **PSYC 51.17: Models of Language and Communication**

    **Due Date: February 22, 2027 at 11:59 PM EST**

    ---

    ## Overview

    In this capstone-style assignment, you will build a GPT (Generative Pre-trained Transformer) model from the ground up and train it to generate text.

    ### Learning Objectives

    - Implement transformer architecture components (attention, FFN, layer norm)
    - Understand autoregressive language modeling
    - Implement causal (masked) self-attention
    - Build a complete training pipeline
    - Apply different text generation strategies
    - Analyze learned representations

    ---
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Table of Contents

    1. [Setup and Installation](#1-setup-and-installation)
    2. [Dataset Selection and Loading](#2-dataset-selection-and-loading)
    3. [Transformer Components](#3-transformer-components)
    4. [GPT Model](#4-gpt-model)
    5. [Training Pipeline](#5-training-pipeline)
    6. [Text Generation](#6-text-generation)
    7. [Analysis and Visualization](#7-analysis-and-visualization)
    8. [Comparison with Pre-trained Models](#8-comparison-with-pre-trained-models)
    9. [Conclusion](#9-conclusion)
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 1. Setup and Installation

    This notebook lists the packages it needs, so there is nothing to install. To use another package, add it in the Packages panel.

    When you add code, keep two marimo rules in mind:

    - Each variable can be defined in only one cell. Start a name with an underscore (`_i`, `_fig`) to keep it private to its cell.
    - When you run a cell, marimo also reruns every cell that uses its variables. If that is slow, set **On cell change** to **lazy** in the runtime settings.
    """)
    return


@app.cell
def _():
    # Core imports
    import torch
    import torch.nn as nn
    import torch.nn.functional as F
    from torch.utils.data import Dataset, DataLoader
    import numpy as np
    import math
    from tqdm import tqdm
    import matplotlib.pyplot as plt

    # Set device
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f"Using device: {device}")
    if torch.cuda.is_available():
        print(f"GPU: {torch.cuda.get_device_name(0)}")

    # Set random seeds
    torch.manual_seed(42)
    np.random.seed(42)
    return device, nn, torch


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 2. Dataset Selection and Loading

    Choose a dataset:
    - Shakespeare (small, good for testing)
    - Code (Python from GitHub)
    - Stories/Creative Writing
    - Domain-specific text
    """)
    return


@app.cell
def _():
    # Option 1: Shakespeare dataset (small, good for initial testing)
    import urllib.request

    urllib.request.urlretrieve('https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt', 'shakespeare.txt')

    with open('shakespeare.txt', 'r') as _f:
        text = _f.read()

    print(f"Dataset size: {len(text):,} characters")
    print(f"\nSample text:")
    print(text[:500])
    return (text,)


@app.cell
def _(text):
    # Tokenization - you can use character-level or BPE
    # Option A: Character-level (simpler)
    chars = sorted(list(set(text)))
    vocab_size = len(chars)
    print(f"Vocabulary size: {vocab_size}")

    # Create mappings
    stoi = {ch: i for i, ch in enumerate(chars)}
    itos = {i: ch for i, ch in enumerate(chars)}
    encode = lambda s: [stoi[c] for c in s]
    decode = lambda l: ''.join([itos[i] for i in l])

    # Option B: Use GPT-2 tokenizer (more realistic)
    # from transformers import GPT2Tokenizer
    # tokenizer = GPT2Tokenizer.from_pretrained('gpt2')
    # vocab_size = tokenizer.vocab_size
    return encode, vocab_size


@app.cell
def _(encode, text, torch):
    # Prepare data
    data = torch.tensor(encode(text), dtype=torch.long)
    print(f"Data shape: {data.shape}")

    # Train/val split
    n = int(0.9 * len(data))
    train_data = data[:n]
    val_data = data[n:]
    print(f"Train: {len(train_data):,} tokens")
    print(f"Val: {len(val_data):,} tokens")
    return train_data, val_data


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 3. Transformer Components

    Implement the core building blocks of GPT.
    """)
    return


@app.cell
def _():
    # Hyperparameters
    batch_size = 64
    block_size = 256  # context length
    n_embd = 384      # embedding dimension
    n_head = 6        # number of attention heads
    n_layer = 6       # number of transformer blocks
    dropout = 0.2
    learning_rate = 3e-4
    max_iters = 5000
    eval_interval = 500
    eval_iters = 200
    return (
        batch_size,
        block_size,
        dropout,
        learning_rate,
        n_embd,
        n_head,
        n_layer,
    )


@app.cell
def _(nn):
    # TODO: Implement Multi-Head Self-Attention with Causal Masking
    class MultiHeadAttention(nn.Module):
        """Multi-head self-attention with causal masking."""
    
        def __init__(self, n_embd, n_head, dropout, block_size):
            super().__init__()
            # Your implementation here
            pass
    
        def forward(self, x):
            # Your implementation here
            pass

    return


@app.cell
def _(nn):
    # TODO: Implement Feed-Forward Network
    class FeedForward(nn.Module):
        """Position-wise feed-forward network."""
    
        def __init__(self, n_embd, dropout):
            super().__init__()
            # Your implementation here
            pass
    
        def forward(self, x):
            # Your implementation here
            pass

    return


@app.cell
def _(nn):
    # TODO: Implement Transformer Block
    class TransformerBlock(nn.Module):
        """Transformer block with attention and FFN."""
    
        def __init__(self, n_embd, n_head, dropout, block_size):
            super().__init__()
            # Your implementation here
            pass
    
        def forward(self, x):
            # Your implementation here
            pass

    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 4. GPT Model

    Assemble the complete GPT model.
    """)
    return


@app.cell
def _(nn):
    # TODO: Implement GPT Model
    class GPT(nn.Module):
        """GPT Language Model."""
    
        def __init__(self, vocab_size, n_embd, n_head, n_layer, block_size, dropout):
            super().__init__()
            # Your implementation here
            pass
    
        def forward(self, idx, targets=None):
            # Your implementation here
            pass
    
        def generate(self, idx, max_new_tokens, temperature=1.0, top_k=None):
            """Generate text autoregressively."""
            # Your implementation here
            pass

    return (GPT,)


@app.cell
def _(GPT, block_size, device, dropout, n_embd, n_head, n_layer, vocab_size):
    # Create model
    model = GPT(
        vocab_size=vocab_size,
        n_embd=n_embd,
        n_head=n_head,
        n_layer=n_layer,
        block_size=block_size,
        dropout=dropout
    ).to(device)

    # Print model size
    num_params = sum(p.numel() for p in model.parameters())
    print(f"Model parameters: {num_params:,}")
    return model, num_params


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 5. Training Pipeline
    """)
    return


@app.cell
def _(batch_size, block_size, device, torch, train_data, val_data):
    # Data loading function
    def get_batch(split):
        data = train_data if split == 'train' else val_data
        ix = torch.randint(len(data) - block_size, (batch_size,))
        x = torch.stack([data[i:i+block_size] for i in ix])
        y = torch.stack([data[i+1:i+block_size+1] for i in ix])
        return x.to(device), y.to(device)

    return


@app.cell
def _(learning_rate, model, num_params, torch):
    # TODO: Implement training loop
    # (there is nothing to optimize until your GPT class has parameters)
    optimizer = torch.optim.AdamW(model.parameters(), lr=learning_rate) if num_params > 0 else None

    # Your training loop here
    # ...

    # After training, set this to your trained model. Use trained_model (not model) in the
    # cells below: marimo then runs them after training, and again whenever you retrain.
    trained_model = None
    return (trained_model,)


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 6. Text Generation

    Implement different sampling strategies: greedy, temperature, top-k, nucleus.
    """)
    return


@app.cell
def _(device, encode, mo, torch, trained_model):
    # TODO: Generate text with different strategies
    mo.stop(trained_model is None, mo.md("**Train your model first.** This cell runs once `trained_model` is set."))
    prompt = "ROMEO:"
    context = torch.tensor([encode(prompt)], dtype=torch.long, device=device)

    # Greedy decoding
    print("Greedy decoding:")
    # ...

    # Temperature sampling
    print("\nTemperature sampling (T=0.8):")
    # ...

    # Top-k sampling
    print("\nTop-k sampling (k=40):")
    # ...

    # Nucleus sampling
    print("\nNucleus sampling (p=0.9):")
    # ...
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 7. Analysis and Visualization
    """)
    return


@app.cell
def _():
    # TODO: Visualize attention patterns
    # Your implementation here
    # ...
    return


@app.cell
def _():
    # TODO: Visualize token embeddings (UMAP or t-SNE)
    # Your implementation here
    # ...
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 8. Comparison with Pre-trained Models
    """)
    return


@app.cell
def _():
    # TODO: Compare with GPT-2
    from transformers import GPT2LMHeadModel, GPT2Tokenizer

    # Your comparison here
    # ...
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 9. Conclusion

    *Summarize your implementation, discuss training dynamics, analyze results, and reflect on what you learned.*

    TODO: Your conclusion here...
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---

    **To submit:** Sign in at the top of this notebook, then press **Submit** below. You can submit again until the deadline.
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
