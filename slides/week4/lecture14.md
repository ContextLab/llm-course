---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 14: Cognitive models of semantic representation
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Announcements

<div class="note-box" data-title="Assignment 4 released">

[**Customer Service Chatbot**](https://contextlab.github.io/llm-course/assignments/assignment-4/): build a chatbot that answers customers' questions by searching a company's FAQ.

Due: **Monday, February 15 at 11:59 PM EST**. We cover retrieval augmented generation in Lecture 17 (Friday, February 12). You already know what you need to start on the embedding and similarity search parts.

</div>

---

# Today's agenda

<div class="note-box" data-title="A different kind of question">

Most AI discussions ask: *can machines think like us?*

Today we flip the question: **what do machines reveal about how *we* think?**

1. Computational models as cognitive mirrors
2. Why do brains and algorithms line up?
3. What does this tell us about how people represent meaning?
4. What *can't* people understand?

</div>

---

# The mirror argument

<div class="definition-box" data-title="Models as scientific instruments">

Suppose that a simple algorithm (Word2Vec, BERT) captures some aspect of human behavior or brain activity. Then **the pattern was already there in human cognition.** The model found structure that exists in language and thought.

</div>

<div class="example-box" data-title="The implication">

If word co-occurrence predicts how people judge similarity, then maybe our similarity judgments are *also* mostly statistical. **We might not be as "deep" as we think!**

</div>

---

# What distributional models reveal about *us*

<!-- _class: scale-90 -->

<div class="note-box" data-title="Recall from last week...">

Models like LSA, LDA, and Word2Vec learn meaning purely from co-occurrence patterns in text.

</div>

<div class="example-box" data-title="For consideration...">

Word2Vec does a good job of predicting which words people think are related: ρ ≈ 0.75 on WordSim-353 ([Finkelstein et al., 2002](https://doi.org/10.1145/503104.503110)) and ρ ≈ 0.80 on MEN ([Bruni et al., 2014](https://doi.org/10.1613/jair.4135)), as measured by [Baroni et al. (2014)](https://aclanthology.org/P14-1023/). For comparison, when two of MEN's authors rated all of its word pairs, they agreed with each other at ρ = 0.68. **What does this say about the nature of human meaning?**

</div>

<div class="tip-box" data-title="Two interpretations">

**Optimistic:** language encodes deep world knowledge; models extract it.
**Unsettling:** maybe human "understanding" is shallower than we think, and a lot of it is pattern matching.

</div>

---

# The grounding question, inverted

<div class="definition-box" data-title="The standard framing">

**Symbol grounding problem:** how can symbols acquire meaning without sensory experience? We usually ask this about machines: how can an AI "understand" words without a body or senses?

</div>

<div class="note-box" data-title="The inverted framing">

**How much of YOUR semantic knowledge is actually grounded?**

You've never touched a quark, lived through the Cretaceous period, or visited Alpha Centauri. Yet you have "concepts" of these things.

You learned about most concepts through *language* (text, speech, symbols) and not through direct experience.

</div>

<div class="warning-box" data-title="The implication">

Maybe the difference between people and LLMs is a matter of *degree*. We both manipulate symbols; we just have more sensors.

</div>

---
<!-- _class: scale-85 -->

# How much does "having a body" matter?


<div class="definition-box" data-title="The embodied cognition claim">

Meaning arises from bodily experience. Reading the word "kick" activates motor cortex. Understanding requires simulation.

</div>

<div class="note-box" data-title="But perhaps embodiment is just one of several possible routes to meaning">

- Congenitally blind individuals understand "red" and "see" semantically (if not experientially)
- People born without limbs understand "grasp" and "kick"
- Abstract concepts (justice, infinity, democracy) have no sensorimotor referent

</div>

<div class="example-box" data-title="The deeper question">

What's the *least* grounding you'd need to really understand something? Is there a threshold, or is it a matter of degree?

</div>

<div class="tip-box" data-title="A related question (an aside)">

To what extent does effective *communication* (or understanding of other minds) depend on shared grounding and/or shared experiences?

</div>

---

# 💭 Discussion: the spectrum of grounding

<div class="example-box" data-title="Rank these from most to least grounded...">

1. Your concept of "coffee" (you drink it daily)
2. Your concept of "durian" (you've read about it, maybe seen pictures)
3. Your concept of "quark" (purely theoretical, never directly observed)
4. Your concept of "justice" (abstract, no physical referent)
5. ChatGPT's concept of "coffee" (learned from text)

</div>

<div class="note-box" data-title="Questions for consideration">

- Where do you draw the line between "real" understanding and symbol manipulation?
- Is your understanding of "quark" fundamentally different from ChatGPT's understanding of "coffee"?
- What would it take for *you* to truly understand a quark?

</div>

---

# Neural evidence: the alignment puzzle

<!-- _class: scale-85 -->

<div class="note-box" data-title="Further reading">

[**Mitchell et al. (2008, *Science*)**](https://www.science.org/doi/10.1126/science.1152876) Predicting brain activity associated with the meanings of nouns.

[**Huth et al. (2016, *Nature*)**](https://doi.org/10.1038/nature17637) Natural speech reveals the semantic maps that tile human cerebral cortex.

</div>

<div class="definition-box" data-title="The puzzle">

**Why should *text statistics* predict *brain activity*?**

Text has no sensory information. Yet it predicts neural patterns that supposedly require embodied grounding. Either:

1. Embodied grounding leaks into language statistics, or
2. The brain's "grounded" representations are more statistical than we thought

</div>

---

# Mitchell et al. (2008)

<div class="definition-box" data-title="The experiment">

Trained model to predict fMRI patterns from word co-occurrence with 25 sensory-motor verbs. Result: **77% accuracy** on held-out words.

</div>

![width:900px](figures/mitchel_etal_2008.png)

---

# Mitchell et al. (2008)

<div class="definition-box" data-title="The experiment">

Trained model to predict fMRI patterns from word co-occurrence with 25 sensory-motor verbs. Result: **77% accuracy** on held-out words.

</div>

<div class="note-box" data-title="What this means for human cognition">

The brain organizes semantic information in ways that parallel statistical structure in language.

This doesn't mean that the brain *is* a statistical model. But it does suggest that the two have some structure in common.

</div>


---
<!-- _class: scale-70 -->

# Huth et al. (2016)

<div class="definition-box" data-title="The experiment">

Built encoding models from word embeddings to predict brain activity during natural story listening. Found ~200 distinct semantic regions tiling the entire cortex.

</div>

![height:500px](figures/huth_et_al_2016.png)

---
<!-- _class: scale-95 -->

# Huth et al. (2016)

<div class="definition-box" data-title="The experiment">

Built encoding models from word embeddings to predict brain activity during natural story listening. Found ~200 distinct semantic regions tiling the entire cortex.

</div>

<div class="example-box" data-title="The semantic atlas">

Meaning is spread across the *entire* cortex, well beyond the "language areas." Different patches respond to different categories: people, places, numbers, social concepts, visual properties...

</div>

<div class="note-box" data-title="The implication">

People represent meaning in a parallel and distributed way. Does that remind you of how neural networks do it?

</div>

---
<!-- _class: scale-90 -->

# 💭 Discussion: what do language models teach us about ourselves?

<div class="note-box" data-title="For consideration...">

1. Before seeing the Mitchell and Huth results, you might have guessed that "embodied meaning" can't be learned from text statistics. The data suggest otherwise. What does this tell us about human understanding?

2. It feels like our understanding is "deep" and that models are "shallow." But what if the brain's depth comes from *scale and integration*, and the algorithm isn't so different?

3. Could language models help us figure out which parts of human cognition are *unique* to us, and which ones *any* system that processes language would have?

</div>

---

# The limits of human understanding

<div class="note-box" data-title="A thought experiment">

We easily criticize LLMs for lacking "true" understanding. But what are the limits of *human* understanding?

</div>

<div class="example-box" data-title="Candidates for the unknowable">

- **Quantum superposition:** we can do the math, but can we *understand* it?
- **Fourteen-dimensional space:** we can project it, but can we *visualize* it?
- **Exponential growth:** we systematically underestimate it (disease spread, compound interest)
- **Deep time:** 4.5 billion years is a number, not a felt quantity
- **Consciousness itself:** we experience it but cannot explain it...or even understand it!

</div>

<div class="tip-box" data-title="The pattern">

We seem to have a "cognitive horizon." Past it, we can still push the symbols around, but we don't really get what they mean.

</div>

---
<!-- _class: scale-95 -->

# Are humans just "stochastic parrots"?

<div class="note-box" data-title="Further reading">

[**Bender, Gebru, McMillan-Major, and Shmitchell (2021, *FAccT*)**](https://dl.acm.org/doi/10.1145/3442188.3445922) On the dangers of stochastic parrots: can language models be too big?

</div>

<div class="definition-box" data-title="The Bender et al. critique">

LLMs are like "stochastic parrots." They repeat statistical patterns from their training data, so they *sound* fluent, but they don't understand what they're saying.

</div>

<div class="important-box" data-title="The question">

How much of what *you* say comes from real understanding? How much of it is just repeating patterns?

</div>

---
<!-- _class: scale-90 -->

# People parrot, too

<div class="warning-box" data-title="Does any of this sound familiar?">

| | What we do |
|-|-|
| **Confabulation** | Patients with split brains make up explanations for things they did but don't understand |
| **Motivated reasoning** | We pick the conclusion first and the arguments second |
| **Expertise illusion** | We think we understand zippers, toilets, and politics...until somebody asks us to explain them |
| **Social learning** | We repeat a lot of what we "know" from other people and never check it |

</div>

---

# The illusion of explanatory depth

<div class="note-box" data-title="Further reading">

[**Rozenblit & Keil (2002, *Cognitive Science*)**](https://doi.org/10.1207/s15516709cog2605_1) The misunderstood limits of folk science: an illusion of explanatory depth.

</div>

<div class="definition-box" data-title="Experiment and result">

**The experiment:** Rate your understanding of a bicycle (1-7). Now explain how it works. Re-rate your understanding.

**Result:** Ratings drop substantially after attempted explanation.

</div>

<div class="warning-box" data-title="Implications">

- We confuse *familiarity* with *understanding*
- We confuse *ability to use* with *ability to explain*
- We confuse *recognition* with *knowledge*

Aren't these the same things we complain about in LLMs?

</div>

---

# Concepts humans cannot form


<div class="note-box" data-title="Further reading">

[**McGinn (1989, *Mind*)**](https://www.jstor.org/stable/pdf/2254848.pdf) Can we solve the mind-body problem?

</div>

<div class="definition-box" data-title="The cognitive closure hypothesis">

Dogs can't understand calculus, because their brains aren't built for it. There may also be truths that *our* brains aren't built to understand.

</div>

<div class="example-box" data-title="Possible examples">

- The hard problem of consciousness (why does subjective experience exist?)
- The nature of time (why does it flow?)
- Quantum measurement (what constitutes an "observer"?)
- Why there is something rather than nothing

</div>

---
<!-- _class: scale-80 -->

# 💭 Discussion: the boundaries of human understanding

<div class="note-box" data-title="For consideration...">

1. **Personal limits:** is there something *you've* tried to understand, but suspect you never will? What makes it feel out of reach?

2. **Species limits:** if we have a "cognitive horizon," how would we know? Can a system recognize its own limits?

3. **The comparison:** we talk as though people understand and LLMs don't. What if understanding is a *spectrum*, and we're just further along? What evidence would change your mind?

4. **The practical view:** does it *matter* whether understanding is "genuine"? If a doctor, lawyer, or teacher gets the right answers, do we care about their inner experience?

</div>

---

# Summary: the mirror and the horizon

<div class="note-box" data-title="What we explored today">

1. **The mirror:** language models can show us structure in how people think
2. **The alignment:** text statistics predict brain activity, so the two may have something in common
3. **The inversion:** many critiques of LLMs apply to people, too
4. **The horizon:** there are concepts that we can name but can't really grasp
5. **The spectrum:** "understanding" may be a matter of degree

</div>

<div class="tip-box" data-title="The takeaway">

When we study how machines fail to understand, we also learn how *we* might fail to understand. What does "understanding" even mean?

</div>

---

# Questions?

<div class="emoji-figure">
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-navy">&#x1F4E7;</span>
    <span class="label"><a href="mailto:jeremy@dartmouth.edu">Email</a> me</span>
  </div>
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-purple">&#x1F4AC;</span>
    <span class="label">Join our <a href="https://discord.gg/sftEk9Ygdw">Discord</a></span>
  </div>
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-green">&#x1F481;</span>
    <span class="label">Come to <a href="https://context-lab.com/scheduler/">office hours</a></span>
  </div>
</div>

<div class="tip-box" data-title="Up next...">

Next week we'll cover attention and transformers!

</div>
