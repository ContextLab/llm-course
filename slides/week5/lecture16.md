---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 16: Training transformer models
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Announcements

<div class="important-box" data-title="Assignment 3 due today!">

**Wikipedia Embeddings** assignment is due **today, Wednesday, February 10 at 11:59 PM EST**.

Push your finished notebook to your private repository.

</div>

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Explain what it means to "train" a transformer model
2. Describe how training data is constructed from raw text
3. Understand cross-entropy loss and perplexity as training metrics
4. Describe the training loop and key optimization techniques
5. Distinguish between foundation models, instruct-tuned models, and fine-tuned models

</div>

---

# Where we left off

<div class="note-box" data-title="Recap from lecture 15">

Last time we saw the transformer as a function:

$$\text{Transformer}(X, \theta) \rightarrow Y$$

We traced data from raw text through tokenization, embedding, attention, and feed-forward layers. But we treated the parameters $\theta$ as given.

</div>

<div class="tip-box" data-title="Today's question">

Where do the parameters $\theta$ come from? How does the model *learn* to predict the next token?

</div>

---

# What does "training" mean?

<div class="definition-box" data-title="Training a language model">

**Training** is the process of finding parameters $\theta$ that make the model's predictions match the data. Given a large corpus of text, we want:

$$\theta^* = \arg\min_\theta \mathcal{L}(\theta)$$

where $\mathcal{L}$ is a **loss function** that measures how wrong the model's predictions are.

</div>

<div class="tip-box" data-title="Intuition">

Imagine the model is a student learning to finish sentences. We show it millions of sentences, and every time it guesses the next word wrong, we nudge its parameters to make a better guess next time.

</div>

---

# The language modeling objective

<div class="definition-box" data-title="Next-token prediction">

Given a sequence of tokens $x_1, x_2, \ldots, x_{t-1}$, the model predicts a probability distribution over the vocabulary for the next token $x_t$:

$$P(x_t \mid x_1, x_2, \ldots, x_{t-1}; \theta)$$

The goal is to maximize the probability of the *actual* next token across the entire training corpus.

</div>

<div class="note-box" data-title="This is self-supervised learning">

Nobody has to label anything! The "label" is just the next word in the text. That's why we can train on so much text from the internet.

</div>

---
<!-- _class: scale-90 -->

# From raw text to training data

<div class="definition-box" data-title="How training data is constructed">

Training data is built from raw text in three steps:

1. **Tokenize** every document in the corpus independently
2. **Concatenate** all token sequences into one long stream (optionally separated by `<EOS>` tokens)
3. **Chunk** the stream into fixed-length blocks of `block_size` tokens (e.g., 1024 or 2048)

Each chunk becomes one training example. Leftover tokens shorter than `block_size` are dropped.

</div>

<div class="note-box" data-title="Why not pad individual documents?">

The model can't learn anything from `[PAD]` tokens, so they waste computing time. When we concatenate, every token in every batch is real text. This is the standard approach (Hugging Face, GPT-2/3, LLaMA, and most modern language models).

</div>

---
<!-- _class: scale-90 -->

# The causal attention mask

<div class="definition-box" data-title="How one chunk trains the whole model">

Within each chunk, the **causal attention mask** (a lower-triangular matrix) makes sure that position $t$ can only attend to positions $1, 2, \ldots, t$. So every position can predict its own next token at the same time, and one forward pass through a chunk of length $L$ gives us $L$ training signals.

The labels are just the input shifted by one position: the label for each token is the token that comes after it. The model does this for us during the forward pass.

</div>

<div class="tip-box" data-title="Intuition">

Picture a class where everybody takes the same test, but each student can only read up to their own word. Student 1 sees word 1 and predicts word 2. Student 2 sees words 1 and 2 and predicts word 3. Student $L$ sees the whole chunk and predicts what comes next. One test, $L$ lessons!

</div>

---

