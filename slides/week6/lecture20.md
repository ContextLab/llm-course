---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 20: Language, thought, and other brains
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# From engineering to understanding

<div class="tip-box" data-title="From earlier this week...">

We've spent two lectures on how encoder models work. Today we'll ask what they can tell us about *ourselves*.

</div>

<div class="note-box" data-title="The rest of today is a discussion">

What do these models teach us about language, thought, and the connections between minds?

I'll show you some ideas from neuroscience, cognitive science, and philosophy, and then we'll talk about them. There are no right answers! Try to work out what *you* think.

</div>

---
<!-- _class: scale-85 -->

# What language actually does

![width:760px](figs/brain-coupling.svg)

<div class="definition-box" data-title="Your brain has never seen the outside world">

It sits in the dark, inside your skull, and works from noisy signals. Language gets something from my brain into yours: I squeeze a lot of brain activity into a few words, and you unpack them.

</div>

<div class="note-box" data-title="Further reading">

Listeners' brain activity followed the storyteller's. Sometimes it even ran *ahead*, and the more it did, the better they understood ([Stephens, Silbert, & Hasson, 2010, *PNAS*](https://doi.org/10.1073/pnas.1008662107)).

</div>

---
<!-- _class: scale-85 -->

# Language transfers memories between brains

![width:820px](figs/movie-memory.svg)

<div class="definition-box" data-title="You hear about it, and your brain acts like you saw it">

One person watched a movie and described it. Listeners who had never seen it showed some of the same scene-by-scene brain patterns as the person who *watched* it ([Zadbood et al., 2017, *Cerebral Cortex*](https://academic.oup.com/cercor/article/27/10/4988/4080827)).

</div>

<div class="tip-box" data-title="Discussion">

Is there a real difference between living through something and hearing a vivid enough description of it? Where's the line?

</div>

---
<!-- _class: scale-90 -->

# Does it matter how the story gets in?

<div class="note-box" data-title="Hearing versus reading the same story">

| Brain areas | Do they respond the same way? |
|-|-|
| Early hearing and vision areas | No: each one mostly cares about its own sense |
| Language areas | **Yes**, remarkably similar |
| Some higher-level (control) areas | No: many prefer one or the other |

Source: [Regev, Honey, & Hasson (2013, *J. Neurosci.*)](https://doi.org/10.1523/JNEUROSCI.1580-13.2013)

</div>

<div class="tip-box" data-title="Discussion">

When you talk to someone, you're passing along your *own* brain activity. When an LLM writes something, whose brain activity is it passing along? Anyone's?

</div>

---
<!-- _class: scale-90 -->

# LLMs speak the brain's language

![width:880px](figs/llm-bridge.svg)

<div class="definition-box" data-title="A shared map of meaning">

Researchers recorded from electrodes in pairs of people while they chatted. Using an LLM's embeddings, they could follow each word from the speaker's brain to the listener's ([Zada et al., 2024, *Neuron*](https://doi.org/10.1016/j.neuron.2024.06.025)).

</div>

<div class="tip-box" data-title="Discussion">

The LLM only ever learned from text. Why would its embeddings match anything in a brain?

</div>

---
<!-- _class: scale-85 -->

# Thoughts as paths through a space

![width:820px](figs/story-shapes.svg)

<div class="note-box" data-title="Further reading">

- [Heusser et al. (2021, *Nature Human Behaviour*)](https://rdcu.be/cpMwZ): when people retell a TV episode, they keep its overall shape and lose the small details
- [Fitzpatrick et al. (2026, *Nature Communications*)](https://doi.org/10.31234/osf.io/dh3q2_v2): text embeddings and a few quiz questions can map out what a student knows
- [Manning & Kahana (2012, *Memory*)](http://caligari.dartmouth.edu/~jmanning/pubs/MannKaha12.pdf): how far off are you if your embedding model doesn't match the person's own?

</div>

---
<!-- _class: scale-100 -->

# What gets left out?

<div class="note-box" data-title="A small corner of a very big space">

Think about every idea that text *could* express. No model can learn all of that. LLMs learn a **much** smaller space: the ideas that people usually write down.

</div>

<div class="tip-box" data-title="Discussion">

What do you know that you've never seen written down? Is that a limit of LLMs, of language, or of us?

</div>

---
<!-- _class: scale-85 -->

# Understanding is prediction

![width:840px](figs/prediction-loop.svg)

<div class="definition-box" data-title="The brain as a prediction machine">

In this view, your brain keeps guessing what's next and learns from its mistakes ([Clark, 2013, *BBS*](https://doi.org/10.1017/S0140525X12000477)). GPT and BERT are trained on guessing words, too. And the better a model is at guessing the next word, the better it predicts brain activity ([Schrimpf et al., 2021, *PNAS*](https://doi.org/10.1073/pnas.2105646118)).

</div>

<div class="tip-box" data-title="Discussion">

*Why* might a brain evolve to predict things? What can't you do with prediction alone?

</div>

---
<!-- _class: scale-85 -->

# Language modeling is compression

![width:880px](figs/compression-rates.svg)

<div class="definition-box" data-title="If you can predict it, you don't need to store it">

A good predictor can always be turned into a good compressor, and the other way around ([Shannon](https://en.wikipedia.org/wiki/Shannon%27s_source_coding_theorem) worked out the math). An LLM trained mostly on *text* beat PNG on images and FLAC on speech ([Delétang et al., 2024, *ICLR*](https://arxiv.org/abs/2309.10668))!

</div>

<div class="tip-box" data-title="Think about it!">

Why would reading a lot of text help you compress a picture?

</div>

---
<!-- _class: scale-90 -->

# Language is a compression code, too

<div class="note-box" data-title="What makes a good code?">

| A good code... | In language |
|-|-|
| Uses short codes for common things | "The" and "of" are short. "Refrigerator" isn't |
| Leaves out what you can work out | "Bank" is fine if we're talking about money |
| Repeats itself when mistakes are costly | "She walk**s**": the ending repeats what "she" already told you |

Source: [Gibson et al. (2019, *TiCS*)](https://doi.org/10.1016/j.tics.2019.02.003), "How efficiency shapes human language"

</div>

<div class="tip-box" data-title="Discussion">

If talking is compressing and listening is decompressing, is that all there is to understanding? What's missing?

</div>

---
<!-- _class: scale-90 -->

# Does prediction equal understanding?

<div class="note-box" data-title="Two views">

| Understanding *is* compression | Language isn't thought |
|-|-|
| To understand something is to have a model of it that predicts well and is small enough to remember and share | The brain's language areas are separate from the areas we use to reason |
| If so, "it's just statistics" isn't much of an objection | People with severe language damage can still do math and solve problems |
| So LLMs might understand quite a lot | So LLMs might have learned to talk without learning to think |
| [Queloz & Beckmann (2025, *PhilArchive*)](https://philarchive.org/rec/QUEWWC-2) | [Fedorenko et al. (2024, *Nature*)](https://doi.org/10.1038/s41586-024-07522-w) |

</div>

<div class="tip-box" data-title="Discussion">

Can both be right? Could an LLM understand language and still not be able to think?

</div>

---
<!-- _class: scale-85 -->

# What LLMs have inside

![width:860px](figs/concept-features.svg)

<div class="definition-box" data-title="Concepts you can point to">

Researchers at Anthropic found millions of **features** inside Claude 3 Sonnet. Many respond to just one idea, like the Golden Gate Bridge or bugs in code ([Templeton et al., 2024](https://transformer-circuits.pub/2024/scaling-monosemanticity/)). (The bars above are made up.)

</div>

<div class="tip-box" data-title="Discussion">

These concepts were learned from text that *people* wrote. What happens as more and more of the Internet is written by LLMs?

</div>

---
<!-- _class: scale-100 -->

# Has it ever touched a hot stove?

<div class="warning-box" data-title="The grounding problem">

An LLM's idea of "hot" comes from reading what people wrote about heat. It has never burned its hand.

</div>

<div class="note-box" data-title="Further reading">

[LeCun (2022, *OpenReview*)](https://openreview.net/forum?id=BZ5a1r-kVsf) argues that intelligent machines need a **world model**: a way to imagine what will happen next in the *world*, and not only in a sentence.

</div>

<div class="tip-box" data-title="Discussion">

Does the model have concepts, or a very good map of *other people's* concepts? Is there a difference? How much of what *you* know did you only read about?

</div>

---
<!-- _class: scale-85 -->

# Are LLMs "thinking" or "performing"?

![width:860px](figs/role-play.svg)

<div class="definition-box" data-title="LLMs as role players">

When a chatbot says "I'm happy to help," who is "I"? [Shanahan, McDonell, & Reynolds (2023, *Nature*)](https://doi.org/10.1038/s41586-023-06647-8) suggest thinking of it as playing a character. That lets us describe what it does without assuming that it's a person.

</div>

<div class="tip-box" data-title="Discussion">

When you read a novel and feel sad for a character, is that *real* sadness? If so, what would make it not real for an LLM?

</div>

---
<!-- _class: scale-80 -->

# Attention without awareness

<div class="note-box" data-title="Two kinds of attention">

| | What it means | Do you have it? | Does an LLM? |
|-|-|-|-|
| **Attention** | Focusing on some things more than others | Yes | Yes |
| **Attention schema** | A model of your own attention: knowing *that* you're focusing | Yes | Not built in |

</div>

<div class="example-box" data-title="What if you add one?">

Researchers gave small transformer-based agents an attention schema. The agents got better at judging what other agents were attending to, and at painting a scene together ([Farrell, Graziano et al., 2025, *arXiv*](https://arxiv.org/abs/2411.00983)).

</div>

<div class="tip-box" data-title="Discussion">

Is knowing that you're paying attention the same as being conscious? How could you test it?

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

Next week: Diffusion models! Also remember **Assignment 5 is due on Monday**!

</div>
