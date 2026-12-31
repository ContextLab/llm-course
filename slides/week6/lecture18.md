---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 18: BERT deep dive
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Explain the one change that makes BERT bidirectional
2. Analyze concrete examples where unidirectional models fail
3. Describe what different BERT layers and attention heads learn
4. Run BERT code to explore masked predictions and attention patterns
5. Connect BERT's design to cognitive and linguistic insights

</div>

---

# Announcements

<div class="important-box" data-title="Assignment 4 due today!">

**Assignment 4** (Customer Service Chatbot) is due **today at 11:59 PM EST**.

</div>

<div class="note-box" data-title="Also coming up">

- **Assignment 5** (Build GPT) is due **Monday, February 22, 11:59 PM EST**
- **Final Project** has been released! Due **Monday, March 8, 11:59 PM EST**

</div>

---
<!-- _class: scale-80 -->

# Final project

<div class="important-box" data-title="Your LLM Research Capstone">

Work in **teams of 2-3(ish)** to build an ambitious, open-ended project over **Weeks 7-10**. Explore novel applications, replicate and extend published research, build innovative systems, or evaluate LLM capabilities.

</div>

<div class="note-box" data-title="Timeline">

- **Week 7**: Form teams and brainstorm ideas
- **Week 8**: Core development and experiments
- **Week 9**: Finish your project, and record your video
- **Week 10**: We'll watch your videos in class on **Monday, March 8**. Final versions of everything are due that night (**11:59 PM EST**)

</div>

<div class="tip-box" data-title="Get started">

