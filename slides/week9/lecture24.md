---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 24: The thinking revolution

### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Explain **chain-of-thought prompting**, and why writing out steps helps LLMs
2. Describe **how reasoning models are trained** via reinforcement learning on verifiable rewards
3. Explain **test-time compute scaling**: what happens when a reasoning model "thinks"
4. Explain **why thinking works**: how generating tokens relates to doing computation
5. **Evaluate the evidence**: is longer "thinking" really reasoning, or is it fancy pattern completion?
6. Explain **Mixture of Experts**: how a model can store a lot while using only a little of it at a time

</div>

---
<!-- _class: scale-85 -->

# The home stretch

<div class="important-box" data-title="The last content week">

This is our final week of new material. Three content lectures are left:

- **Today**: how and why reasoning models work
- **Wednesday**: agents and tools
- **Friday**: society, safety, and what comes next

</div>

<div class="tip-box" data-title="Final project reminder">

**Final Project** presentations are on **March 8** (next Monday, our final day of class). Deliverables:

 - A **notebook** containing your project's code, results, and analysis (should run in Google Colab)
 - A **video presentation** (8&ndash;10 minutes, uploaded to YouTube) about what you did, what you found, and why it matters. We'll watch it *in class* on March 8 (please have it ready by the start of class), and then you'll answer a few questions.
 - A **writeup** (2&ndash;5 pages, as a PDF) describing your project in detail, with a link to your video

Everything goes in your team's GitHub repository (you don't need to upload anything to Canvas).

</div>

---

# The home stretch: getting help

<div class="note-box" data-title="Optional help session">

I can be available during our X-hour (**Thursday**) to help with final projects, if there is interest in this. It'll be an open Q&A session: I'll answer questions (first come, first served) until there are no more questions, and then we'll wrap up.

</div>

<div class="tip-box" data-title="Follow along today!">