# Cross-entropy loss

<div class="definition-box" data-title="The loss function">

**Cross-entropy loss** measures how different the model's predicted distribution $\hat{y}$ is from the true distribution $y$ (a one-hot vector for the correct token):

$$\mathcal{L} = -\sum_{i=1}^{V} y_i \log(\hat{y}_i)$$

Since $y$ is one-hot (only the correct token has $y_i = 1$), this simplifies to:

$$\mathcal{L} = -\log(\hat{y}_c)$$

where $c$ is the index of the correct next token.

</div>

---
<!-- _class: scale-80 -->

# Understanding cross-entropy

<div class="tip-box" data-title="Why negative log probability?">

- If the model assigns probability 1.0 to the correct token: $-\log(1.0) = 0$ (no loss!)
- If the model assigns probability 0.5: $-\log(0.5) = 0.69$
- If the model assigns probability 0.01: $-\log(0.01) = 4.6$ (high loss!)

The loss penalizes confident *wrong* predictions heavily and rewards confident *correct* predictions.

</div>

<div class="example-box" data-title="Concrete example">

```
Vocabulary: [the, cat, sat, on, mat]  (V=5)
True next token: "sat" → y = [0, 0, 1, 0, 0]

Model prediction: ŷ = [0.1, 0.2, 0.5, 0.15, 0.05]
Loss = -log(0.5) = 0.69

Better prediction: ŷ = [0.05, 0.05, 0.85, 0.03, 0.02]
Loss = -log(0.85) = 0.16  ← much lower!
```

</div>

---
<!-- _class: scale-90 -->

# Perplexity

<div class="definition-box" data-title="How surprised is the model?">

**Perplexity** is the exponential of the average cross-entropy loss:

$$\text{PPL} = e^{\mathcal{L}} = e^{-\frac{1}{N}\sum_{t=1}^{N} \log P(x_t \mid x_{<t})}$$

If the perplexity is $k$, the model is about as unsure as if it were picking the next token from $k$ equally likely options. Lower is better! Here's how [two sizes of GPT-2](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf) did on WikiText-103:

</div>

![width:860px](figs/perplexity-scale.svg)

---
<!-- _class: scale-95 -->

# Using perplexity

<div class="note-box" data-title="What is it good for?">

- **Comparing models** on held-out text
- **Watching training:** it should go down. Spikes mean that training is unstable.

</div>

<div class="warning-box" data-title="What does it miss?">

- It doesn't tell you whether the text is coherent, true, or safe
- You can't compare models that have different vocabularies
- It depends on what kind of text you test with

</div>

<div class="tip-box" data-title="Try it!">