- Full instructions: [Final Project](https://contextlab.github.io/llm-course/assignments/final-project/)
- Send me your team members' names and GitHub usernames, so that I can make your team's repository
- 20+ project ideas on the assignment page to inspire you!

</div>

---

# Stuff you already know...

<div class="note-box" data-title="Recall from lecture 12">

In lecture 12, we introduced BERT basics: Masked Language Modeling (MLM) with the 80/10/10 strategy, Next Sentence Prediction (NSP), and the input representation (token + segment + position embeddings).

</div>

<div class="note-box" data-title="Recall from lecture 15">

In lecture 15, we built the full transformer architecture, including Q/K/V attention and causal masking.

</div>

<div class="tip-box" data-title="Today's focus">

Why do these choices matter? And what does BERT actually learn?

</div>

---

# How GPT pays attention

<div class="definition-box" data-title="Recall from lecture 15: scaled dot-product attention">

Each token produces a **query** $q$, **key** $k$, and **value** $v$. Attention scores tell each token how much to "listen to" every other token:

$$A = \text{softmax}\left(\frac{QK^T}{\sqrt{H}}\right)V$$

</div>

<div class="warning-box" data-title="The causal mask">

GPT adds a **causal mask** $M$ before the softmax: $M_{ij} = -\infty$ when $j > i$ (future positions). After softmax, $e^{-\infty} = 0$, so future tokens are invisible:

$$A_{\text{GPT}} = \text{softmax}\left(\frac{QK^T}{\sqrt{H}} + M_{\text{causal}}\right)V$$

This forces GPT to predict the next word using only the words that came before it, like reading left to right.

</div>

---

# Encoders vs decoders

<div class="definition-box" data-title="Two ways to use a transformer">

- A **decoder** generates text one token at a time, left to right. It uses the causal mask so each token can only attend to previous tokens. GPT is a decoder.
- An **encoder** processes the entire input at once. Every token can attend to every other token, so there's no mask. BERT is an encoder.

</div>

<div class="tip-box" data-title="Why chatbots use decoders">

In a conversation, the rest of the text **doesn't exist yet**. Decoders are built for this: they write one token at a time, using only the past. Encoders like BERT need the *entire* input up front. That's great for understanding a finished document, but not for writing a new one.

</div>

---

# Breaking the causal mask

<div class="definition-box" data-title="Take out one term">

BERT removes the causal mask, so every position attends to every other position:

$$A_{\text{BERT}} = \text{softmax}\left(\frac{QK^T}{\sqrt{H}}\right)V$$

That's it! Every token sees the full sentence, left and right, at every layer.

</div>

<div class="example-box" data-title="What does each side add?">

What goes in the blank? "She opened the ___ and began to read." Our [BERT demo](https://contextlab.github.io/llm-course/demos/bert-mlm/#sides) fills it in using only the words before the blank, only the words after it, and then both.

</div>

<div class="warning-box" data-title="Trade-off">

Without the mask, BERT **can't generate text** one word at a time, because it's trained to see the future! It's best at *understanding* tasks, where the full input is available.

</div>

---
<!-- _class: scale-85 -->

# Why bidirectionality matters

<div class="example-box" data-title="Contextual ambiguity">

Consider these [Winograd](https://en.wikipedia.org/wiki/Terry_Winograd)-style examples where left-context alone is insufficient:
- "The trophy didn't fit in the suitcase because **it** was too [big/small]." Does "it" mean the trophy or the suitcase? That depends on the last word.
- "The animal didn't cross the street because **it** was too [wide/tired]." Same problem!

</div>

<div class="tip-box" data-title="The BERT advantage">

A left-to-right model processes "it" before seeing the last word, so it has to guess. BERT reads both directions, so the last word can change its answer. Ask it to fill in "The [MASK] was too wide" or "...too tired," and it says "street" for *wide* and "animal" for *tired*.

But seeing both sides isn't the same as understanding! For the trophy sentence, BERT says "trophy" for both *big* and *small*. Try the pairs in our [BERT demo](https://contextlab.github.io/llm-course/demos/bert-mlm/#swap).

</div>

---

# The Winograd schema challenge

<div class="definition-box" data-title="Winograd schemas">

Pronoun resolution challenges that test real-world understanding. Originally proposed by [Winograd (1972)](https://doi.org/10.1016/0010-0285(72)90002-3), formalized as a benchmark by [Levesque et al. (2012)](https://cdn.aaai.org/ocs/4492/4492-21843-1-PB.pdf).

**Ambiguous pronouns**:
- "The delivery workers couldn't fit the packages into the lockers because **they** were too [large/small]." (they = packages or lockers)
- "The teachers gave the students extra time because **they** were [struggling/generous]." (they = students or teachers)

</div>

<div class="note-box" data-title="Performance">

BERT-large, after extra training on similar puzzles, reached 74.7% on one [Winograd benchmark](https://arxiv.org/abs/1905.06290) (WNLI). People get 95.9%.

</div>

---

# What fill-in-the-blank teaches

<div class="definition-box" data-title="Intuition for MLM">

Filling in blanks forces BERT to learn grammar ("The [MASK] barked" → dog), semantics ("She [MASK] the exam" → finished/took/passed/failed), and world knowledge ("The capital of France is [MASK]" → Paris).

</div>

<div class="tip-box" data-title="Self-supervised curriculum">

MLM is like a quiz that writes itself: every masked word is a question, and the text around it is the study material.

</div>

---

# Try it! what does BERT predict?

<div class="example-box" data-title="Run this in Google Colaboratory">

```python
from transformers import pipeline
fill_mask = pipeline("fill-mask", model="bert-base-uncased")
fill_mask("The [MASK] barked at the mailman.")

fill_mask("The capital of Japan is [MASK].")
```

</div>

---

# BERT reveals its biases

<div class="example-box" data-title="Exposing training data biases">

```python
fill_mask("The nurse said [MASK] would be right back.")
# highest probability word: "she"

fill_mask("The doctor said [MASK] would be right back.")
# highest probability word: "he"
```

</div>

<div class="warning-box" data-title="A feature and a bug">

BERT learned gender stereotypes from its training data. This is useful for studying bias, but dangerous if deployed uncritically.

</div>

<div class="note-box" data-title="Think about it...">

On one hand, biases can perpetuate harmful stereotypes. On the other hand, ignoring real-world distributions can lead to absurd outputs. How should we handle this trade-off? Compare BERT's pronouns with real workforce data in our [BERT demo](https://contextlab.github.io/llm-course/demos/bert-mlm/#jobs): where is it more extreme than reality?

</div>

---

# What attention heads specialize in

<div class="definition-box" data-title="Linguistic specialization">

[Clark et al. (2019)](https://aclanthology.org/W19-4828/) discovered that specific BERT attention heads specialize in linguistic relations:
- **Head 8-10**: Direct objects (object → its verb)
- **Head 7-6**: Possessive pronouns (its/his/her → noun)
- **Head 5-4**: Coreference (pronoun → antecedent)

</div>

<div class="note-box" data-title="Where did these come from?">

Nobody programmed these in. They came from filling in blanks!

</div>

<div class="example-box" data-title="Check it yourself">

In [Heads with jobs](https://contextlab.github.io/llm-course/demos/attention/#jobs), choose BERT and "Object to its verb." Is head 8-10 (layer 8, head 10) on top? Now judge by one sentence at a time. Does the winner stay the same?

</div>

---

# BERT learns a linguistic pipeline

<div class="definition-box" data-title="Layer-wise processing">

[Tenney et al. (2019)](https://aclanthology.org/P19-1452/) showed BERT's layers form a processing pipeline:
1. **Lower layers (1–4)**: Surface features (parts of speech, word boundaries)
2. **Middle layers (5–8)**: Syntax (parse trees, dependency relations)
3. **Upper layers (9–12)**: Semantics (word senses, coreference)

</div>

<div class="note-box" data-title="Classical NLP">

This is the order of the old NLP pipeline, which needed a separate hand-built system for each step. BERT learns all of the steps in one model!

</div>

---
<!-- _class: scale-90 -->

# Embeddings change across layers

<div class="example-box" data-title="Word sense transformation">

Consider the word "cells" in: "The cells in the prison were cold." vs "The cells in the body divide."
- **Layer 0 (embedding)**: Identical vectors: same word, same position, and no context yet (cosine similarity = 1.00).
- **Layer 1**: Already diverging (cosine similarity ≈ 0.82).
- **Layer 6**: Syntactic context continues differentiating them (cosine similarity ≈ 0.68).
- **Layer 12**: Much further apart: prison vs biology (cosine similarity ≈ 0.50).

Watch it happen, layer by layer, in our [embeddings demo](https://contextlab.github.io/llm-course/demos/embeddings-comparison/#word) (choose "cells").

</div>

<div class="note-box" data-title="Further reading">

[**Ethayarajh (2019, *EMNLP*)**](https://aclanthology.org/D19-1006/) "How Contextual are Contextualized Word Representations?" shows that a word's vectors become more context-specific in higher layers, and that this is driven by the variety of contexts a word appears in, rather than by how many meanings it has.

</div>

---

# The pre-training data question

<div class="definition-box" data-title="What's in the data?">

BERT was trained on 3.3B words of BooksCorpus + Wikipedia:
- Primarily English, formal writing.
- Over-represents certain demographics and viewpoints.
- No social media, no conversations, no code.
- Cutoff: 2018 (no knowledge of recent events).

</div>

<div class="tip-box" data-title="Data shapes the model">

BERT "knows" what its training data contained. Its biases, its gaps, and much of what it can do come from these 3.3 billion words.

</div>

---

# BERT's lasting impact

<div class="note-box" data-title="Historical timeline">

- **2013**: Word2Vec (static word embeddings)
- **2018 Feb**: ELMo (contextual, but RNN-based)
- **2018 Oct**: BERT (bidirectional transformers)
- **2019+**: RoBERTa, ALBERT, DistilBERT, ELECTRA, DeBERTa

</div>

<div class="important-box" data-title="Pre-train, then fine-tune">

BERT made "pre-train, then fine-tune" the usual way to build language models. ChatGPT and Claude do this too, with different architectures and much more data.

</div>

---
<!-- _class: scale-85 -->

# BERT and the brain

![width:860px](figs/layers-and-brain.svg)

<div class="definition-box" data-title="Deeper layers match later brain activity">

People listened to a 30-minute story while researchers recorded from electrodes on their brains. Deeper model layers lined up with *later* brain responses, especially in language areas ([Goldstein et al., 2025](https://doi.org/10.1038/s41467-025-65518-0)).

</div>

<div class="tip-box" data-title="Think about it!">

Does BERT "understand" language like we do? Probably not. But why might two very different systems process language in a similar order?

</div>

---
<!-- _class: scale-85 -->

# How well do models predict brain activity?

<div class="note-box" data-title="Further reading">

| Study | What they found |
|-|-|
| [Schrimpf et al. (2021, *PNAS*)](https://doi.org/10.1073/pnas.2105646118) | Models that are better at guessing the next word are also better at predicting brain activity |
| [Goldstein et al. (2022, *Nature Neuroscience*)](https://doi.org/10.1038/s41593-022-01026-4) | Brains guess the next word before hearing it, and respond when the guess is wrong |
| [Michaelov et al. (2023, *IEEE TCDS*)](https://doi.org/10.1109/TCDS.2022.3176783) | Models' predictions track the N400 better than people's own guesses do |

</div>

<div class="definition-box" data-title="What's an N400?">

A dip in brain voltage about 400 ms after an unexpected word. "I take my coffee with cream and *dog*" gives you a big one!

</div>

<div class="warning-box" data-title="Not just BERT">

Some of the best matches in these studies were GPT-style models.

</div>

---

# Demo time!

<div class="example-box" data-title="Exploring BERT interactively">

Check out this lecture's [companion notebook](https://colab.research.google.com/github/ContextLab/llm-course/blob/main/slides/week6/bert_demo.ipynb):
1. **Fill-in-the-blank predictions**: probe BERT's world knowledge and uncover gender biases
2. **Attention visualization**: see which tokens attend to which across layers and heads
3. **Layer-by-layer embeddings**: watch word senses diverge from surface form to semantics
4. **Sentence similarity**: compute and visualize a similarity matrix with sentence-transformers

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

BERT variants: how RoBERTa, ALBERT, DistilBERT, and ELECTRA improved on the original.

</div>
