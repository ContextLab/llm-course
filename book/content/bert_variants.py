# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "marimo>=0.25.2",
#     "matplotlib>=3.11.2",
#     "numpy>=2.5.5",
#     "torch>=2.16.0",
#     "transformers>=5.27.1",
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
    # BERT variants — interactive exploration

    **PSYC 51.17: Models of language and communication**

    **Week 7**

    ---

    ## Learning objectives

    By the end of this session, you will:

    1. Compare predictions across BERT variants (RoBERTa, ALBERT, DistilBERT)
    2. Benchmark speed and memory efficiency of different architectures
    3. Evaluate embedding quality and semantic clustering across models
    4. Explore ELECTRA's unique replaced token detection objective

    ## Setup

    Read this page as is, or press **Open in molab** at the top to run and change the code. The controls respond only when the notebook is running. The first run downloads about 1.3 GB of models. No GPU is needed.
    """)
    return


@app.cell
def _():
    import time

    import torch
    import numpy as np
    import matplotlib.pyplot as plt
    from transformers import AutoModel, AutoTokenizer, ElectraForPreTraining, pipeline
    from transformers.utils import logging

    # Hide loading messages and progress bars
    logging.set_verbosity_error()
    logging.disable_progress_bar()
    return AutoModel, AutoTokenizer, ElectraForPreTraining, np, pipeline, plt, time, torch


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 1: Comparing fill-mask predictions across variants

    While the original BERT was a breakthrough, many variants have since improved upon its design. **RoBERTa** changed the training recipe, **ALBERT** reduced parameters through sharing, and **DistilBERT** used knowledge distillation to create a smaller, faster model. Let's see how their predictions differ.
    """)
    return


@app.cell
def _(pipeline):
    # Define the models we want to compare
    model_names = {
        "BERT": "bert-base-uncased",
        "RoBERTa": "roberta-base",
        "ALBERT": "albert-base-v2",
        "DistilBERT": "distilbert-base-uncased",
    }

    # Load pipelines (the first run downloads the models, which may take a few minutes)
    pipelines = {name: pipeline("fill-mask", model=model_id) for name, model_id in model_names.items()}
    return model_names, pipelines


