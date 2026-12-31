---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 19: BERT variants
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Identify key limitations of the original BERT training procedure
2. Explain how RoBERTa, ALBERT, DistilBERT, ELECTRA, and ModernBERT each address different limitations
3. Compare parameter efficiency, training efficiency, and inference speed across variants
4. Select the appropriate variant for a given task and resource constraint
5. Argue whether encoder models remain relevant in the era of GPT-style decoders

</div>

<div class="tip-box" data-title="Try it out!">

Play around with different BERT variants in our [companion notebook](https://colab.research.google.com/github/ContextLab/llm-course/blob/main/slides/week6/bert_variants_demo.ipynb)! There's also a [second notebook](https://colab.research.google.com/github/ContextLab/llm-course/blob/main/slides/week6/encoder_applications_demo.ipynb), where you can use encoder models to classify text, find names, and answer questions.

</div>

---

# What could be improved?

<div class="warning-box" data-title="BERT's key limitations (from Lecture 18)">

**Training:** NSP may hurt performance. The same few masks get reused. The model only learns from 15% of the tokens (remember the 80/10/10 rule?).

**Scale:** BERT saw only 3.3B words. Modern datasets are more than 100× larger.

**Efficiency:** All 110M parameters are used for every input, which takes a lot of memory.

</div>

---

# RoBERTa: robustly optimized BERT

<div class="definition-box" data-title="Key idea: better training = better performance">

[RoBERTa](https://arxiv.org/abs/1907.11692) (Liu et al., 2019) keeps BERT's architecture but fixes the training recipe:

1. **Remove NSP**: next sentence prediction hurt performance, so only use MLM.
2. **Dynamic masking**: make new masks every time, instead of reusing the same few.
3. **Larger batches, more data**: 500K steps with 8K sequences each (vs BERT's 1M steps with 256 each), 160GB text (vs 16GB).
4. **Longer sequences**: train on longer stretches of text.

</div>

<div class="tip-box" data-title="Takeaway">

How you train a model can matter as much as how you build it. BERT was **undertrained**!

</div>

---

# Dynamic masking

<div class="note-box" data-title="New blanks every time">

BERT used **static masking**: each sequence got 10 fixed masks, and was seen about 4 times with each one. RoBERTa makes **new masks** as it trains:

- Epoch 1: "My [MASK] is cute"
- Epoch 2: "My dog [MASK] cute"
- Epoch 3: "My dog is [MASK]"

On its own, this only helps a little (SQuAD F1: 78.3 → 78.7). Most of RoBERTa's gains come from the full recipe: no NSP, bigger batches, more data, and longer training.

</div>

---
<!-- _class: scale-85 -->

# RoBERTa results

![width:860px](figs/roberta-gains.svg)

<div class="note-box" data-title="Same architecture, better training">

[RoBERTa](https://arxiv.org/abs/1907.11692) beat BERT-Large on all four tests. The biggest jump was on RACE, where you have to combine information from several sentences.

</div>

<div class="tip-box" data-title="What helped?">

Mostly more data and longer training. Dropping NSP and using dynamic masking helped a little.

</div>

---
<!-- _class: scale-90 -->

# What do these tests ask?

<div class="note-box" data-title="Four benchmarks">

| Test | The task | Scores to compare with |
|-|-|-|
| [RACE](https://www.cs.cmu.edu/~glai1/data/race/) | Reading questions from English exams | Guessing: 25%, best possible: [94.5%](https://arxiv.org/abs/1704.04683) |
| [SQuAD 2.0](https://rajpurkar.github.io/SQuAD-explorer/) | Find the answer in a passage (if it's there) | People: 89.5 (F1) |
| [MNLI](https://cims.nyu.edu/~sbowman/multinli/) | Does A imply B, contradict it, or neither? | Guessing: 33%, people: 92% |
| [SST-2](https://huggingface.co/datasets/stanfordnlp/sst2) | Is this movie review good or bad? | Guessing: 50%, people: 97.8% |

</div>

<div class="tip-box" data-title="Think about it!">

On SQuAD 2.0, RoBERTa (89.4) scores about as well as people do. Does that mean it reads as well as people do?

</div>

---
<!-- _class: scale-85 -->

# ALBERT: a lite BERT

![width:760px](figs/albert-size.svg)

<div class="definition-box" data-title="Three changes">

[ALBERT](https://arxiv.org/abs/1909.11942) (Lan et al., 2019) has about a tenth of BERT's parameters:

| Change | What it does | Savings |
|-|-|-|
| Factorized embeddings | Two small tables, not a big one | 83% of embeddings |
| Shared layers | The *same* layer, 12 times | 92% of transformer |
| Sentence order prediction | Replaces NSP: is A before B? | None (harder task) |

</div>

---

# Factorized embedding parameters

<div class="note-box" data-title="Decomposing a large matrix into two small ones">

BERT embeds each token directly into the hidden dimension $C = 768$. ALBERT adds a bottleneck $E = 128 \ll C$:

$$\underbrace{V \times C}_{\text{BERT: 30K} \times \text{768}} \quad\longrightarrow\quad \underbrace{V \times E}_{\text{30K} \times \text{128}} \;\times\; \underbrace{E \times C}_{\text{128} \times \text{768}}$$

This factorization applies to the **token embeddings**, which dominate the parameter count. Positional ($512 \times E$) and segment ($2 \times E$) embeddings also use $E$, but they're tiny. All three are summed in $E$-space, then projected to $C$ with a single linear layer.

</div>

<div class="tip-box" data-title="Why this works">

These embeddings only need to say **which token this is**, and you don't need 768 numbers for that. A second matrix then stretches them out to the size that the transformer wants. Result: **83% fewer embedding parameters** (23M → 3.9M).

</div>

---

# ALBERT parameter efficiency

<div class="note-box" data-title="Per-model parameter counts">

| Model | Layers | Hidden size | Parameters |
|-------|--------|-------------|------------|
| BERT-base | 12 | 768 | 110M |
| ALBERT-base | 12 | 768 | **12M** |
| ALBERT-large | 24 | 1024 | 18M |
| ALBERT-xlarge | 24 | 2048 | 60M |
| ALBERT-xxlarge | 12 | 4096 | 235M |

</div>

---

# Factorized embedding in Python

<div class="example-box" data-title="Try it yourself!">

```python
import torch.nn as nn

# BERT: direct embedding (30K vocab × 768 hidden = 23M params)
bert_embed = nn.Embedding(30000, 768)

# ALBERT: two-step embedding (30K × 128 + 128 × 768 = 3.9M params)
albert_embed = nn.Embedding(30000, 128)
albert_project = nn.Linear(128, 768)
# 83% fewer embedding parameters!
```

</div>

---
<!-- _class: scale-85 -->

# Cross-layer parameter sharing: BERT vs ALBERT

<div class="example-box" data-title="BERT layer structure">

```python
class BERT:
    def __init__(self):
        # Each layer has unique parameters
        self.layers = [TransformerLayer() for _ in range(12)]
        # 12 × 7M params = 85M params in transformer layers

    def forward(self, x):
        for layer in self.layers:
            x = layer(x)   # Different weights each time
        return x
```

</div>

---
<!-- _class: scale-85 -->

# Cross-layer parameter sharing: BERT vs ALBERT

<div class="example-box" data-title="ALBERT layer structure">

```python
class ALBERT:
    def __init__(self):
        # Single shared layer
        self.shared_layer = TransformerLayer()
        # 1 × 7M params = 7M params (92% reduction!)

    def forward(self, x):
        for _ in range(12):
            x = self.shared_layer(x)  # Same weights reused
        return x
```

</div>

<div class="note-box" data-title="Trade-off">

ALBERT has 89% fewer parameters overall, but the **same compute cost**: it still runs 12 layers. You save memory, but no time.

</div>

---
<!-- _class: scale-85 -->

# DistilBERT: knowledge distillation

![width:860px](figs/distillation.svg)

<div class="definition-box" data-title="Train a small model to copy a big one">

The student learns to match all of the teacher's probabilities, and not only its top answer ([Sanh et al., 2019](https://arxiv.org/abs/1910.01108)).

</div>

<div class="tip-box" data-title="Why does that help?">

The teacher's "wrong" answers are useful too! If "dog" is more likely than "car," the student learns that cats are more like dogs than like cars.

</div>

---
<!-- _class: scale-90 -->

# How good is the student?

<div class="note-box" data-title="Results">

| | BERT-base | DistilBERT | Change |
|-|-|-|-|
| Parameters | 110M | 66M | 40% smaller |
| Speed | 1× | 1.6× | 60% faster |
| [GLUE](https://gluebenchmark.com/) score | 79.6 | 77.0 | Keeps 97% |

</div>

<div class="definition-box" data-title="What is GLUE?">

[GLUE](https://gluebenchmark.com/) (General Language Understanding Evaluation) averages 9 tests of grammar, sentiment, similarity, and inference, including [MNLI](https://cims.nyu.edu/~sbowman/multinli/) and [SST-2](https://huggingface.co/datasets/stanfordnlp/sst2). People score about 87.

</div>

---
<!-- _class: scale-65 -->

# DistilBERT training in Python

<div class="example-box" data-title="Knowledge distillation training loop (simplified pseudocode)">

<!-- split: 25 -->
```python
teacher = BertModel.from_pretrained("bert-base")  # 12 layers, frozen
student = DistilBertModel(num_layers=6)            # 6 layers, trainable

for batch in training_data:
    # Teacher provides "soft targets" (probability distributions)
    with torch.no_grad():
        teacher_logits = teacher(batch)  # e.g., [0.7, 0.2, 0.1, ...]

    # Student tries to match teacher's distribution
    student_logits = student(batch)

    # Distillation loss: KL divergence between soft distributions
    # Temperature T=2 softens the distribution (more informative)
    loss_distill = KL_divergence(
        softmax(student_logits / T),
        softmax(teacher_logits / T)
    )
    loss_mlm = masked_lm_loss(student_logits, labels)

    loss = 0.5 * loss_distill + 0.5 * loss_mlm
```

</div>

---
<!-- _class: scale-95 -->

# ELECTRA: efficient learning from *all* tokens

<div class="definition-box" data-title="Key idea: learn from 100% of tokens, not just 15%">

[ELECTRA](https://arxiv.org/abs/2003.10555) (Clark et al., 2020) uses a **generator-discriminator** setup:

1. A small **generator** (like a mini-BERT) fills in masked tokens with plausible replacements
2. A **discriminator** classifies *every* token as original or replaced
3. The discriminator provides a training signal for **all tokens**, including the 85% that were never masked

</div>

<div class="tip-box" data-title="Why is this harder than MLM?">

`[MASK]` never appears in real text, so BERT always knows where to look. ELECTRA's fakes are *plausible* ("ate" for "cooked"), so the discriminator has to read the whole sentence closely to catch them. This is a bit more like what we do: real sentences don't come with blanks, but we notice when a word *doesn't quite fit*.

</div>

---
<!-- _class: scale-60 -->

# ELECTRA in Python

<div class="example-box" data-title="A complete example: paste it into Colab and run it!">

<!-- split: 20 -->
```python
import torch
from transformers import AutoTokenizer, AutoModelForMaskedLM, ElectraForPreTraining

tokenizer = AutoTokenizer.from_pretrained("google/electra-small-generator")
generator = AutoModelForMaskedLM.from_pretrained("google/electra-small-generator")
discriminator = ElectraForPreTraining.from_pretrained("google/electra-small-discriminator")

# Step 1: Mask a token and let the generator fill it in
original = "The chef cooked a delicious meal"
masked = "The chef [MASK] a delicious meal"
inputs = tokenizer(masked, return_tensors="pt")

with torch.no_grad():
    gen_logits = generator(**inputs).logits

mask_idx = (inputs.input_ids == tokenizer.mask_token_id).nonzero(as_tuple=True)[1]
predicted_id = gen_logits[0, mask_idx].argmax(dim=-1)
replacement = tokenizer.decode(predicted_id)
print(f"Generator filled [MASK] → '{replacement}'")  # e.g., "prepared"

# Step 2: Discriminator classifies EVERY token as original or replaced
fake_ids = inputs.input_ids.clone()
fake_ids[0, mask_idx] = predicted_id
with torch.no_grad():
    disc_logits = discriminator(fake_ids).logits

predictions = (disc_logits.squeeze() > 0).long()  # positive logit = "fake"
tokens = tokenizer.convert_ids_to_tokens(fake_ids[0])
for tok, pred in zip(tokens, predictions):
    print(f"  {tok:12s} → {'REPLACED' if pred else 'original'}")
```

</div>


---

# ELECTRA efficiency

<div class="note-box" data-title="Learning from every token">

ELECTRA learns from **100% of tokens** (every position gets a real/replaced label), compared to BERT's 15%. It does about as well as RoBERTa with **less than a quarter of the compute**.

</div>

<div class="tip-box" data-title="When to use ELECTRA">

ELECTRA is a good choice when you can't afford much compute:
- ELECTRA-Small outperforms BERT-Small
- ELECTRA-Base is competitive with BERT-Large
- With the same compute budget, ELECTRA consistently wins

</div>

---
<!-- _class: scale-70 -->

# ModernBERT: 6 years of decoder tricks, applied to encoders

<div class="definition-box" data-title="Rebuild BERT with what we learned from GPT">

[ModernBERT](https://arxiv.org/abs/2412.13663) (Warner et al., 2024) asks: what if we rebuilt BERT using what we've learned from training decoders?

| Component | BERT (2018) | ModernBERT (2024) |
|-----------|-------------|-------------------|
| Position encoding | Learned absolute (512 max) | **RoPE** (8,192 tokens) |
| Attention | Full quadratic | **Flash Attention** + alternating global/local |
| Padding | Processes pad tokens | **Unpadding** (only real tokens) |
| Training data | 3.3B words | **2 trillion tokens** (600×) |
| Code understanding | None | Trained on code corpora |

</div>

<div class="note-box" data-title="Results">

ModernBERT set new records on search ([retrieval](https://huggingface.co/spaces/mteb/leaderboard)) and code tasks. The large version came in second among large encoders on [GLUE](https://gluebenchmark.com/), just behind DeBERTa-v3. You can download `answerdotai/ModernBERT-base` or `answerdotai/ModernBERT-large`. Which one has heard of the pandemic? Compare BERT and ModernBERT on the same blanks in our [BERT demo](https://contextlab.github.io/llm-course/demos/bert-mlm/#models).

</div>

---
<!-- _class: scale-85 -->

# Three tricks inside ModernBERT

![width:940px](figs/modernbert-tricks.svg)

<div class="note-box" data-title="One more: Flash Attention">

[Flash Attention](https://arxiv.org/abs/2205.14135) computes the usual attention scores in small tiles, so the full $T \times T$ matrix is never stored. You get the same answer with much less memory.

</div>

---
<!-- _class: scale-100 -->

# What do these tricks buy you?

<div class="definition-box" data-title="Longer inputs and less wasted work">

| Trick | BERT | ModernBERT |
|-|-|-|
| **RoPE** | Learns a vector for each of 512 positions | Rotates queries and keys, for up to 8,192 tokens |
| **Local attention** | Every word looks at every word, in every layer | Two of every three layers use a 128-token window |
| **Unpadding** | Spends time on blank tokens | Removes the blanks first |

</div>

---

# Variant comparison summary

<div class="note-box" data-title="Which one should you use?">

| Model | Key innovation | Best for |
|-------|---------------|----------|
| **BERT** | MLM + NSP | Baseline, well-understood |
| **RoBERTa** | Better training recipe | Maximum quality (classic) |
| **ALBERT** | Parameter sharing | Memory-constrained deployment |
| **DistilBERT** | Knowledge distillation | Speed-critical production |
| **ELECTRA** | Replaced token detection | Limited training budget |
| **ModernBERT** | Modern training + RoPE + Flash Attention | Maximum quality (2024) |

</div>

<div class="tip-box" data-title="Not sure?">

Start with RoBERTa-Base or ModernBERT-Base.

</div>

---

# Other notable BERT variants

<div class="note-box" data-title="More relatives">

[**DeBERTa**](https://arxiv.org/abs/2006.03654) (Microsoft, 2020): Keeps track of *what* a word is separately from *where* it is. Set a record on SuperGLUE.

[**SpanBERT**](https://arxiv.org/abs/1907.10529) (Facebook, 2019): Masks *spans* of several words in a row. Better at finding answers in a passage, and at coreference.

[**ERNIE**](https://arxiv.org/abs/1904.09223) (Baidu, 2019): Masks whole names and phrases. Strong on Chinese tasks.

[**BART**](https://arxiv.org/abs/1910.13461) (Facebook, 2019): Has an encoder *and* a decoder. It learns by repairing damaged text, which makes it good at generating text.

</div>

---
<!-- _class: scale-90 -->

# The case against encoders

<div class="warning-box" data-title="Why did people start saying that the encoder is dead?">

| Year | Paper | What one decoder could do |
|-|-|-|
| 2020 | [GPT-3](https://arxiv.org/abs/2005.14165) (Brown et al.) | Classify, infer, and answer questions, with a few examples in the prompt |
| 2023 | [GPT-4](https://arxiv.org/abs/2303.08774) (OpenAI) | Beat most systems that had been trained for one specific benchmark |
| 2024 | [GritLM](https://arxiv.org/abs/2402.09906) (Muennighoff et al.) | Generate text *and* make top-scoring embeddings for search |

</div>

<div class="tip-box" data-title="The argument in one sentence">

Why fine-tune six BERTs for six tasks when you can ask one decoder to do them all?

</div>

---

# Gemma Encoder: encoders make a comeback

<div class="definition-box" data-title="What is Gemma?">

[Gemma](https://arxiv.org/abs/2403.08295) (Google, 2024) is a family of open-weight **decoder-only** models (2B and 7B parameters), based on the same research as [Gemini](https://arxiv.org/abs/2312.11805). When it came out, it beat open models of similar sizes on 11 of 18 text benchmarks.

</div>

<div class="note-box" data-title="Google bets on encoders again (2025)">

[Gemma Encoder](https://arxiv.org/abs/2503.02656) (2025) starts from Gemma's decoder weights and turns them into an encoder. It was tested on [GLUE](https://gluebenchmark.com/) and on ranking search results (MS MARCO).

</div>

<div class="tip-box" data-title="Why this matters">

Google's biggest models (Gemini) are decoders, and it's still working on encoders. For classifying, scoring, and ranking text, encoders are hard to beat.

</div>

---

# Questions?

<div class="emoji-figure">
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-navy">&#x1F4E7;</span>
    <span class="label"><a href="mailto:jeremy@dartmouth.edu">Email</a></span>
  </div>
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-purple">&#x1F4AC;</span>
    <span class="label"><a href="https://discord.gg/sftEk9Ygdw">Discord</a></span>
  </div>
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-green">&#x1F481;</span>
    <span class="label"><a href="https://context-lab.com/scheduler/">Office hours</a></span>
  </div>
</div>

<div class="tip-box" data-title="Up next...">

Language, thought, and other brains: what can these models tell us about ourselves?

</div>
