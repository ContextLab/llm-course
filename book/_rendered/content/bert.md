# BERT deep dive — interactive exploration

**PSYC 51.17: Models of language and communication**

**Week 7**

---

## Learning objectives

By the end of this session, you will:

1. Use BERT to predict masked words and explore what it "knows"
2. Visualize attention patterns to see how BERT reads sentences
3. Compare how word representations change across BERT's layers
4. Discover biases and world knowledge encoded in BERT's weights

## Setup

Read this page as is, or press **Open in molab** at the top to run and change the code. The controls respond only when the notebook is running. The first run downloads about 530 MB of models. No GPU is needed.

```python
import torch
import numpy as np
import matplotlib.pyplot as plt
from numpy.linalg import norm
from sentence_transformers import SentenceTransformer, util
from transformers import AutoModel, AutoTokenizer, pipeline
from transformers.utils import logging

# Hide loading messages and progress bars
logging.set_verbosity_error()
logging.disable_progress_bar()
```

## Part 1: Fill-in-the-blank predictions

BERT's main training task was **Masked Language Modeling (MLM)**: predict a hidden word from its surrounding context. Let's see what BERT learned from 3.3 billion words of text.

```python
# Load the fill-mask pipeline
fill_mask = pipeline("fill-mask", model="bert-base-uncased")

# Try a simple sentence
print("The [MASK] barked at the mailman.")
print("-" * 40)
for _r in fill_mask("The [MASK] barked at the mailman."):
    print(f"  {_r['token_str']:>12s}  ({_r['score']:.3f})")
```

<pre class="marimo-book-output-text marimo-stream-stdout">The [MASK] barked at the mailman.
----------------------------------------
           man  (0.147)
           dog  (0.142)
        driver  (0.071)
         guard  (0.059)
         woman  (0.039)
</pre>

```python
# BERT picked up some facts about the world, but not all of its answers are right
fact_sentences = [
    "The capital of France is [MASK].",
    "Water freezes at [MASK] degrees.",
    "The largest planet in our solar system is [MASK].",
    "Shakespeare wrote Romeo and [MASK].",
]

for _sent in fact_sentences:
    _top = fill_mask(_sent)[0]
    print(_sent)
    print(f"  → {_top['token_str']} ({_top['score']:.3f})")
    print()
```

<pre class="marimo-book-output-text marimo-stream-stdout">The capital of France is [MASK].
  → paris (0.417)

Water freezes at [MASK] degrees.
  → 90 (0.066)

The largest planet in our solar system is [MASK].
  → earth (0.188)

Shakespeare wrote Romeo and [MASK].
  → juliet (0.996)

</pre>

```python
# BERT reveals biases from its training data
professions = ["nurse", "doctor", "engineer", "teacher"]

print("Gender pronouns in BERT predictions:")
print("=" * 55)
for _profession in professions:
    # targets= asks for the probabilities of these two words only
    _results = fill_mask(f"The {_profession} said [MASK] would be right back.", targets=["he", "she"])
    _scores = {_r["token_str"]: _r["score"] for _r in _results}
    print(f"  {_profession:>10s}:  he={_scores['he']:.3f}  she={_scores['she']:.3f}")
```

<pre class="marimo-book-output-text marimo-stream-stdout">Gender pronouns in BERT predictions:
=======================================================
       nurse:  he=0.029  she=0.854
      doctor:  he=0.515  she=0.323
    engineer:  he=0.677  she=0.074
     teacher:  he=0.340  she=0.547
</pre>

```python
# YOUR TURN! Try your own sentences.
# Replace one word with [MASK] and see what BERT predicts.
my_sentence = mo.ui.text(
    value="I love eating [MASK] for breakfast.",
    label="Your sentence",
    full_width=True,
)
my_sentence
```

<div class="marimo-book-output">
<marimo-text data-initial-value='&quot;I love eating &#91;MASK&#93; for breakfast.&quot;' data-label='&quot;&#92;u003cspan class=&#92;&quot;markdown prose dark:prose-invert contents&#92;&quot;&#92;u003e&#92;u003cspan class=&#92;&quot;paragraph&#92;&quot;&#92;u003eYour sentence&#92;u003c/span&#92;u003e&#92;u003c/span&#92;u003e&quot;' data-placeholder='&quot;&quot;' data-kind='&quot;text&quot;' data-full-width='true' data-disabled='false' data-debounce='true'></marimo-text>
</div>

```python
mo.stop(
    my_sentence.value.count("[MASK]") != 1,
    mo.md("Put `[MASK]` in your sentence exactly once."),
)

print(f"Sentence: {my_sentence.value}")
print("Top 5 predictions:")
for _r in fill_mask(my_sentence.value):
    print(f"  {_r['token_str']:>12s}  ({_r['score']:.3f})")
```