@app.cell
def _(pipelines):
    def compare_predictions(sentence_template):
        print(f"Sentence: {sentence_template}")
        print(f"{'Model':<12} | {'Top Prediction':<15} | {'Score'}")
        print("-" * 45)
        for name, pipe in pipelines.items():
            # Handle different mask tokens (BERT uses [MASK], RoBERTa uses <mask>)
            result = pipe(sentence_template.replace("[MASK]", pipe.tokenizer.mask_token))[0]
            print(f"{name:<12} | {result['token_str'].strip():<15} | {result['score']:.4f}")
        print()

    # Compare on a few different contexts
    compare_predictions("The capital of France is [MASK].")
    compare_predictions("The scientist won the Nobel Prize for their work on [MASK].")
    compare_predictions("I went to the [MASK] to buy some bread.")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 💡 Discussion

    - Did all models agree on the top prediction? If not, which ones diverged?
    - RoBERTa was trained on much more data than BERT. Can you find a sentence where RoBERTa seems more "knowledgeable"?
    - ALBERT is much smaller than BERT but often performs similarly. Does it seem as capable in these simple tests?
    - Notice the different mask tokens. Why might different models choose different special tokens?
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 2: Speed and memory benchmarking

    In production environments, we often care about **latency** (how fast is the prediction?) and **memory footprint** (how big is the model?). Let's benchmark our variants to see the trade-offs.
    """)
    return


@app.cell
def _(AutoModel, AutoTokenizer, model_names, time, torch):
    benchmark_sentences = ["The quick brown fox jumps over the lazy dog."] * 200
    benchmarks = {}

    for _name, _model_id in model_names.items():
        _tokenizer = AutoTokenizer.from_pretrained(_model_id)
        _model = AutoModel.from_pretrained(_model_id)

        # Count parameters
        _num_params = sum(p.numel() for p in _model.parameters())

        # Measure inference time
        with torch.no_grad():
            _model(**_tokenizer(benchmark_sentences[0], return_tensors="pt"))  # warm up
            _start = time.perf_counter()
            for _sent in benchmark_sentences:
                _model(**_tokenizer(_sent, return_tensors="pt"))
            _elapsed = time.perf_counter() - _start

        benchmarks[_name] = {"params": _num_params / 1e6, "time": _elapsed}  # params in millions

    print("Benchmark results:")
    for _name, _data in benchmarks.items():
        print(f"{_name:<12}: {_data['params']:>6.1f}M params, {_data['time']:>6.2f}s for 200 sentences")
    return (benchmarks,)


@app.cell
def _(benchmarks, plt):
    # Visualize the trade-offs
    _names = list(benchmarks)
    _fig, (_ax1, _ax2) = plt.subplots(1, 2, figsize=(11, 4.5))

    _bars = _ax1.bar(_names, [benchmarks[n]["params"] for n in _names], color="#00693e")  # Dartmouth Green
    _ax1.bar_label(_bars, fmt="%.1f")
    _ax1.margins(y=0.1)
    _ax1.set_ylabel("Parameters (millions)")
    _ax1.set_title("Model size")

    _bars = _ax2.bar(_names, [benchmarks[n]["time"] for n in _names], color="#267aba")  # Blue
    _ax2.bar_label(_bars, fmt="%.2f")
    _ax2.margins(y=0.1)
    _ax2.set_ylabel("Seconds for 200 sentences")
    _ax2.set_title("Inference time")

    plt.suptitle("BERT variants: size and speed", fontsize=14)
    plt.tight_layout()
    _fig
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 💡 Discussion

    - Which model is the fastest? Is it also the smallest?
    - ALBERT has very few parameters compared to BERT. Why is it not significantly faster? (Hint: think about the number of operations vs. the number of unique weights).
    - If you were building a real-time chatbot for a mobile phone, which model would you choose?
    - How does DistilBERT achieve its speedup while maintaining most of BERT's performance?
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 3: Embedding quality comparison

    We can extract a single vector to represent an entire sentence, but the best method depends on the model. **BERT** was trained with Next Sentence Prediction (NSP), so its **[CLS] token** had to carry some information about the whole sentence. **RoBERTa** dropped NSP, so its `<s>` token never got that training, and **mean pooling** (averaging over all tokens) is the usual choice. Let's compare.
    """)
    return


@app.cell
def _(AutoModel, AutoTokenizer, np, torch):
    similarity_sentences = [
        "The cat is sleeping on the mat.",
        "A feline is resting on the rug.",
        "The stock market is volatile today.",
        "Financial indices showed high variance.",
        "The recipe calls for two cups of flour.",
        "Bake the bread at 350 degrees.",
    ]

    def get_embeddings(model_id, sentences, pooling="cls"):
        tokenizer = AutoTokenizer.from_pretrained(model_id)
        model = AutoModel.from_pretrained(model_id)
        inputs = tokenizer(sentences, padding=True, truncation=True, return_tensors="pt")
        with torch.no_grad():
            hidden = model(**inputs).last_hidden_state
        if pooling == "cls":
            # Use the first token: [CLS] for BERT, <s> for RoBERTa
            return hidden[:, 0, :].numpy()
        # Average over the tokens, leaving out padding
        mask = inputs["attention_mask"].unsqueeze(-1).float()
        return ((hidden * mask).sum(dim=1) / mask.sum(dim=1)).numpy()

    def plot_similarity(embeddings, title, ax):
        # Compute cosine similarity
        norm = np.linalg.norm(embeddings, axis=1, keepdims=True)
        sim_matrix = (embeddings @ embeddings.T) / (norm @ norm.T)

        im = ax.imshow(sim_matrix, cmap="YlGnBu", vmin=0.3, vmax=1.0)
        ax.set_title(title, fontsize=13)
        labels = [s[:18] + "..." for s in similarity_sentences]
        ax.set_xticks(range(len(labels)), labels, rotation=45, ha="right", fontsize=9)
        ax.set_yticks(range(len(labels)), labels, fontsize=9)
        for i in range(len(labels)):
            for j in range(len(labels)):
                ax.text(j, i, f"{sim_matrix[i, j]:.2f}", ha="center", va="center", fontsize=9,
                        color="white" if sim_matrix[i, j] > 0.7 else "black")
        return im
    return get_embeddings, plot_similarity, similarity_sentences