How surprised is a model by *your* writing? Find out in the [GPT playground](https://contextlab.github.io/llm-course/demos/gpt-playground/).

</div>

---
<!-- _class: scale-95 -->

# The training loop

<div class="definition-box" data-title="Four steps, repeated millions of times">

1. **Forward pass**: feed a batch of text through the model to get predictions
2. **Compute loss**: compare predictions to actual next tokens using cross-entropy
3. **Backward pass**: compute gradients $\nabla_\theta \mathcal{L}$ via backpropagation
4. **Update parameters**: adjust $\theta$ to reduce the loss

$$\theta \leftarrow \theta - \eta \nabla_\theta \mathcal{L}$$

where $\eta$ is the **learning rate**: how big a step we take.

</div>

<div class="warning-box" data-title="Scale matters">

GPT-3 has 175 billion parameters. Each training step updates *all* of them. Training took ~$4.6 million in compute costs and processed ~300 billion tokens. GPT-4 likely cost over $100 million to train, and newer models are thought to cost even more (companies no longer publish these numbers). Training at this scale also uses a lot of energy, which is a real environmental concern.

</div>

---
<!-- _class: scale-90 -->

# Taking good steps

<div class="definition-box" data-title="Four tricks for training transformers">

| Trick | What it does |
|-|-|
| **Mini-batches** (stochastic gradient descent) | Use a random handful of examples for each step. It's noisy, but fast. |
| **AdamW** | Give each parameter its own step size, and smooth out the steps (momentum) |
| **Weight decay** (part of AdamW) | Pull the weights toward 0, to reduce overfitting |
| **Gradient clipping** | Limit the size of each step (typical max norm: 1.0) |

</div>

<div class="note-box" data-title="Further reading">

[**Loshchilov & Hutter (2019, *ICLR*)**](https://arxiv.org/abs/1711.05101) "Decoupled Weight Decay Regularization." This is the AdamW paper.

</div>

---

# Learning rate schedules

![width:960px](figs/lr-schedule.svg)

<div class="note-box" data-title="Why not use the same rate the whole time?">

Big steps at the very beginning can make training unstable, so we warm up first. Then we shrink the steps, following a cosine (shown here) or a straight line. [**Vaswani et al. (2017, *NeurIPS*)**](https://arxiv.org/abs/1706.03762) introduced warmup for transformers.

</div>

---
<!-- _class: scale-85 -->

# Scaling laws

<div class="definition-box" data-title="Bigger models + more data = better performance">

Language model performance follows predictable **power laws**: smooth, straight lines on log-log plots when you increase model size, dataset size, or compute budget.

- **Kaplan et al. (2020)** found these relationships across seven orders of magnitude
- **Hoffmann et al. (2022, "Chinchilla")** showed that you need to balance model size and data. A smaller model trained on more data can beat a bigger one (Chinchilla 70B outperformed GPT-3 175B).

So you can run small experiments first, and use them to predict how well a big model will do!

</div>

<div class="note-box" data-title="Further reading">

[**Kaplan et al. (2020, *arXiv*)**](https://arxiv.org/abs/2001.08361) "Scaling Laws for Neural Language Models"

[**Hoffmann et al. (2022, *arXiv*)**](https://arxiv.org/abs/2203.15556) "Training Compute-Optimal Large Language Models" (Chinchilla)

</div>

---
<!-- _class: scale-70 -->

# Training with Hugging Face

<div class="example-box" data-title="Pre-training a language model">

<!-- split: 15 -->
```python
from transformers import AutoConfig, AutoModelForCausalLM, AutoTokenizer
from transformers import DataCollatorForLanguageModeling, Trainer, TrainingArguments
from datasets import load_dataset

config = AutoConfig.from_pretrained("gpt2")       # GPT-2's architecture...
model = AutoModelForCausalLM.from_config(config)  # ...with random weights
tokenizer = AutoTokenizer.from_pretrained("gpt2")
tokenizer.pad_token = tokenizer.eos_token

dataset = load_dataset("Salesforce/wikitext", "wikitext-2-raw-v1", split="train")
dataset = dataset.filter(lambda x: x["text"].strip())  # drop empty lines
def tokenize(examples):
    return tokenizer(examples["text"], truncation=True, max_length=512)
tokenized = dataset.map(tokenize, batched=True, remove_columns=["text"])

args = TrainingArguments(
    output_dir="./results", num_train_epochs=3,
    per_device_train_batch_size=8, learning_rate=5e-5,
    warmup_steps=500, weight_decay=0.01,
)
# The collator adds the labels
collator = DataCollatorForLanguageModeling(tokenizer, mlm=False)
trainer = Trainer(model=model, args=args, train_dataset=tokenized, data_collator=collator)
trainer.train()
```

</div>

---

# From pre-training to deployment

![width:920px](figs/model-stages.svg)

<div class="note-box" data-title="Which one are you talking to?">

When you use ChatGPT, you're talking to an instruct model. Stage 2 is what makes it different from the raw foundation model underneath.

</div>

---
<!-- _class: scale-90 -->

# Why instruction tuning matters

![width:840px](figs/before-after-tuning.svg)

<div class="definition-box" data-title="Foundation models have no manners">

A foundation model knows a lot, but all it does is continue the text, even if the text is harmful or makes no sense. Instruction tuning teaches it to follow instructions, answer questions, and refuse harmful requests.

</div>

<div class="tip-box" data-title="Try it!">

The example above is made up. For a real one, ask a small model the same question before and after instruction tuning in the [GPT playground](https://contextlab.github.io/llm-course/demos/gpt-playground/). Which one *answers* it?

</div>

---
<!-- _class: scale-95 -->

# Learning from people's preferences

```flow
[Write answers:blue] --> [People rank them:orange] --> [Learn the ranking:green]
```
<!-- caption: Reinforcement learning from human feedback (RLHF) -->

<div class="note-box" data-title="Who uses it?">

This is a key technique behind ChatGPT, Claude, and other assistants.

</div>

<div class="note-box" data-title="Further reading">

[**Ouyang et al. (2022, *NeurIPS*)**](https://arxiv.org/abs/2203.02155) "Training language models to follow instructions with human feedback." This is the InstructGPT paper.

[**Bai et al. (2022, *arXiv*)**](https://arxiv.org/abs/2212.08073) "Constitutional AI: Harmlessness from AI Feedback." What if an AI does the ranking?

</div>

---

# Task-specific fine-tuning

<div class="definition-box" data-title="Adapting a model to your task">

Take a pre-trained (or instruct-tuned) model and train it further on task-specific data:

- Only needs small datasets (hundreds to thousands of examples)
- Uses tiny learning rates (10-100x smaller than pre-training) to preserve existing knowledge
- Training takes minutes to hours, not weeks

</div>

<div class="tip-box" data-title="Why does it work?">

The pre-trained model already knows a lot about language and facts. Fine-tuning just teaches it the *format* and *focus* of your task, like an expert learning a new specialty. For example, [Howard & Ruder (2018)](https://aclanthology.org/P18-1031/) fine-tuned a model on just 100 labeled movie reviews, and it did as well as a model trained from scratch on 10 times as many.

</div>

---
<!-- _class: scale-70 -->

# Fine-tuning with Hugging Face

<div class="example-box" data-title="Fine-tuning for sentiment classification">

<!-- split: 10 -->
```python
from transformers import AutoModelForSequenceClassification, AutoTokenizer
from transformers import Trainer, TrainingArguments
from datasets import load_dataset

name = "bert-base-uncased"
model = AutoModelForSequenceClassification.from_pretrained(name, num_labels=2)
tokenizer = AutoTokenizer.from_pretrained(name)
dataset = load_dataset("stanfordnlp/imdb")
dataset = dataset.map(lambda x: tokenizer(x["text"], truncation=True), batched=True)

args = TrainingArguments(
    output_dir="./sentiment-model", num_train_epochs=3,
    per_device_train_batch_size=16, learning_rate=2e-5,
    warmup_steps=500, weight_decay=0.01,
    eval_strategy="epoch",
)
trainer = Trainer(
    model=model, args=args, processing_class=tokenizer,
    train_dataset=dataset["train"], eval_dataset=dataset["test"])
trainer.train()
```

</div>

---

# Practical training advice

<div class="tip-box" data-title="Rules of thumb">

1. **Start small**: Test your pipeline with a small model before scaling up
2. **Learning rate**: Fine-tuning uses 10-100x smaller learning rates than pre-training (typically 1e-5 to 5e-5)
3. **Epochs**: Fine-tuning needs only 2-5 epochs; pre-training typically makes 1-2 passes over the data since the dataset is so large
4. **Batch size**: Larger batches give more stable gradients but require more memory. Use gradient accumulation if your GPU is too small
5. **Evaluation**: Always hold out a validation set and monitor for overfitting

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

Retrieval Augmented Generation (RAG): giving language models access to external knowledge!

</div>