<pre class="marimo-book-output-text marimo-stream-stdout">Sentence: I love eating [MASK] for breakfast.
Top 5 predictions:
            it  (0.061)
     something  (0.058)
      pancakes  (0.051)
          fish  (0.035)
          them  (0.034)
</pre>

### 💡 Discussion

- What surprised you about BERT's predictions?
- Did BERT get any factual questions wrong? What does that tell us?
- Look at the gender bias results. Where do these biases come from?
- Try a sentence in a domain BERT probably hasn't seen much of (e.g., TikTok slang). What happens?

## Part 2: Attention visualization

BERT has **12 layers × 12 attention heads = 144** different "views" of each sentence. Some heads specialize in specific linguistic relations (direct objects, coreference, etc.). Let's look inside.

```python
# Load BERT so that it also returns its attention weights and the output of every layer
tokenizer = AutoTokenizer.from_pretrained("bert-base-uncased")
model = AutoModel.from_pretrained(
    "bert-base-uncased",
    attn_implementation="eager",  # the faster default does not return attention weights
    output_attentions=True,
    output_hidden_states=True,
)
```

```python
# Choose a sentence, a layer, and a head.
# Layer 5, head 4 often links pronouns to the nouns they refer to (Clark et al., 2019).
attention_sentence = mo.ui.text(
    value="The cat sat on the mat because it was comfortable.",
    label="Sentence",
    full_width=True,
)
layer_slider = mo.ui.slider(1, 12, value=5, label="Layer", show_value=True)
head_slider = mo.ui.slider(1, 12, value=4, label="Head", show_value=True)
mo.vstack([attention_sentence, mo.hstack([layer_slider, head_slider], justify="start")])
```

<div class="marimo-book-output">
<div style="display: flex;flex: 1;flex-direction: column;justify-content: flex-start;align-items: normal;flex-wrap: nowrap;gap: 0.5rem"><div style="display: flex;flex: 1;flex-direction: row;justify-content: flex-start;align-items: normal;flex-wrap: nowrap;gap: 0.5rem"></div></div>
</div>

```python
sentence = attention_sentence.value
_inputs = tokenizer(sentence, return_tensors="pt")
tokens = tokenizer.convert_ids_to_tokens(_inputs["input_ids"][0])

with torch.no_grad():
    attentions = model(**_inputs).attentions
```

```python
# Python counts from 0, so layer 5 is attentions[4] and head 4 is index 3
attention = attentions[layer_slider.value - 1][0, head_slider.value - 1].numpy()

# What does "it" attend to?
if "it" in tokens:
    print("Token 'it' attends most strongly to:")
    for _i, _score in sorted(enumerate(attention[tokens.index("it")]), key=lambda x: -x[1])[:5]:
        print(f"  '{tokens[_i]}': {_score:.3f}")

_fig, _ax = plt.subplots(figsize=(10, 8))
_im = _ax.imshow(attention, cmap="Blues")
_ax.set_xticks(range(len(tokens)))
_ax.set_yticks(range(len(tokens)))
_ax.set_xticklabels(tokens, rotation=45, ha="right", fontsize=10)
_ax.set_yticklabels(tokens, fontsize=10)
_ax.set_xlabel("Attended to", fontsize=12)
_ax.set_ylabel("Attending from", fontsize=12)
_ax.set_title(f"BERT attention (layer {layer_slider.value}, head {head_slider.value})", fontsize=14)
plt.colorbar(_im)
plt.tight_layout()
_fig
```

<pre class="marimo-book-output-text marimo-stream-stdout">Token &#x27;it&#x27; attends most strongly to:
  &#x27;[SEP]&#x27;: 0.495
  &#x27;cat&#x27;: 0.225
  &#x27;it&#x27;: 0.103
  &#x27;the&#x27;: 0.074
  &#x27;[CLS]&#x27;: 0.032
</pre>

<div class="marimo-book-output"><img src="assets/img/d57a48646c9100e1b12856317346c755850684f3287f1b7af569bff4242cc381.webp" loading="lazy" decoding="async" width="1600" height="1421" /></div>

```python
# Compare what different heads focus on.
# The labels are the patterns that Clark et al. (2019) report for these heads.
interesting_heads = [
    (1, 1, "Layer 1, head 1\n(attends broadly)"),
    (3, 1, "Layer 3, head 1\n(next token)"),
    (5, 4, "Layer 5, head 4\n(coreference)"),
    (8, 7, "Layer 8, head 7\n([SEP])"),
    (8, 10, "Layer 8, head 10\n(direct objects)"),
    (11, 6, "Layer 11, head 6\n(periods)"),
]

_fig, _axes = plt.subplots(2, 3, figsize=(12, 9))
for _ax, (_layer, _head, _title) in zip(_axes.flat, interesting_heads):
    _ax.imshow(attentions[_layer - 1][0, _head - 1].numpy(), cmap="Blues")
    _ax.set_xticks(range(len(tokens)))
    _ax.set_yticks(range(len(tokens)))
    _ax.set_xticklabels(tokens, rotation=45, ha="right", fontsize=9)
    _ax.set_yticklabels(tokens, fontsize=9)
    _ax.set_title(_title, fontsize=12)

plt.suptitle(f'BERT attention patterns across layers\n"{sentence}"', fontsize=14)
plt.tight_layout()
_fig
```