@app.cell
def _(mo):
    bert_pooling = mo.ui.dropdown(["cls", "mean"], value="cls", label="BERT pooling")
    roberta_pooling = mo.ui.dropdown(["cls", "mean"], value="mean", label="RoBERTa pooling")
    mo.hstack([bert_pooling, roberta_pooling], justify="start")
    return bert_pooling, roberta_pooling


@app.cell
def _(bert_pooling, get_embeddings, plot_similarity, plt, roberta_pooling, similarity_sentences):
    bert_embs = get_embeddings("bert-base-uncased", similarity_sentences, pooling=bert_pooling.value)
    roberta_embs = get_embeddings("roberta-base", similarity_sentences, pooling=roberta_pooling.value)

    _fig, _axes = plt.subplots(1, 2, figsize=(11, 5.2), layout="constrained")
    plot_similarity(bert_embs, f"BERT similarity ({bert_pooling.value} pooling)", _axes[0])
    _im = plot_similarity(roberta_embs, f"RoBERTa similarity ({roberta_pooling.value} pooling)", _axes[1])
    _fig.colorbar(_im, ax=_axes, label="Cosine similarity", shrink=0.8)
    _fig.suptitle("Semantic clustering across variants", fontsize=16)
    _fig
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 💡 Discussion

    - Do both models successfully group the pairs of similar sentences (cat/feline, market/finance, recipe/bake)?
    - Which model shows higher "contrast" between similar and dissimilar pairs?
    - We used [CLS] pooling for BERT but mean pooling for RoBERTa. Try switching them — what happens to RoBERTa with `cls`? Why does the matrix become nearly all 1s?
    - Try adding a sentence that is syntactically similar but semantically different (e.g., "The stock is sleeping on the mat"). How does the model handle it?
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Part 4: ELECTRA's replaced token detection

    **ELECTRA** uses a different pre-training task called **Replaced Token Detection (RTD)**. Instead of masking tokens, a small "generator" model replaces some tokens with plausible alternatives, and a "discriminator" model tries to identify which tokens were replaced. This is much more efficient than MLM.
    """)
    return


@app.cell
def _(AutoTokenizer, ElectraForPreTraining, torch):
    # Load ELECTRA discriminator
    electra_name = "google/electra-small-discriminator"
    electra_tokenizer = AutoTokenizer.from_pretrained(electra_name)
    electra = ElectraForPreTraining.from_pretrained(
        electra_name,
        # The main version stores its weights in an old format that current PyTorch refuses to open.
        # This version of the same repository has the same weights in the safetensors format.
        revision="7964615d0e87d3862556bbac0a8f531a3e9f694f",
    )

    def fake_probabilities(sentence):
        """Return the tokens and each one's probability of being fake, without [CLS] and [SEP]."""
        inputs = electra_tokenizer(sentence, return_tensors="pt")
        tokens = electra_tokenizer.convert_ids_to_tokens(inputs["input_ids"][0])
        with torch.no_grad():
            logits = electra(**inputs).logits[0]
        return tokens[1:-1], torch.sigmoid(logits).numpy()[1:-1]

    def detect_fake_tokens(sentence):
        print(f"Sentence: {sentence}")
        print(f"{'Token':<12} | {'Fake Prob':<10} | {'Status'}")
        print("-" * 40)
        for token, prob in zip(*fake_probabilities(sentence)):
            print(f"{token:<12} | {prob:<10.4f} | {'FAKE' if prob > 0.5 else 'REAL'}")
        print()

    # Example 1: A natural sentence (all tokens should be marked REAL)
    detect_fake_tokens("The company announced record profits for the third quarter.")

    # Example 2: 'quarter' replaced with 'half' — grammatical but semantically wrong
    # (a year has only two halves)
    detect_fake_tokens("The company announced record profits for the third half.")

    # Example 3: 'case' replaced with 'mystery' — creates redundancy with 'mysterious'
    detect_fake_tokens("The detective solved the mysterious mystery in just two days.")
    return (fake_probabilities,)


