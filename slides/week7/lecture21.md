---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 21: Diffusion models for text
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Explain how **diffusion models** generate content by turning noise into signal, one step at a time
2. Describe the **forward** and **reverse** processes in continuous diffusion (foundation for Lectures 22–23)
3. Explain how **discrete diffusion** adapts the framework for text by replacing Gaussian noise with **masking**
4. Compare **autoregressive** and **diffusion-based** text generation, and explain their trade-offs
5. Explain why fixing something a little at a time is a good way to generate language

</div>

---

# Announcements

<div class="important-box" data-title="Assignment 5 due today!">

**Assignment 5** (Build GPT) is due **today at 11:59 PM EST**.

</div>

<div class="note-box" data-title="Also coming up">

- **Final Project** is due **Monday, March 8, 11:59 PM EST**

</div>

---

# Why diffusion models?

<div class="definition-box" data-title="A different approach to generation">

GPT writes text **one token at a time**, left to right. Diffusion models do something different: they start with **pure noise** and clean it up a little at a time, working on **every position at once**.

</div>

<div class="tip-box" data-title="The core analogy">

Imagine writing an essay by filling the page with random letters, and then editing it over and over until it makes sense. That's diffusion! It sounds absurd, but it works, and for some jobs it's **better** than going left to right.

</div>

---

# Two ways to generate text

<div class="note-box" data-title="Autoregressive vs diffusion">

| | Autoregressive (GPT) | Diffusion |
|---|---|---|
| **Generation order** | Left to right, one token at a time | All positions at once, refined iteratively |
| **Analogy** | Speaking a sentence word by word | Editing a rough draft into a polished one |
| **Key strength** | Simple, proven at scale | Bidirectional context, flexible editing |
| **Key weakness** | Can't "go back," so early mistakes stick around | Requires many refinement steps |

</div>

<div class="important-box" data-title="Why this matters for language">