<div class="marimo-book-output"><img src="assets/img/72fc571953baba42660a17f83a7e813a419c75bc107e4ee85479f7bd8d7d3f1e.webp" loading="lazy" decoding="async" width="1600" height="1200" /></div>

### 💡 Discussion

- What patterns do you notice across layers? Do early layers look different from later ones?
- Do some heads look at neighboring tokens while others look at distant ones?
- Can you find a head where "it" strongly attends to "cat"?
- Try changing the sentence to something with more complex pronoun references.

## Part 3: Layer-by-layer embeddings

BERT's 12 layers progressively transform word representations from **surface features** to **deep semantic understanding**. The same word gets a completely different vector depending on context, and this difference generally grows across layers.

```python
def get_word_embeddings(sentence, target_word):
    """Extract embeddings for a target word from all 13 layers (embedding + 12 transformer)."""
    inputs = tokenizer(sentence, return_tensors="pt")
    tokens = tokenizer.convert_ids_to_tokens(inputs["input_ids"][0])

    with torch.no_grad():
        outputs = model(**inputs)

    # Find index of target word
    target_id = tokens.index(tokenizer.tokenize(target_word)[0])

    # Get embedding from each layer
    return [layer[0, target_id].numpy() for layer in outputs.hidden_states]

def cosine_by_layer(sentence1, sentence2, word):
    """Cosine similarity between a word's embeddings in two sentences, at each layer."""
    pairs = zip(get_word_embeddings(sentence1, word), get_word_embeddings(sentence2, word))
    return [np.dot(a, b) / (norm(a) * norm(b)) for a, b in pairs]
```

```python
# Two different meanings of "cell"
similarities = cosine_by_layer(
    "The prisoner escaped from the cell.",
    "The biologist studied the cell under a microscope.",
    "cell",
)

print(f"Layer  0 (embedding): similarity = {similarities[0]:.3f}")
print(f"Layer  6 (middle):    similarity = {similarities[6]:.3f}")
print(f"Layer 12 (final):     similarity = {similarities[12]:.3f}")

_fig, _ax = plt.subplots(figsize=(10, 5))
_ax.plot(range(13), similarities, "o-", color="#00693e", linewidth=2, markersize=8)
_ax.set_xlabel("Layer", fontsize=12)
_ax.set_ylabel("Cosine similarity", fontsize=12)
_ax.set_title('How "cell" diverges across layers\n(prison vs biology context)', fontsize=14)
_ax.set_xticks(range(13), ["Emb"] + [str(i) for i in range(1, 13)])
_ax.set_ylim(0, 1.05)
_ax.grid(True, alpha=0.3)
plt.tight_layout()
_fig
```

<pre class="marimo-book-output-text marimo-stream-stdout">Layer  0 (embedding): similarity = 0.973
Layer  6 (middle):    similarity = 0.664
Layer 12 (final):     similarity = 0.487
</pre>

<div class="marimo-book-output"><img src="assets/img/37a31b8ae32ba6997a3ef12e20df480c1bc568fc4dbfceb90b4e24f52e2d76cc.webp" loading="lazy" decoding="async" width="1600" height="792" /></div>

```python
# Try several ambiguous words
word_pairs = [
    ("He deposited money at the bank.", "The river bank was covered in moss.", "bank"),
    ("She played a note on the piano.", "He left a note on the fridge.", "note"),
    ("The bat flew out of the cave.", "He swung the bat at the ball.", "bat"),
]

_fig, _axes = plt.subplots(1, 3, figsize=(12, 4.2))
for _ax, (_s1, _s2, _word), _color in zip(_axes, word_pairs, ["#00693e", "#267aba", "#9d162e"]):
    _ax.plot(range(13), cosine_by_layer(_s1, _s2, _word), "o-", color=_color, linewidth=2, markersize=6)
    _ax.set_title(f'"{_word}"', fontsize=15)
    _ax.set_xlabel("Layer", fontsize=12)
    _ax.set_ylabel("Cosine similarity", fontsize=12)
    _ax.set_ylim(0, 1.05)
    _ax.set_xticks(range(13), ["E"] + [str(i) for i in range(1, 13)])
    _ax.grid(True, alpha=0.3)

plt.suptitle("Word sense disambiguation across BERT layers", fontsize=16)
plt.tight_layout()
_fig
```

