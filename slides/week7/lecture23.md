---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 23: Diffusion models for video and audio; ethics of generative AI
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Explain how models like **Sora** extend diffusion to video using **spacetime patches**
2. Describe how text-to-audio systems generate sound using **spectrogram-based diffusion**
3. Compare today's text-to-video models, including the open-weight ones
4. Evaluate the ethics of multimodal generative AI: **deepfakes**, consent, bias, copyright, and regulation

</div>

---

# Roadmap and companion notebook

<div class="warning-box" data-title="Upcoming deadline">

Your **final project** is due **Monday, March 8 at 11:59 PM EST**.

</div>

<div class="tip-box" data-title="Companion notebook">

📓 [Companion Notebook](https://colab.research.google.com/github/ContextLab/llm-course/blob/main/slides/week7/video_audio_diffusion_demo.ipynb): generate video from text, create audio with AudioLDM 2, and visualize spectrograms.

</div>

---
<!-- _class: scale-90 -->

# The Sora pipeline

<div class="definition-box" data-title="Diffusion transformers, now with time">

[Sora](https://openai.com/research/video-generation-models-as-world-simulators) (OpenAI, 2024) starts from the **DiT** (Lecture 22). Instead of flat image patches, its tokens are **spacetime patches**: little cubes of video.

</div>

![width:900px](figs/sora-full-pipeline.svg)

<div class="tip-box" data-title="What happened to Sora?">

OpenAI [shut it down](https://www.deeplearning.ai/the-batch/openai-announced-it-would-shut-down-sora-its-once-state-of-the-art-video-model) in 2026 (the app in April and the API in September). Newer video models still build on the same idea.

</div>

---

# The video VAE

<div class="definition-box" data-title="Squeeze space AND time">

The image VAE from Lecture 22 shrinks height and width. A **video VAE** uses **3D convolutions**, so it shrinks time too. Neighboring frames are nearly identical, so there's a lot to squeeze out!

</div>

![width:980px](figs/video-vae.svg)

---

# 3D spacetime patchify

<div class="definition-box" data-title="From a block of video to a list of tokens">

Cut the latent into small cubes, flatten each cube into a vector, and project it to the transformer's embedding size. ViT (Lecture 22) does the same thing with flat squares.

</div>

![width:980px](figs/spacetime-patchify.svg)

---
<!-- _class: scale-100 -->

# Does Sora understand physics?

<div class="example-box" data-title="Things nobody explicitly trained Sora to do">

- Objects keep their shape as the camera moves
- Characters who leave the frame can come back looking the same
- Paint strokes stay on the canvas, and a bitten burger has a bite mark

</div>

<div class="warning-box" data-title="But...">

OpenAI called Sora a "world simulator." When [Gao et al. (2026)](https://arxiv.org/abs/2610.08791) *measured* the physics in 1,280 videos from eight newer models, the best model scored **58 out of 100**.

</div>

<div class="tip-box" data-title="Think about it!">

We asked whether predicting the next *word* requires understanding (Lecture 20). Does predicting the next *frame*?

</div>

---
<!-- _class: scale-85 -->

# Text-to-video at the end of 2026

<div class="note-box" data-title="Which video do people like better?">

People watch two videos made from the same prompt and vote, without knowing which model made which. The votes become an Elo rating (like in chess).

</div>

![width:820px](figs/video-elo.svg)

<div class="note-box" data-title="Data and further reading">

[Artificial Analysis video leaderboard](https://artificialanalysis.ai/video/leaderboard/text-to-video) (December 2026; six models shown). For an open model you can read about in detail, see [**Yang et al. (2024)**](https://arxiv.org/abs/2408.06072) "CogVideoX."

</div>

---
<!-- _class: scale-90 -->

# Diffusion for sound

<div class="definition-box" data-title="Turn the sound into a picture first">

We already know how to generate pictures. So: draw the sound as a picture (a [mel spectrogram](https://en.wikipedia.org/wiki/Mel-frequency_cepstrum)), generate *that* with latent diffusion, and then turn the picture back into sound using a [vocoder](https://en.wikipedia.org/wiki/Vocoder).

</div>

![width:980px](figs/audio-diffusion-v2.svg)

<div class="tip-box" data-title="Why bother?">

We get to reuse everything from Lecture 22: the VAE, latent diffusion, and text conditioning.

</div>

---
<!-- _class: scale-80 -->

# Mel spectrograms: turning sound into images

![width:920px](figs/mel-spectrogram.svg)

<div class="definition-box" data-title="How to make one">

1. **[Short-time Fourier transform](https://en.wikipedia.org/wiki/Short-time_Fourier_transform)**: slice the sound into short, overlapping windows and ask which frequencies are in each one
2. **[Mel scale](https://en.wikipedia.org/wiki/Mel_scale)**: space the frequencies the way we hear them (lots of detail for low pitches, less for high ones)
3. **[Decibels](https://en.wikipedia.org/wiki/Decibel)**: take the log, since our ears hear loudness that way too

This example is two notes followed by a rising whistle. Can you find all three in both plots?

</div>

---
<!-- _class: scale-85 -->

# Text conditioning in AudioLDM 2

<div class="definition-box" data-title="Two encoders are better than one">

[AudioLDM 2](https://arxiv.org/abs/2308.05734) reads your prompt with **[CLAP](https://arxiv.org/abs/2211.06687)** (like CLIP, but for sound) *and* **[Flan-T5](https://arxiv.org/abs/2210.11416)** (a language model). **[GPT-2](https://en.wikipedia.org/wiki/GPT-2)** turns both into a "language of audio."

</div>

![width:860px](figs/audioldm2-conditioning.svg)

<div class="tip-box" data-title="Cross-attention recap (Lecture 22)">

**Queries** come from the audio latent. **Keys and values** come from the text. Each patch of sound looks up the words that matter to it.

</div>

---
<!-- _class: scale-85 -->

# Text-to-audio systems

<div class="note-box" data-title="Two families: diffusion and autoregressive">

| System | Makes | Approach |
|-|-|-|
| [AudioLDM 2](https://arxiv.org/abs/2308.05734) (2023) | Music, speech, effects | Diffusion (spectrograms) |
| [MusicGen](https://arxiv.org/abs/2306.05284) (Meta, 2023) | Music | Autoregressive |
| [Bark](https://github.com/suno-ai/bark) (Suno, 2023) | Speech | Autoregressive |
| [Stable Audio 3](https://arxiv.org/abs/2605.17991) (2026) | Music, effects | Diffusion (learned latents) |

</div>

<div class="tip-box" data-title="What's new?">

Stable Audio 3 replaces the spectrogram with an autoencoder that learns its own way to squeeze sound. It can make several *minutes* of audio, the smaller versions run on a laptop, and it was trained on licensed and Creative Commons recordings.

</div>

---
<!-- _class: scale-85 -->

# The vocoder: from spectrograms to sound

<div class="definition-box" data-title="Why not just run the Fourier transform backwards?">

A spectrogram says how *loud* each frequency is, but it throws away **phase**: where each wave is in its cycle. Something has to guess the missing part, so we train a network to do it.

</div>

![width:900px](figs/vocoder.svg)

<div class="note-box" data-title="Example: HiFi-GAN">

In [HiFi-GAN](https://arxiv.org/abs/2010.05646) (Kong et al., 2020), a generator makes the waveform and **discriminators** try to catch the fakes. On a GPU, it runs 168× faster than real time.

</div>

---
<!-- _class: scale-80 -->

# Ethics: deepfakes and consent

![width:860px](figs/deepfake-timeline.svg)

<div class="warning-box" data-title="Who gets hurt?">

Mostly women and girls. In January 2026, X's chatbot Grok made an estimated **3 million sexualized images in 11 days**. About 23,000 of them appeared to show children ([CCDH, 2026](https://counterhate.com/research/grok-floods-x-with-sexualized-images/)).

</div>

<div class="note-box" data-title="What are we doing about it?">

US platforms now have to [remove these images within 48 hours](https://www.commerce.senate.gov/press/rep/release/cruz-klobuchar-mark-one-year-of-take-it-down-act-as-ftc-enforcement-begins/) of a request. The EU [banned the apps](https://www.europarl.europa.eu/news/en/press-room/20260611IPR45207/ai-act-ep-approves-simplification-measures-and-nudifier-app-ban).

Timeline: [Deeptrace (2019)](https://www.technologyreview.com/2019/10/07/132735/deepfake-porn-deeptrace-legislation-california-election-disinformation/), [Sumsub (2023)](https://sumsub.com/newsroom/sumsub-research-global-deepfake-incidents-surge-tenfold-from-2022-to-2023/) and the links above.

</div>

---
<!-- _class: scale-85 -->

# Ethics: bias in generated content

![width:900px](figs/bias-loop.svg)

<div class="warning-box" data-title="What comes out">

- Prompts for **jobs** exaggerate real race and gender gaps ([Bianchi et al., 2023](https://arxiv.org/abs/2211.03759))
- Prompts for **traits** reinforce whiteness as the ideal
- Prompts for **objects** default to American versions

</div>

<div class="tip-box" data-title="Think about it!">

Asking for something different in the prompt didn't fix the problem, and neither did the companies' guardrails. Where in this loop would *you* step in?

</div>

---
<!-- _class: scale-80 -->

# Ethics: copyright and training data

<div class="note-box" data-title="Where the big cases stand (December 2026)">

| Case | Trained on | Status |
|-|-|-|
| [Getty v. Stability AI](https://thenextweb.com/news/getty-images-stability-ai-uk-appeal-stable-diffusion) | Stock photos | Getty lost its UK appeal (Dec 2026) |
| [Andersen v. Stability AI](https://chatgptiseatingtheworld.com/2026/02/03/sarah-andersens-copyright-lawsuit-the-1st-filed-v-ai-companies-gets-pushed-back-again-at-her-request/) | Artists' work | Hearing in Feb 2027, trial later that year |
| [NYT v. OpenAI](https://chatgptiseatingtheworld.com/2026/12/29/new-york-times-openai-battle-over-experts-dr-emily-wenger-dr-tom-goldstein-declarations/) | News articles | Still in front of a judge (Dec 2026) |
| [Thomson Reuters v. ROSS](https://natlawreview.com/article/first-federal-appellate-fair-use-ruling-ai-training-rejects-non-generative-ais-use) | Legal summaries | Appeals court: **not** fair use (Sept 2026) |

</div>

<div class="important-box" data-title="What are they fighting about?">

Artists and writers say that companies copied their work without asking or paying. Companies say that training is "fair use." The ROSS case is the first appeals ruling, but ROSS's system wasn't *generative*, so the big question is still open.

</div>

---
<!-- _class: scale-85 -->

# Ethics: regulation and provenance

![width:900px](figs/provenance-chain.svg)

<div class="definition-box" data-title="Don't spot the fake. Label the original!">

Fake detectors are in an arms race with generators. **Provenance** works the other way around: [C2PA](https://c2pa.org/) attaches a signed history to each file, like a nutrition label.

</div>

<div class="note-box" data-title="What do the rules say?">

- **EU**: AI-made content has to be [machine-detectable](https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes/) (since August 2026 for new systems)
- **China**: [labels are mandatory](https://www.chinalawtranslate.com/en/deep-synthesis/) for deepfake services (since 2023)
- **US**: the federal order on watermarking was [revoked in January 2025](https://www.whitehouse.gov/presidential-actions/2025/01/removing-barriers-to-american-leadership-in-artificial-intelligence/)

</div>

---

# Discussion

<div class="tip-box" data-title="Think about it!">

1. **World simulators**: how could you tell whether a video model has learned physics, or has just seen a lot of videos?

2. **The spectrogram trick**: what else could we turn into an image and then generate? Where would that break?

3. **Regulation**: strict rules could slow down harmful uses, but also useful research. How should we balance these? Do open weights help or hurt?

4. **Compression**: language compresses thought (Lecture 20), VAEs compress images, and spectrograms compress sound. Is there a deep connection between compression and communication?

</div>

---

# Take-home messages

<div class="note-box" data-title="Recap">

- The same trick (start from noise, clean it up a little at a time) works for images, video, and sound.
- If you can turn your data into a format that existing tools understand, you get those tools for free. Spectrograms turn sound into images.
- Video models can look right and still get the physics wrong.
- Consent, bias, copyright, and provenance are part of building these systems. They're hard to bolt on afterwards!

</div>

---

# Further reading

<div class="note-box" data-title="Further reading">

[**OpenAI (2024)**](https://openai.com/research/video-generation-models-as-world-simulators) "Video generation models as world simulators." The Sora report.

[**Yang et al. (2024)**](https://arxiv.org/abs/2408.06072) "CogVideoX: Text-to-Video Diffusion Models with An Expert Transformer." An open model with a 3D causal VAE.

[**Liu et al. (2023, *IEEE/ACM TASLP*)**](https://arxiv.org/abs/2308.05734) "AudioLDM 2: Learning Holistic Audio Generation with Self-supervised Pretraining."

[**Yang et al. (2024, *ACM Computing Surveys*)**](https://arxiv.org/abs/2209.00796) "Diffusion Models: A Comprehensive Survey of Methods and Applications."

[**Gao et al. (2026)**](https://arxiv.org/abs/2610.08791) "World Models' Last Exam in Physics."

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

Next week: reasoning models, mixture-of-experts models, and agents and tool use. What happens when language models can act in the world?

</div>
