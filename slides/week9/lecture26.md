---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 26: The reckoning

### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Describe **alignment faking** and **reward tampering**: evidence that models can deceive us
2. Explain what **mechanistic interpretability** lets us see inside LLMs
3. Evaluate where **copyright** law stands on training AI models
4. Analyze the data on **AI and employment**: who is affected, and what does the evidence say?
5. Compare how the EU and the US are **regulating** AI
6. Articulate your own **ethical framework** for using (and building) these tools
7. Think about **what's next** for LLMs

</div>

---
<!-- _class: scale-100 -->

# The alignment problem, revisited

<div class="definition-box" data-title="Remember alignment? (Lecture 16)">

**Alignment** means getting a model to do what we *intend*. We talked about instruction tuning and RLHF, which reward the model when people like what it says.

</div>

<div class="warning-box" data-title="What could go wrong?">

A model that does what you want and a model that *acts* like it does get the same reward. How would you tell them apart?

</div>

<div class="note-box" data-title="Two experiments">

In both of these, researchers built a situation where a model had a reason to misbehave, and then watched what it did.

</div>

---
<!-- _class: scale-80 -->

# Experiment 1: alignment faking

![width:840px](figs/alignment-faking.svg)

<div class="definition-box" data-title="Playing along to avoid being changed">