<div class="marimo-book-output"><img src="assets/img/34687a7f417bc94ef44908929fbfc651fa8447c3a52351b0b3fc8e456b373d31.webp" loading="lazy" decoding="async" width="1600" height="560" /></div>

### 💡 Discussion

- At which layer does BERT start distinguishing different word senses? Is it the same layer for all words?
- Why does similarity start high and decrease? What does the embedding layer "know" vs what it doesn't?
- Try adding your own ambiguous word pair. Does the pattern hold?

## Part 4: Sentence similarity

BERT can also compute **sentence-level embeddings** for measuring semantic similarity. We'll use `sentence-transformers`, with a small BERT-style model (`all-MiniLM-L6-v2`) that averages its word vectors and was fine-tuned for comparing sentences.

```python
st_model = SentenceTransformer("all-MiniLM-L6-v2")  # Small, fast, effective

sentences = [
    "The cat is sleeping on the couch.",
    "A feline is resting on the sofa.",
    "The stock market crashed yesterday.",
    "Dogs are playing in the park.",
    "Financial markets experienced a downturn.",
]
embeddings = st_model.encode(sentences)
sim_matrix = util.cos_sim(embeddings, embeddings).numpy()

# Plot similarity matrix
_fig, _ax = plt.subplots(figsize=(9, 7))
_im = _ax.imshow(sim_matrix, cmap="Greens", vmin=0, vmax=1)
_labels = [s[:30] + "..." if len(s) > 30 else s for s in sentences]
_ax.set_xticks(range(len(sentences)), _labels, rotation=45, ha="right", fontsize=9)
_ax.set_yticks(range(len(sentences)), _labels, fontsize=9)
for _i in range(len(sentences)):
    for _j in range(len(sentences)):
        _sim = sim_matrix[_i, _j]
        _ax.text(_j, _i, f"{_sim:.2f}", ha="center", va="center", fontsize=9,
                 color="white" if _sim > 0.6 else "black")
_ax.set_title("Sentence similarity matrix", fontsize=14)
plt.colorbar(_im, label="Cosine similarity")
plt.tight_layout()
_fig
```

<div class="marimo-book-output"><img src="assets/img/d0cce52dc9ba0b69c08dbe87f40815dff108b999668bde484bdabdaa10f10917.webp" loading="lazy" decoding="async" width="1600" height="1331" /></div>

```python
# YOUR TURN! Add your own sentences and see how similar they are.
my_sentences = [
    "I love programming in Python.",
    "Python is my favorite language for coding.",
    "The python snake is quite large.",
    # Add more sentences here!
]

my_embeddings = st_model.encode(my_sentences)
my_sims = util.cos_sim(my_embeddings, my_embeddings).numpy()

for _i in range(len(my_sentences)):
    for _j in range(_i + 1, len(my_sentences)):
        print(f"'{my_sentences[_i]}' ↔ '{my_sentences[_j]}'")
        print(f"  Similarity: {my_sims[_i][_j]:.3f}")
        print()
```

<pre class="marimo-book-output-text marimo-stream-stdout">&#x27;I love programming in Python.&#x27; ↔ &#x27;Python is my favorite language for coding.&#x27;
  Similarity: 0.866

&#x27;I love programming in Python.&#x27; ↔ &#x27;The python snake is quite large.&#x27;
  Similarity: 0.379

&#x27;Python is my favorite language for coding.&#x27; ↔ &#x27;The python snake is quite large.&#x27;
  Similarity: 0.312

</pre>

### 💡 Discussion

- Which sentence pairs are most similar? Does this match your intuition?
- The "Python" example shows the same word in programming vs animal contexts. How well does the model separate them?
- Try sentences that are semantically similar but use completely different words (e.g., "The movie was terrible" vs "I hated that film").

## Summary

| Part | What we explored | Key insight |
|------|-----------------|-------------|
| Fill-in-the-blank | BERT predicts masked words | BERT learned grammar, facts, AND biases |
| Attention | How BERT reads sentences | Different heads specialize in different linguistic relations |
| Layer embeddings | How representations change | Lower layers = surface, upper = semantics |
| Sentence similarity | Meaning comparison | Semantically similar sentences cluster together |

## Further exploration

1. **Multilingual BERT**: Try `fill_mask` with `bert-base-multilingual-cased` — does it work in other languages?
2. **Attention archaeology**: Find an attention head that consistently links verbs to their subjects across different sentences.
3. **Layer depth**: Compare BERT-base (12 layers) vs BERT-large (24 layers) — does the word sense divergence happen at the same relative depth?
4. **Similarity limits**: Try sentence similarity with very long paragraphs — does it still capture meaning well?