When you write, you draft, revise, and move things around. Diffusion models work a bit like that, and they can keep up with autoregressive models that have billions of parameters ([LLaDA; Nie et al., 2025](https://arxiv.org/abs/2502.09992)).

</div>

---

# The diffusion framework: big picture

<div class="definition-box" data-title="Two processes, one framework">

Every diffusion model has two processes:

1. **Forward process** (corruption): Gradually destroy information in the data until nothing remains but noise
2. **Reverse process** (generation): Learn to undo the corruption, step by step, recovering the original data from noise

The big idea from [Sohl-Dickstein et al. (2015)](https://arxiv.org/abs/1503.03585): if each corruption step is **small enough**, then each reversal step can be learned by a neural network.

</div>

```flow
[Clean data:green] --> [Slightly noisy] --> [Noisier] --> [...] --> [Pure noise:red]
```

```flow
[Pure noise:red] --> [Slightly cleaner] --> [Cleaner] --> [...] --> [Generated output:green]
```

---
<!-- _class: scale-90 -->

# Diffusion was born in image space

<div class="note-box" data-title="The visual origin">

Diffusion models were originally developed for **image generation** ([Sohl-Dickstein et al., 2015](https://arxiv.org/abs/1503.03585); [Ho et al., 2020](https://arxiv.org/abs/2006.11239)). Start with a clean picture and add random noise until you can't recognize it. Then train a neural network to undo it.

</div>

![Forward diffusion process on a simple image](figs/forward-diffusion.svg)

<div class="tip-box" data-title="From images to text">

This is how image generators like DALL-E, Stable Diffusion, and Midjourney work (Lectures 22–23). But what would it mean to add "a little noise" to a **word**? We'll get there after a bit of math.

</div>

---

# Continuous diffusion: the foundation

<div class="definition-box" data-title="Adding Gaussian noise (Ho et al., 2020)">

For continuous data (images, audio, embeddings), the forward process adds Gaussian noise at each timestep $t = 1, \ldots, T$:

$$\mathbf{x}_t \sim \mathcal{N}\!\left(\sqrt{1 - \beta_t}\;\mathbf{x}_{t-1},\;\; \beta_t\,\mathbf{I}\right)$$

where $\beta_t$ is a small noise amount at step $t$. After $T \approx 1000$ steps, the original signal is gone: $\mathbf{x}_T$ looks just like pure Gaussian noise.

</div>

<div class="note-box" data-title="Closed-form shortcut">

We can jump directly to any timestep. Define $\bar\alpha_t = \prod_{s=1}^{t}(1 - \beta_s)$:

$$\mathbf{x}_t = \sqrt{\bar\alpha_t}\;\mathbf{x}_0 + \sqrt{1 - \bar\alpha_t}\;\boldsymbol{\epsilon}, \quad \boldsymbol{\epsilon} \sim \mathcal{N}(\mathbf{0}, \mathbf{I})$$

This makes training much faster, because we never have to run through all $t$ steps.

</div>

---

# Continuous diffusion: learning to reverse

<div class="definition-box" data-title="The DDPM training objective">

A neural network $\boldsymbol{\epsilon}_\theta(\mathbf{x}_t, t)$ is trained to **predict the noise** that was added at each step. The loss is simply mean squared error ([Ho et al., 2020](https://arxiv.org/abs/2006.11239)):

$$\mathcal{L} = \mathbb{E}_{t,\,\mathbf{x}_0,\,\boldsymbol{\epsilon}}\!\left[\left\|\boldsymbol{\epsilon} - \boldsymbol{\epsilon}_\theta(\mathbf{x}_t, t)\right\|^2\right]$$

To generate, start from pure noise $\mathbf{x}_T \sim \mathcal{N}(\mathbf{0}, \mathbf{I})$ and iteratively subtract the predicted noise, step by step, until clean data $\mathbf{x}_0$ emerges.

</div>

<div class="tip-box" data-title="Why we're covering this...">

Lectures 22 and 23 build on this continuous framework (latent diffusion, classifier-free guidance, DiT, Stable Diffusion, Sora). But **text isn't continuous**. Tokens are discrete symbols. So how can we use diffusion for language?

</div>

---
<!-- _class: scale-95 -->

# The problem with text

<div class="warning-box" data-title="Tokens aren't pixels">

Adding Gaussian noise to a sentence doesn't work:

- Pixel values are numbers (0–255), so a small change means something
- Token IDs are just labels, so "add 0.1 to the token 'cat'" doesn't mean anything
- Token 5000 isn't "close" to token 5001

</div>

<div class="definition-box" data-title="Two solutions emerged">

1. **Continuous embedding approach** ([Diffusion-LM; Li et al., 2022](https://arxiv.org/abs/2205.14217)): Map tokens to continuous embeddings, run Gaussian diffusion there, then round back to tokens
2. **Discrete diffusion** ([D3PM; Austin et al., 2021](https://arxiv.org/abs/2107.03006)): Replace Gaussian noise with **discrete corruption**: randomly changing tokens to other tokens or to `[MASK]`

The second one is simpler, and you've already seen something a lot like it.

</div>

---
<!-- _class: scale-90 -->

# Discrete diffusion: replacing noise with masking

<div class="definition-box" data-title="The absorbing state forward process">

Instead of adding Gaussian noise, the forward process **randomly masks tokens**:

- At each step, each unmasked token has a small probability of being replaced with `[MASK]`
- As $t$ increases, more tokens become masked
- At $t = T$: **every token is masked** (this is our "pure noise")
- At $t = 0$: the original clean text

</div>

```flow
[The cat sat on the mat:green] --> [The _ sat on _ mat] --> [_ _ sat _ _ mat] --> [_ _ _ _ _ _:red]
```

<div class="tip-box" data-title="Why 'absorbing state'?">

Once a token becomes `[MASK]`, it stays masked. The `[MASK]` state **absorbs** tokens, and they can't escape. There's only one kind of noise, and...you've seen it before!

</div>

---

# Does this remind you of anything?

<div class="note-box" data-title="BERT is (almost) a diffusion model!">

Recall from Lecture 18: BERT trains by masking 15% of tokens and predicting the originals. Discrete diffusion does almost the **same thing**:

| | BERT (Lecture 18) | Discrete diffusion |
|---|---|---|
| Mask rate | Select 15%, then 80/10/10 | Varies from 0% to 100% over a schedule |
| Prediction | One-shot: predict all masks at once | Iterative: unmask a few tokens at a time |
| Training | Single forward pass per example | Sample random mask rate $t$, predict masked tokens |
| Generation | Not designed for generation | Built for generation: start at 100% masked, iteratively unmask |

</div>

<div class="tip-box" data-title="BERT is a special case">

BERT is like a diffusion model that takes a single step, at one fixed noise level.

</div>

---
<!-- _class: scale-85 -->

# MDLM: masked diffusion language models

![width:860px](figs/mask-rates.svg)

<div class="definition-box" data-title="BERT, but at every mask rate">

[MDLM](https://arxiv.org/abs/2406.07524) (Sahoo et al., 2024, *NeurIPS*) picks a random time $t$ between 0 and 1, hides a fraction $\gamma(t)$ of the tokens, and trains a transformer to guess what's missing.

</div>

---
<!-- _class: scale-100 -->

# Why does MDLM work so well?

<div class="definition-box" data-title="Don't estimate what you can calculate">

If you can work out part of an answer *exactly*, don't guess it from random samples. This is called [Rao-Blackwellization](https://en.wikipedia.org/wiki/Rao%E2%80%93Blackwell_theorem). MDLM uses this trick, so its training signal is less noisy.

</div>

<div class="note-box" data-title="Did it work?">

MDLM beat earlier text diffusion models, and it came close to autoregressive models. The loss is simple, too: it's a weighted mix of BERT-style losses at different mask rates.

</div>

---
<!-- _class: scale-90 -->

# How text diffusion generates

<div class="definition-box" data-title="The reverse process: iterative unmasking">

To generate text with MDLM, we reverse the masking:

1. Start with a sequence of all `[MASK]` tokens (length $N$)
2. At each step, the model predicts a probability distribution over the vocabulary for each masked position
3. **Unmask** a subset of positions by sampling from these distributions
4. Repeat until all positions are unmasked

</div>

```flow
[_ _ _ _ _ _:red] --> [_ cat _ _ _ _] --> [_ cat _ on _ mat] --> [The cat sat on the mat:green]
```

<div class="important-box" data-title="Bidirectional context at every step">

Unlike GPT, which can only see tokens to the **left**, the diffusion model sees **all unmasked tokens** on *both* sides. It can use "mat" to help predict "cat," or the other way around. It can also fill in the words in any order.

</div>


---

# Try it! Can BERT generate text?

<div class="example-box" data-title="From all blanks to a sentence">

BERT was never trained to generate text. Hide 100% of the words in our [BERT demo](https://contextlab.github.io/llm-course/demos/bert-mlm/#steps), then fill in the blanks all at once vs one at a time. Which one reads better? In what order do the blanks get filled in?

</div>

---
<!-- _class: scale-90 -->

# What does the model learn to do first?

<div class="note-box" data-title="Which blanks get filled in first?">

The model can fill in the blanks in any order. If it goes with whatever it's most sure of, you might expect something like this:

- **Early**: function words ("the," "is," "of") and other easy guesses
- **Later**: nouns, verbs, and other words that are harder to guess
- **Last**: words that depend on what the rest of the sentence turned out to say

</div>

<div class="tip-box" data-title="Think about it!">

When *you* start a sentence, do you know how it will end? GPT has to go left to right. Do you?

</div>

---
<!-- _class: scale-85 -->

# D3PM: three kinds of noise for text

![width:820px](figs/noise-types.svg)

<div class="definition-box" data-title="Austin et al. (2021, NeurIPS)">

[D3PM](https://arxiv.org/abs/2107.03006) covers all of these with one equation. A **transition matrix** $\mathbf{Q}_t$ says how likely each token is to turn into each other token at step $t$:

$$q(\mathbf{x}_t \mid \mathbf{x}_{t-1}) = \text{Cat}(\mathbf{x}_t;\; \mathbf{x}_{t-1} \mathbf{Q}_t)$$

($\text{Cat}$ is the categorical distribution.) MDLM uses **absorbing** noise, which is the simplest.

</div>

---
<!-- _class: scale-90 -->

# Scaling up: LLaDA

<div class="definition-box" data-title="Nie et al. (2025): Large Language Diffusion with Assistant">

[LLaDA](https://arxiv.org/abs/2502.09992) asks: can discrete diffusion compete with autoregressive models **at scale**? They trained an 8 billion parameter masked diffusion model on 2.3 trillion tokens and found:

- On [**MMLU**](https://arxiv.org/abs/2009.03300), LLaDA-8B (65.9) matches LLaMA 3-8B (65.4)
- On [**GSM8K**](https://arxiv.org/abs/2110.14168) (math reasoning), LLaDA-8B (70.3) beats LLaMA 3-8B (48.7)
- LLaDA handles instruction following, reasoning, and long-form generation
- It mostly avoids the **reversal curse** ([Berglund et al., 2023](https://arxiv.org/abs/2309.12288)): models trained on "A is B" often can't tell you "B is A." Asked for the *previous* line of a poem, LLaDA beat GPT-4o (45.6 vs 34.3)

</div>

<div class="important-box" data-title="Why this matters">

Going left to right isn't the only way to build a good language model. That said, these scores are for the base models. After fine-tuning, LLaMA 3 was ahead on GSM8K (78.3 vs 69.4).

</div>

---
<!-- _class: scale-90 -->

# Diffusion-LM: add noise to the embeddings

![width:880px](figs/rounding-embeddings.svg)

<div class="definition-box" data-title="Li et al. (2022, NeurIPS)">

[Diffusion-LM](https://arxiv.org/abs/2205.14217) gets around the problem with text by turning each token into a vector. Vectors *can* be a little noisy! At the end, each one gets rounded to the closest word.

</div>

---
<!-- _class: scale-95 -->

# Vectors or masks?

<div class="note-box" data-title="Trade-offs">

| | Diffusion-LM (vectors) | MDLM and D3PM (tokens) |
|-|-|-|
| Noise | Gaussian, added to embeddings | Masks or swapped tokens |
| Rounding | Needed, and it adds mistakes | Not needed |
| Steering the output | Very good (uses gradients) | Good (choose what to mask) |
| Size so far | Small models | 8 billion parameters and up |

</div>

<div class="tip-box" data-title="Which one won?">

Masking, for most text. Vectors are still handy when you want tight control, like asking for a certain sentence structure.

</div>

---
<!-- _class: scale-90 -->

# Why does fixing it a little at a time work?

![width:860px](figs/easier-and-easier.svg)

<div class="definition-box" data-title="One hard problem becomes several easier ones">

It's like a jigsaw puzzle: every piece you place tells you something about the pieces that are left. Each step is a fill-in-the-blank question, and neural networks are very good at those. (The bars are a cartoon, not real data.)

</div>

---
<!-- _class: scale-90 -->

# What is text diffusion good for?

<div class="note-box" data-title="Things that are awkward if you can only go left to right">

| Job | Autoregressive | Text diffusion |
|-|-|-|
| Fill a gap mid-sentence | Needs special training | Mask the gap |
| Fix one part | Redo everything after it | Mask it and try again |
| Write exactly $N$ tokens | Hard to control | Start with $N$ masks |
| Make the ending fit the beginning | Can't look ahead | Sees both |

</div>

<div class="important-box" data-title="Is it faster?">

It depends on the number of steps. GPT needs one step per token. Diffusion fills in many tokens per step, but each step runs the model on the *whole* text.

</div>

---
<!-- _class: scale-90 -->

# What's still hard?

<div class="warning-box" data-title="Where text diffusion falls short">

| Problem | Why |
|-|-|
| Long documents | It's harder to keep everything consistent |
| Speed | KV-caching makes GPT-style models cheap to run. Diffusion has to work to keep up (some [newer models](https://arxiv.org/abs/2506.17298) are very fast) |
| Fewer tools | Autoregressive models have a head start of several years |
| Fair comparisons | The usual score (perplexity) can't be computed exactly |

</div>

---
<!-- _class: scale-100 -->

# Some terms you'll run into

<div class="definition-box" data-title="Tools built for autoregressive models">

| Term | What it means |
|-|-|
| **RLHF** (Lecture 16) | People rank the model's answers, and training rewards the kinds that they like |
| **DPO** (Direct Preference Optimization) | The same goal, but it skips the separate reward model |
| **KV-caching** | Save the keys and values from earlier tokens, so that each new token is cheap |

</div>

---
<!-- _class: scale-85 -->

# Take-home messages

<div class="note-box" data-title="Think about it...">

- Filling in blanks (how BERT was trained in Lecture 18) turns out to be a way to **generate** text, too.
- Starting from noise and fixing it **a little at a time** also works for images, audio, and video.
- The same idea works for **continuous** data (images, audio, video) and **discrete** data (text). Next up: Lectures 22–23.

</div>

---
<!-- _class: scale-85 -->

# Further reading

<div class="note-box" data-title="Further reading">

[**Sohl-Dickstein et al. (2015, *ICML*)**](https://arxiv.org/abs/1503.03585) "Deep Unsupervised Learning using Nonequilibrium Thermodynamics": the original diffusion model paper, grounded in statistical physics.

[**Ho, Jain & Abbeel (2020, *NeurIPS*)**](https://arxiv.org/abs/2006.11239) "Denoising Diffusion Probabilistic Models": made diffusion practical with the simplified noise-prediction objective.

[**Austin et al. (2021, *NeurIPS*)**](https://arxiv.org/abs/2107.03006) "Structured Denoising Diffusion Models in Discrete State-Spaces": D3PM, a general recipe for discrete diffusion.

[**Li et al. (2022, *NeurIPS*)**](https://arxiv.org/abs/2205.14217) "Diffusion-LM Improves Controllable Text Generation": the continuous embedding approach to text diffusion with gradient-based control.

[**Lou et al. (2024, *ICML*)**](https://arxiv.org/abs/2310.16834) "Discrete Diffusion Modeling by Estimating the Ratios of the Data Distribution": SEDD, score matching for discrete spaces (Best Paper).

[**Sahoo et al. (2024, *NeurIPS*)**](https://arxiv.org/abs/2406.07524) "Simple and Effective Masked Diffusion Language Models": MDLM, connecting BERT-style masking to diffusion.

[**Nie et al. (2025, *arXiv*)**](https://arxiv.org/abs/2502.09992) "Large Language Diffusion Models": LLaDA, an 8B-parameter diffusion LLM that's competitive with LLaMA 3.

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

Image diffusion and multimodal generation: latent diffusion, CLIP, and the path from DDPM to Stable Diffusion 3

</div>