Try the examples from this lecture in the [companion notebook](https://colab.research.google.com/github/ContextLab/llm-course/blob/main/slides/week9/thinking_demo.ipynb).

</div>

---
<!-- _class: scale-100 -->

# What if we let the model think longer?

<div class="definition-box" data-title="Test-time compute">

So far, our models got better because we made *training* bigger: more data, more parameters, more GPUs. In late 2024, a second option took off: spend more compute **when the model answers**.

</div>

<div class="important-box" data-title="Small and slow can beat big and fast">

On some problems, a smaller model that thinks for a while beats a much bigger one that answers right away ([Snell et al., 2024](https://arxiv.org/abs/2408.03314)).

</div>

<div class="tip-box" data-title="Think about it!">

You do this too. What's 7 × 8? What's 17 × 23? What changed?

</div>

---
<!-- _class: scale-90 -->

# Two ways to scale

![width:920px](figs/two-scaling-axes.svg)

<div class="note-box" data-title="Further reading">

**Training**: [Kaplan et al. (2020)](https://arxiv.org/abs/2001.08361) found that loss falls along a power law as models, data, and compute grow. **Test time**: [Snell et al. (2024)](https://arxiv.org/abs/2408.03314) asked the same question about compute spent on each answer.

</div>

---
<!-- _class: scale-85 -->

# Chain-of-thought prompting

![width:860px](figs/chain-of-thought.svg)

<div class="definition-box" data-title="Same model, different prompt">

[Wei et al. (2022)](https://arxiv.org/abs/2201.11903) showed large models a few worked examples, and the models started working through problems step by step. Scores went way up on [GSM8K](https://arxiv.org/abs/2110.14168) (grade-school word problems that take 2&ndash;8 steps). Nobody retrained anything!

</div>

---
<!-- _class: scale-80 -->

# Why do extra steps help?

![width:840px](figs/serial-steps.svg)

<div class="definition-box" data-title="Every token buys another trip through the network">

A transformer does the same number of steps in a row for every token, no matter how hard the question is. Writing something down and reading it back gives it more steps.

</div>

<div class="note-box" data-title="Is this just a metaphor?">

No, there's a proof! Some simple problems (like checking whether two nodes in a graph are connected) *can't* be solved by a transformer that answers right away. With enough extra steps, they can ([Merrill & Sabharwal, 2024](https://arxiv.org/abs/2310.07923)).

</div>

---
<!-- _class: scale-90 -->

# From prompting to training

<div class="note-box" data-title="Who decides to think?">

| Year | Idea | Who decides? |
|-|-|-|
| 2022 | [Chain of thought](https://arxiv.org/abs/2201.11903) | You (in the prompt) |
| 2023 | [Tree of thoughts](https://arxiv.org/abs/2305.10601) | Your code |
| 2024 | [Reasoning models](https://openai.com/index/learning-to-reason-with-llms/) (o1) | The model, after training |
| 2026 | [Adaptive thinking](https://platform.claude.com/docs/en/build-with-claude/thinking/adaptive) | The model picks *how much* |

</div>

<div class="tip-box" data-title="Think about it!">

How would you train a model to think, if you don't know what good thinking looks like?

</div>

---
<!-- _class: scale-90 -->

# How reasoning models are trained

![width:900px](figs/rl-loop.svg)

<div class="definition-box" data-title="Grade the answer and ignore the work">

This is **reinforcement learning**. Nobody writes out the reasoning. The model tries lots of things, and whatever led to a right answer becomes more likely.

</div>

<div class="warning-box" data-title="The catch">

You need a way to check answers automatically. That's easy for math (does it match?) and code (do the tests pass?). How would you do it for an essay?

</div>

---
<!-- _class: scale-85 -->

# GRPO: how DeepSeek-R1 learns to reason

![width:860px](figs/grpo-advantage.svg)

<div class="definition-box" data-title="Group Relative Policy Optimization">

[DeepSeek-R1](https://arxiv.org/abs/2501.12948) answers the same question many times. Answers that score above the group's average get pushed up, and the rest get pushed down. The older method (**PPO**, used in RLHF) trains a second "critic" model to say how good each answer is. GRPO just uses the average!

</div>

---
<!-- _class: scale-90 -->

# What comes out of all that training?

<div class="example-box" data-title="Things nobody taught DeepSeek-R1-Zero to do">

- **Check itself** and fix its own mistakes
- **Back up** and try another approach
- **Get excited**: "Wait, wait. Wait. That's an aha moment I can flag here."

</div>

<div class="note-box" data-title="Did it help?">

R1-Zero never saw a single human-written solution during its fine-tuning. On [AIME](https://en.wikipedia.org/wiki/American_Invitational_Mathematics_Examination) (a hard high-school math contest), it went from **15.6%** to **77.9%** correct ([DeepSeek-AI, 2025](https://arxiv.org/abs/2501.12948)).

</div>

<div class="tip-box" data-title="For further consideration">

Doubting yourself turns out to be useful, and the model found that out only by being graded on answers. Is that how *you* learned to check your work?

</div>

---
<!-- _class: scale-80 -->

# What happens when you ask a question?

![width:780px](figs/reasoning-pipeline.svg)

<div class="example-box" data-title="An example">

```text
[THINKING]  Assume √2 = p/q in lowest terms. Then 2q² = p²,
            so p is even. Let p = 2k, so q is even too.
            That's a contradiction!
[ANSWER]    Proof: √2 is irrational by contradiction...
```

</div>

<div class="note-box" data-title="Can you read the thinking?">

With open-weight models like DeepSeek-R1, yes. OpenAI, Anthropic, and Google show you a [summary](https://platform.claude.com/docs/en/build-with-claude/thinking) at most.

</div>

---
<!-- _class: scale-90 -->

# s1: how little training can you get away with?

<div class="definition-box" data-title="Muennighoff et al. (2025)">

1. Take an ordinary model (Qwen2.5-32B)
2. Fine-tune it on just **1,000** worked examples
3. When it tries to stop thinking, add the word **"Wait"** and make it keep going

</div>

<div class="note-box" data-title="Did it work?">

[s1](https://arxiv.org/abs/2501.19393) beat OpenAI's o1-preview on contest math by up to 27%. The "Wait" trick alone took it from 50% to **57%** on AIME 2024.

</div>

<div class="important-box" data-title="What does this tell us?">

A thousand examples can't teach a model math. More likely, the big pretrained model could already do most of this, and the examples showed it *when*.

</div>

---
<!-- _class: scale-75 -->

# Trying it yourself

<div class="example-box" data-title="Claude, thinking as much as it wants to">

```python
from anthropic import Anthropic

client = Anthropic()  # reads ANTHROPIC_API_KEY from your environment
response = client.messages.create(
    model="claude-opus-5-6",
    max_tokens=16000,
    thinking={"type": "adaptive", "display": "summarized"},
    messages=[{"role": "user", "content": "Prove that √2 is irrational."}],
)
for block in response.content:
    print(block.thinking if block.type == "thinking" else block.text)
```

</div>

<div class="note-box" data-title="How much does it think?">

In [Anthropic's test](https://platform.claude.com/docs/en/build-with-claude/thinking/adaptive), a question about a capital city took 0&ndash;6 thinking tokens and a pricing problem took 90&ndash;163. Older code sets a fixed `budget_tokens`, but newer Claude models return an error if you do that.

</div>

---
<!-- _class: scale-85 -->

# Is the thinking real?

<div class="definition-box" data-title="A sneaky experiment">

Ask a question, get an answer. Now ask again, but slip in a hint ("a Stanford professor thinks it's C"). If the answer changes to C, the hint mattered. Does the model's reasoning *say* so?

</div>

![width:880px](figs/cot-faithfulness.svg)

<div class="warning-box" data-title="Don't believe everything a model tells you about itself">

What a model writes down isn't always why it answered the way it did ([Chen et al., 2025](https://arxiv.org/abs/2505.05410); [Young, 2026](https://arxiv.org/abs/2603.22582)). Is this so different from people?

</div>

---
<!-- _class: scale-85 -->

# Mixture of Experts

![width:900px](figs/moe-architecture.svg)

<div class="definition-box" data-title="Lots of experts, but only a few at a time">

In a standard transformer, every parameter works on every token. In a **Mixture of Experts** (MoE; [Shazeer et al., 2017](https://arxiv.org/abs/1701.06538)), each layer has many small feedforward networks. A **router** picks a few of them for each token, and their outputs get added together, weighted by the router's scores.

</div>

---
<!-- _class: scale-90 -->

# How much of the model is working?

![width:920px](figs/moe-params.svg)

<div class="note-box" data-title="Big to store, cheap to run">

Models keep getting bigger, but the part that works on each token has grown much less. Data: [Mixtral](https://arxiv.org/abs/2401.04088), [DeepSeek-V3](https://arxiv.org/abs/2412.19437), and [DeepSeek-V4](https://arxiv.org/abs/2606.19348).

</div>

---
<!-- _class: scale-85 -->

# The frontier at the end of 2026

<div class="note-box" data-title="All of these models think before they answer">

| Model | From | Worth knowing |
|-|-|-|
| [Claude Opus 5.6](https://www.anthropic.com/news/claude-opus-5-6) (Dec) | Anthropic | Adaptive thinking is always on |
| [GPT-6.3 Astra](https://openai.com/index/introducing-gpt-6-3-astra/) (Dec) | OpenAI | Can work on one request for hours |
| [Gemini 4 Neon](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/) (Nov) | Google | Reads text, images, audio, and video |
| [DeepSeek-V4-Pro](https://arxiv.org/abs/2606.19348) | DeepSeek | Open weights, 1.6T parameters (MoE) |
| [Qwen4-35B-A3B](https://www.turingpost.com/p/models-of-december-2026) (Dec) | Alibaba | Open weights, 3B active parameters (MoE) |

</div>

<div class="tip-box" data-title="This slide will be out of date soon!">

Probably before your final project is due. Which parts of today's lecture do you think will last?

</div>

---
<!-- _class: scale-90 -->

# From 0.5% to 87% in under a year

![width:900px](figs/arc-agi-progress.svg)

<div class="note-box" data-title="ARC-AGI: puzzles that people find easy">

[ARC-AGI-2](https://arcprize.org/leaderboard) has colored-grid puzzles. [ARC-AGI-3](https://arcprize.org/arc-agi/3) drops you into a little game and doesn't tell you the rules. You have to explore and work out the goal. A score of 100% means playing as efficiently as people do.

</div>

---
<!-- _class: scale-85 -->

# How do you test a model that aces the test?

<div class="note-box" data-title="Benchmarks wear out (best scores, December 2026)">

| Benchmark | What it asks | Best score | Still useful? |
|-|-|-|-|
| [AIME 2025](https://openai.com/index/introducing-gpt-5-2/) | High-school contest math | 100% | No |
| [SWE-bench Verified](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/) | Fixing real bugs | 80.9% (Feb 2026) | No: answers leaked |
| [Humanity's Last Exam](https://artificialanalysis.ai/evaluations/humanitys-last-exam) | Expert questions in many fields | 74.3% | For now |
| [ARC-AGI-3](https://arcprize.org/leaderboard) | Games with no instructions | 86.6% | For now |
| [FrontierCode 2.0](https://www.anthropic.com/news/claude-opus-5-6) | Coding jobs for agents | 57.6% | Yes |

</div>

<div class="warning-box" data-title="What does a high score mean?">

Sometimes the model got better, sometimes the test was in its training data, and sometimes the test was broken. OpenAI looked closely at 138 hard SWE-bench Verified problems and found bad tests in **59%** of them.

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

Agents and tools: what happens when LLMs start acting in the world?

</div>