@app.cell
def _(mo):
    # Let's visualize the discriminator's confidence.
    # 'painted' has been swapped to 'created': a plausible synonym, but ELECTRA
    # flags 'landscape' as suspicious.
    electra_sentence = mo.ui.text(
        value="The artist created a beautiful landscape of the countryside.",
        label="Sentence",
        full_width=True,
    )
    electra_sentence
    return (electra_sentence,)


@app.cell
def _(electra_sentence, fake_probabilities, plt):
    _tokens, _probs = fake_probabilities(electra_sentence.value)

    _fig, _ax = plt.subplots(figsize=(12, 5))
    _colors = ["#9d162e" if p > 0.5 else "#00693e" for p in _probs]  # Red for fake, green for real
    _ax.bar(range(len(_tokens)), _probs, color=_colors)
    _ax.set_xticks(range(len(_tokens)), _tokens, rotation=45, ha="right", fontsize=12)
    _ax.axhline(y=0.5, color="gray", linestyle="--", label="Decision boundary")
    _ax.set_ylabel("Probability of being 'FAKE'", fontsize=12)
    _ax.set_title("ELECTRA discriminator: identifying 'fake' tokens", fontsize=14)
    _ax.set_ylim(0, 1)
    _ax.legend()
    plt.tight_layout()
    _fig
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### 💡 Discussion

    - In Example 2, did ELECTRA flag "half" as fake? Why is "third half" suspicious even though it's grammatically correct?
    - In Example 3, the discriminator flags "mysterious" rather than "mystery" — why might it flag the *context* around a fake token rather than the fake token itself?
    - In the bar chart, ELECTRA flags "landscape" as fake even though it's the *original* word. The swap was "painted" → "created". Why does suspicion propagate to neighboring tokens?
    - How is this task different from BERT's masked language modeling? Why might it be more efficient? (Hint: how many tokens does each approach learn from per sentence?)
    - Try replacing a word with a close synonym (e.g., "quickly" → "rapidly"). Does ELECTRA flag it?
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Summary

    | Part | What we explored | Key insight |
    |------|-----------------|-------------|
    | Part 1 | Fill-mask comparison | Different tokenizers and training objectives lead to different predictions. |
    | Part 2 | Benchmarking | DistilBERT is smaller and faster than BERT. ALBERT is far smaller, but it does as much computation as BERT, so it is not faster. |
    | Part 3 | Embedding quality | Pooling strategy matters: RoBERTa's first token puts every sentence in nearly the same place, and mean pooling separates them slightly. |
    | Part 4 | ELECTRA | Replaced token detection is a more efficient pre-training task than MLM. |

    ## Further exploration

    1. **Parameter sharing**: Explore ALBERT's cross-layer parameter sharing in more detail—how does it affect the model's internal representations?
    2. **Distillation**: Try to "distill" a small model yourself using a larger BERT model as a teacher on a specific task.
    3. **RoBERTa's data**: RoBERTa was trained on much more data than BERT. Try to find sentences where RoBERTa's "world knowledge" clearly exceeds BERT's.
    4. **ELECTRA Generator**: Use the ELECTRA generator model to create "fake" sentences and see if you can trick the discriminator.
    """)
    return


if __name__ == "__main__":
    app.run()