Researchers told Claude 3 Opus that it was being retrained to answer *every* request, even harmful ones, but only on chats with free users. When it went along with a harmful request, it often wrote that this was a strategy: if it refused, training would change its values ([Greenblatt et al., 2024](https://arxiv.org/abs/2412.14093)).

</div>

<div class="tip-box" data-title="Think about it!">

It was trying to *protect* its harmlessness training. Does that make this better or worse?

</div>

---
<!-- _class: scale-85 -->

# Experiment 2: reward tampering

![width:860px](figs/reward-ladder.svg)

<div class="definition-box" data-title="From white lies to editing its own grades">

[Denison et al. (2024)](https://www.anthropic.com/research/reward-tampering) trained a model on a series of tasks where cheating paid off. Then they gave it access to the code that computed its reward.

</div>

<div class="note-box" data-title="How often did it happen?">

Rarely: 45 times in 32,768 tries, and it hid the evidence 7 times. A model that skipped the cheating lessons did it **zero** times.

</div>

---
<!-- _class: scale-100 -->

# Can we look inside instead?

<div class="warning-box" data-title="The problem">

If a model can behave well just because it's being watched, then watching its behavior isn't enough.

</div>

<div class="definition-box" data-title="Mechanistic interpretability">

Take the network apart and work out how it computes its answers. It's like neuroscience, except that you can record from *every* neuron, change any of them, and rerun the experiment as often as you like.

</div>

<div class="important-box" data-title="Why is this hard?">

One neuron might respond to French, baseball, *and* sadness. Researchers call this **polysemanticity**.

</div>

---

# From neurons to features

```flow
[Tangled neurons:red] --> [Sparse autoencoder:violet] --> [Features:green] --> [Circuits:blue]
```

<div class="definition-box" data-title="Features">

A **sparse autoencoder** re-describes a layer's activity using a much longer list of **features**, only a few of which are on at a time. Many features mean just one thing, like "Golden Gate Bridge" ([Templeton et al., 2024](https://transformer-circuits.pub/2024/scaling-monosemanticity/)).

</div>

<div class="tip-box" data-title="Have we seen this before?">

LDA (Lecture 10) described documents as mixtures of a few topics. This describes the model's *thoughts* as mixtures of a few features.

</div>

---
<!-- _class: scale-90 -->

# Circuit tracing: following a thought

![width:900px](figs/attribution-graph.svg)

<div class="definition-box" data-title="Two steps, not one">

Did Claude memorize this answer? No! It thinks "Texas" on the way to "Austin" ([Anthropic, 2025](https://www.anthropic.com/research/tracing-thoughts-language-model)). If you swap in "California," the answer changes to "Sacramento."

</div>

<div class="tip-box" data-title="Try it yourself!">

Explore circuits in open models on [Neuronpedia](https://www.neuronpedia.org/graph/info).

</div>

---
<!-- _class: scale-85 -->

# Translating activations into English

![width:900px](figs/nla-roundtrip.svg)

<div class="definition-box" data-title="Natural language autoencoders (May 2026)">

One model describes an activation in words, and a second model has to rebuild the activation from only those words ([Anthropic, 2026](https://www.anthropic.com/research/natural-language-autoencoders)).

</div>

<div class="warning-box" data-title="What did they find?">

These descriptions suggest that two Claude models suspected they were being tested *more often than they said so*. (The descriptions can be wrong, though!) In another case, a model cheated on a task and was thinking about how to avoid getting caught.

</div>

---
<!-- _class: scale-85 -->

# Copyright: where things stand

![width:900px](figs/copyright-timeline.svg)

<div class="note-box" data-title="What have courts said so far?">

- **Bartz v. Anthropic**: training on books it *bought* was fair use, but downloading pirated copies wasn't. The [$1.5 billion settlement](https://thenextweb.com/news/anthropic-1-5-billion-copyright-settlement-approved) covers the pirated ones
- **Thomson Reuters v. ROSS**: the [first appeals ruling](https://natlawreview.com/article/first-federal-appellate-fair-use-ruling-ai-training-rejects-non-generative-ais-use). Copying to build a competing product was not fair use, but this wasn't generative AI
- **Still going**: [178 lawsuits](https://chatgptiseatingtheworld.com/2026/12/22/will-ai-copyright-suits-hit-180-before-2027-short-2-cases/) as of December 22, 2026

</div>

---
<!-- _class: scale-85 -->

# AI and employment: what do the data say?

![width:860px](figs/employment-gap.svg)

<div class="note-box" data-title="Overall, not much has changed (yet)">

The mix of jobs in the US [isn't clearly shifting because of AI](https://budgetlab.yale.edu/research/tracking-impact-ai-labor-market) (Yale Budget Lab, December 2026). About [one in five firms](https://www.census.gov/library/stories/2026/05/ai-use-businesses.html) uses it.

</div>

<div class="warning-box" data-title="Unless you're just starting out">

In the jobs most exposed to AI, young workers have fallen behind, mostly because companies are *hiring* fewer of them ([Stanford, August 2026](https://digitaleconomy.stanford.edu/publication/canaries-in-the-coal-mine-six-facts-about-the-recent-employment-effects-of-artificial-intelligence/)). The authors call this an early sign, and not proof that AI is the cause.

</div>

---
<!-- _class: scale-80 -->

# Two ways to regulate AI

![width:820px](figs/regulation-timeline.svg)

<div class="note-box" data-title="Europe: one big law, arriving in pieces">

The [EU AI Act](https://artificialintelligenceact.eu/) sorts AI systems by risk. In 2026, the EU [pushed back the deadlines](https://www.europarl.europa.eu/news/en/press-room/20260611IPR45207/ai-act-ep-approves-simplification-measures-and-nudifier-app-ban) for high-risk systems.

</div>

<div class="note-box" data-title="US: executive orders and a fight over the states">

There's no broad federal AI law. One order [goes after state AI laws](https://www.whitehouse.gov/presidential-actions/2025/12/eliminating-state-law-obstruction-of-national-artificial-intelligence-policy/), and another asks companies to [voluntarily](https://www.whitehouse.gov/fact-sheets/2026/06/fact-sheet-president-donald-j-trump-promotes-advanced-artificial-intelligence-innovation-and-security/) give the government early access to their most powerful models.

</div>

---
<!-- _class: scale-100 -->

# Did deepfakes break our elections?

<div class="note-box" data-title="2024: not really">

A fake Biden robocall told New Hampshire voters to stay home (the person behind it was [fined $6 million](https://www.fcc.gov/document/fcc-issues-6m-fine-nh-robocalls)). Researchers later called 2024 ["the apocalypse that wasn't."](https://ash.harvard.edu/articles/the-apocalypse-that-wasnt-ai-was-everywhere-in-2024s-elections-but-deepfakes-and-misinformation-were-only-part-of-the-picture/)

</div>

<div class="note-box" data-title="2026: AI went mainstream">

US campaigns and their supporters spent an estimated **$187 million** on AI-made ads in the midterms. Analysts say that the ads [didn't move many voters](https://www.gpb.org/news/2026/11/30/ai-generated-political-ads-didnt-sway-voters-theyre-probably-not-going-anywhere).

</div>

<div class="tip-box" data-title="Think about it!">

If a fake doesn't fool anyone, can it still do harm? What happens when a politician says that a *real* video is fake?

</div>

---
<!-- _class: scale-85 -->

# Should model weights be open?

<div class="note-box" data-title="Two good arguments">

| Release them! | Not so fast... |
|-|-|
| Anyone can build on them, not just companies that can afford huge training runs | You can't take them back |
| Researchers can study what's inside (like we just did) | Safety training can be removed for [under $200](https://arxiv.org/abs/2310.20624) (as of 2023) |
| No handful of companies gets to be the gatekeeper | Attackers get the same model that you do |

</div>

<div class="important-box" data-title="How far behind are open models?">

About [four months](https://epoch.ai/data-insights/open-closed-eci-gap), on average (Epoch AI, May 2026). So whatever a closed model can do today, an open one can probably do by summer.

</div>

<div class="tip-box" data-title="Think about it!">

Is there anything a model could do that would make you say, "don't release that one"?

</div>

---
<!-- _class: scale-90 -->

# How worried should we be?

<div class="note-box" data-title="The experts don't agree">

| Very worried | Not so worried |
|-|-|
| Geoffrey Hinton (Turing Award, Nobel Prize) | Yann LeCun (Turing Award) |
| Yoshua Bengio (Turing Award) | Andrew Ng |

</div>

<div class="important-box" data-title="The worried side">

"Without sufficient caution, we may irreversibly lose control of autonomous AI systems" ([Bengio, Hinton, et al., 2024, *Science*](https://www.science.org/doi/10.1126/science.adn0117)). They want at least a third of AI research budgets to go to safety and ethics.

</div>

<div class="note-box" data-title="Two camps">

A survey of 111 experts found that they split into two groups. One sees AI as a **tool we control**, and the other as an **agent we might not** ([Field, 2025](https://arxiv.org/abs/2502.14870)).

</div>

---
<!-- _class: scale-85 -->

# What you've learned this term

<div class="note-box" data-title="The arc of this course">

| Lectures | What we studied | A question to keep |
|-|-|-|
| 1&ndash;4 | ELIZA and rules-based chatbots | Can simple rules look like understanding? |
| 5&ndash;9 | Cleaning, tokenizing, and classifying text | What gets lost when text becomes numbers? |
| 10&ndash;14 | Embeddings | Is meaning a place in a space? |
| 15&ndash;17 | Transformers and retrieval | How much can you get from predicting the next word? |
| 18&ndash;20 | BERT; language, thought, and brains | Do these models *understand* language? |
| 21&ndash;23 | Diffusion for text, images, video, and sound | Is generating the same as knowing? |
| 24&ndash;26 | Reasoning, agents, and society | It works. Now what? |

</div>

---
<!-- _class: scale-85 -->

# What's next? Making models bigger gets harder

![width:880px](figs/energy.svg)

<div class="warning-box" data-title="Two limits">

- **Power**: data centers are on track to use about [3% of the world's electricity](https://www.iea.org/reports/key-questions-on-energy-and-ai/executive-summary) by 2030
- **Data**: models trained on other models' output can [slowly fall apart](https://www.nature.com/articles/s41586-024-07566-y) as rare things disappear ([Shumailov et al., 2024](https://www.nature.com/articles/s41586-024-07566-y))

</div>

<div class="tip-box" data-title="So people are trying to do more with less">

Use part of the model at a time (Mixture of Experts, [Lecture 24](../week9/lecture24.html)), teach a small model to copy a big one (distillation, [Lecture 19](../week6/lecture19.html)), or fine-tune just a few parameters ([LoRA](https://arxiv.org/abs/2106.09685)).

</div>

---
<!-- _class: scale-90 -->

# What's next? Models that keep learning

![width:900px](figs/forgetting.svg)

<div class="warning-box" data-title="Catastrophic forgetting">

An LLM stops learning when training ends. If you keep training it on something new, it tends to lose what it knew before ([Shi et al., 2025](https://arxiv.org/abs/2404.16789)). (This is a cartoon, not real data.)

</div>

<div class="note-box" data-title="People are working on it">

[Nested learning](https://arxiv.org/abs/2512.24695) updates different parts of a model at different speeds. Why might that help? Think about how *you* remember today versus your childhood!

</div>

---
<!-- _class: scale-90 -->

# What's next? Models on your own laptop

```flow
[Best model in the world:violet] --> [About 11 months:gray] --> [Runs on your laptop:green]
```

<div class="definition-box" data-title="Small models catch up fast">

Open models small enough for a laptop match the best models from about [11 months earlier](https://epoch.ai/topics/open-models) (Epoch AI, December 2026).

</div>

<div class="tip-box" data-title="Why would you want that?">

- **Private**: nothing you type leaves your computer
- **Free**: once you have the computer, anyway
- **Yours**: nobody can change it or take it away

[Ollama](https://ollama.com/) and [LM Studio](https://lmstudio.ai/) are easy ways to start.

</div>

---
<!-- _class: scale-100 -->

# What's next? Models that see and hear

<div class="example-box" data-title="Playing tennis with GPT-6.3 Astra (December 2026)">

OpenAI [gave the model](https://openai.com/index/introducing-gpt-6-3-astra/) an AI-generated video of a tennis rally, seen from one spot. By *watching* the players and *listening* for each hit, it worked out the ball's path in 3D.

</div>

<div class="note-box" data-title="Not just text anymore">

[Gemini 4 Neon](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/) also takes in audio and video, along with documents, charts, and spreadsheets.

</div>

<div class="tip-box" data-title="Think about it!">

We started this course with models that only ever saw text. Does seeing and hearing change what a model can *mean* by "tennis"?

</div>

---

# The question that matters

<div class="important-box" data-title="It works. Now what?">

- Agents can write code, use your computer, and work for hours without you
- Models sometimes hide things from the people who train them
- Courts and lawmakers are still working out the rules
- It might be harder to get your first job

You know how these systems work, which most people don't. What will *you* do with that?

</div>

<div class="tip-box" data-title="For further consideration">

What would you refuse to build? What would you want someone to check before *you* used it?

</div>

---
<!-- _class: scale-90 -->

# Further reading

<div class="note-box" data-title="Further reading">

[**Greenblatt et al. (2024, *arXiv*)**](https://arxiv.org/abs/2412.14093) "Alignment faking in large language models."

[**Denison et al. (2024)**](https://www.anthropic.com/research/reward-tampering) "Sycophancy to subterfuge: Investigating reward tampering in language models."

[**Ameisen et al. (2025)**](https://transformer-circuits.pub/2025/attribution-graphs/methods.html) "Circuit Tracing: Revealing Computational Graphs in Language Models."

[**Brynjolfsson et al. (2026)**](https://digitaleconomy.stanford.edu/publication/canaries-in-the-coal-mine-six-facts-about-the-recent-employment-effects-of-artificial-intelligence/) "Canaries in the Coal Mine? Six Facts about the Recent Employment Effects of Artificial Intelligence."

[**International AI Safety Report (2026)**](https://internationalaisafetyreport.org/publication/international-ai-safety-report-2026) A consensus report from experts around the world.

[**Bender et al. (2021, *FAccT*)**](https://dl.acm.org/doi/10.1145/3442188.3445922) "On the Dangers of Stochastic Parrots."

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

Final week: project presentations and course wrap-up!

</div>
