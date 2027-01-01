---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 22: Image diffusion and multimodal generation
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Explain how **latent diffusion** uses a VAE to make high-resolution image generation affordable
2. Describe how **CLIP** creates a shared embedding space for text and images
3. Explain how **cross-attention** and **classifier-free guidance** let text control an image
4. Compare the **U-Net** and **Transformer (DiT)** backbones for diffusion models
5. Generate images from text prompts using the Hugging Face `diffusers` library

</div>

<div class="tip-box" data-title="Try it out!">

Watch a diffusion model turn noise into images in our [companion notebook](https://colab.research.google.com/github/ContextLab/llm-course/blob/main/slides/week7/diffusion_demo.ipynb)!

</div>

---

# From text to images

<div class="definition-box" data-title="Bridging Lecture 21 and today">

In Lecture 21, diffusion models wrote **text** by filling in masked tokens. Today we'll go back to where diffusion started: **images**. How do you turn a prompt into a picture?

</div>

<div class="note-box" data-title="The key challenges">

| Challenge | Solution (this lecture) |
|-----------|----------------------|
| Images are huge (786K+ values) | **Latent diffusion**: compress first |
| Text must control generation | **CLIP** and **cross-attention**: link words to parts of the image |
| Output must match the prompt | **Classifier-free guidance**: turn up the prompt |
| Architecture must scale | **U-Net** or **DiT**: networks that remove noise |

</div>

---
<!-- _class: scale-90 -->

# The pixel problem

![width:860px](figs/pixels-and-latents.svg)

<div class="warning-box" data-title="Images are huge">

We could add noise straight to the pixels (Lecture 21). But a 512×512 color image has $512 \times 512 \times 3 = 786{,}432$ numbers, and the network has to process all of them at *every* step.

</div>

<div class="tip-box" data-title="So don't work with pixels!">

Squeeze the image down first, and run diffusion on the small version (the orange bar).

</div>

---
<!-- _class: scale-90 -->

# Latent diffusion

![width:900px](figs/latent-diffusion-pipeline.svg)

<div class="definition-box" data-title="Compress first, then diffuse">

A pretrained **variational autoencoder** (VAE) squeezes each image into a small **latent**. All of the diffusion happens there. At the end, the decoder turns the latent back into pixels.

</div>

<div class="note-box" data-title="Further reading">

[Rombach et al. (2022, *CVPR*)](https://arxiv.org/abs/2112.10752) introduced latent diffusion, which led to Stable Diffusion.

</div>

---
<!-- _class: scale-85 -->

# Variational autoencoder (VAE)

![width:860px](figs/vae-architecture.svg)

<div class="definition-box" data-title="Squeeze, sample, rebuild">

1. The **encoder** turns an image into an average $\boldsymbol{\mu}$ and a spread $\boldsymbol{\sigma}$
2. We **draw** a latent $\mathbf{z} \sim \mathcal{N}(\boldsymbol{\mu}, \boldsymbol{\sigma}^2)$, with $64 \times 64 \times 4$ numbers
3. The **decoder** rebuilds the image from $\mathbf{z}$

</div>

<div class="tip-box" data-title="Think about it!">

Why draw at random? The decoder has to handle *nearby* latents too, so small changes to $\mathbf{z}$ still give you a sensible picture.

</div>

---
<!-- _class: scale-85 -->

# How convolutions compress images

![width:860px](figs/convolution-downsampling.svg)

<div class="definition-box" data-title="Convolution">

Slide a small filter (a **kernel**) across the image and take a weighted sum at each stop. If you move by 2 pixels each time (**stride 2**), you end up with a quarter as many numbers.

</div>

<div class="note-box" data-title="What should the weights be?">

The network learns them! Early layers tend to find edges. Later layers combine those into textures, and then objects.

</div>

---
<!-- _class: scale-90 -->

# How do you train a VAE?

<div class="note-box" data-title="Four goals at once">

| Loss | What it asks |
|-|-|
| **Reconstruction** | Does the rebuilt image match the original? |
| **Perceptual** | Does it *look* the same to another network (e.g., VGG)? |
| **Adversarial** | Can a second network tell it's a fake? |
| **KL divergence** | Are the latents spread out smoothly? |

</div>

<div class="important-box" data-title="Then freeze it">

Once the VAE is trained, it never changes. The diffusion model only ever sees latents.

</div>

---
<!-- _class: scale-95 -->

# What is KL divergence?

<div class="definition-box" data-title="How different are two distributions?">

The **Kullback-Leibler (KL) divergence** measures how much you lose by using $P$ to stand in for $Q$:

$$D_{KL}(Q \| P) = \int Q(z) \log \frac{Q(z)}{P(z)} dz$$

It's 0 when they match, and it grows as they get more different.

</div>

<div class="note-box" data-title="Why a VAE needs it">

$Q$ is where the encoder puts its latents, and $P$ is a standard normal distribution. Keeping them close stops the encoder from scattering images all over the place, with nothing sensible in between.

</div>

---
<!-- _class: scale-85 -->

# CLIP: connecting text and images

![width:780px](figs/clip-matching.svg)

<div class="definition-box" data-title="Contrastive language-image pre-training">

[CLIP](https://arxiv.org/abs/2103.00020) has one encoder for images and one for text. It trained on 400 million pairs from the internet: matching pairs get pulled together, and everything else gets pushed apart ([Radford et al., 2021, *ICML*](https://arxiv.org/abs/2103.00020)).

</div>

<div class="note-box" data-title="Have we seen this before?">

Word2Vec and GloVe (Lecture 11) put *words* in a space. CLIP puts words and pictures in the *same* space, so a prompt can steer an image.

</div>

---
<!-- _class: scale-85 -->

# Text conditioning with cross-attention

![width:860px](figs/cross-attention.svg)

<div class="definition-box" data-title="The image asks, and the text answers">

This is attention from Lecture 15, except that the **queries** (Q) come from the image, and the **keys** (K) and **values** (V) come from CLIP's encoding of the prompt. It happens over and over, throughout the network.

</div>

<div class="note-box" data-title="Who told it where the hat goes?">

Nobody! It learned that from pictures with captions.

</div>

---
<!-- _class: scale-90 -->

# Classifier-free guidance

![width:840px](figs/guidance-arrow.svg)

<div class="definition-box" data-title="Make two guesses and exaggerate the difference">

1. Guess the noise *without* the prompt, and then *with* it
2. The difference is what the prompt adds
3. Multiply that by $w$ (the **guidance scale**, usually 7–15)

To make this work, we hide the prompt some of the time during training ([Ho & Salimans, 2022](https://arxiv.org/abs/2207.12598)).

</div>

---
<!-- _class: scale-95 -->

# Classifier-free guidance as an equation

<div class="definition-box" data-title="The same idea, with symbols">

$$\tilde{\boldsymbol{\epsilon}} = \underbrace{\boldsymbol{\epsilon}_\theta(\mathbf{x}_t, t, \varnothing)}_{\text{no prompt}} + w \cdot \Big(\underbrace{\boldsymbol{\epsilon}_\theta(\mathbf{x}_t, t, c)}_{\text{with prompt}} - \underbrace{\boldsymbol{\epsilon}_\theta(\mathbf{x}_t, t, \varnothing)}_{\text{no prompt}}\Big)$$

</div>

<div class="note-box" data-title="What's what">

| Symbol | Meaning |
|-|-|
| $\boldsymbol{\epsilon}_\theta$ | The denoising network (a U-Net or DiT) |
| $\mathbf{x}_t$ | The noisy latent at step $t$ |
| $c$ | The prompt, encoded by CLIP |
| $\varnothing$ | An empty prompt |

</div>

---
<!-- _class: scale-100 -->

# How hard should you push?

![width:940px](figs/cfg-spectrum.svg)

<div class="important-box" data-title="In practice">

Stable Diffusion uses $w = 7.5$ unless you change it. If you push much harder, the colors get too strong and strange things start to show up.

</div>

---
<!-- _class: scale-75 -->

# Try it: varying the guidance scale

<div class="example-box" data-title="Experiment with CFG (Google Colab)">

```python
from diffusers import StableDiffusionPipeline
import torch

pipe = StableDiffusionPipeline.from_pretrained(
    "stable-diffusion-v1-5/stable-diffusion-v1-5",
    torch_dtype=torch.float16
).to("cuda")

for scale in [1.0, 7.5, 20.0]:
    img = pipe("a cat in a hat", guidance_scale=scale).images[0]
    img.save(f"guidance_{scale}.png")
```

</div>

<div class="tip-box" data-title="What to expect">

- **scale = 1.0**: no extra push, so you get variety but it often misses the prompt
- **scale = 7.5**: the default, which follows the prompt and still looks natural
- **scale = 20.0**: very literal, with colors that are too strong

</div>

---
<!-- _class: scale-85 -->

# U-Net: the original diffusion backbone

![width:820px](figs/unet-architecture.svg)

<div class="definition-box" data-title="Down, across, and back up">

Shrinking the image helps the network plan the whole picture, but it loses fine details. **Skip connections** bring them back.

</div>

<div class="note-box" data-title="Further reading">

[Ronneberger et al. (2015, *MICCAI*)](https://arxiv.org/abs/1505.04597) designed the U-Net to find cells in microscope images. Stable Diffusion 1 and 2 use it to clean up noise.

</div>

---
<!-- _class: scale-90 -->

# Diffusion Transformer (DiT)

![width:900px](figs/dit-pipeline.svg)

<div class="definition-box" data-title="Treat a picture like a sentence">

The [Diffusion Transformer](https://arxiv.org/abs/2212.09748) cuts the noisy latent into small patches (e.g., 2×2) and treats each one like a word. There are no convolutions. This is the same idea as a **Vision Transformer** (ViT).

</div>

<div class="note-box" data-title="What comes out?">

A guess about the noise. Subtract it, and you have a slightly cleaner latent. Then do it again!

</div>

---
<!-- _class: scale-85 -->

# DiT: why replace U-Net?

<div class="note-box" data-title="Two kinds of backbone">

| | U-Net | DiT |
|-|-|-|
| Built from | Convolutions | Attention |
| Assumes | Nearby pixels go together | Very little |
| Works best when | The model is small | The model is big |

Built-in assumptions like these are called **inductive biases**.

</div>

<div class="important-box" data-title="Bigger keeps getting better">

The more compute a DiT used, the better its images got. The largest one (675M parameters) set a record on ImageNet, with an FID of 2.27 ([Peebles & Xie, 2023, *ICCV*](https://arxiv.org/abs/2212.09748)).

</div>

<div class="definition-box" data-title="FID (Fréchet Inception Distance)">

How different are the fake images from real ones, on average? Lower is better ([Heusel et al., 2017](https://arxiv.org/abs/1706.08500)).

</div>

---
<!-- _class: scale-70 -->

# Try it: generate an image

<div class="example-box" data-title="Text-to-image with Stable Diffusion (Google Colab)">

```python
from diffusers import StableDiffusionPipeline
import torch

pipe = StableDiffusionPipeline.from_pretrained(
    "stable-diffusion-v1-5/stable-diffusion-v1-5",
    torch_dtype=torch.float16
).to("cuda")

image = pipe("a photo of an astronaut riding a horse on mars").images[0]
image.save("astronaut.png")
```

</div>

<div class="tip-box" data-title="What just happened?">

1. CLIP encodes your text prompt into embeddings
2. The U-Net cleans up a random latent, one step at a time, using cross-attention to look at your prompt
3. Guidance turns up the prompt at each step (default `guidance_scale=7.5`)
4. The VAE decoder converts the final latent back to a 512×512 pixel image

That's everything from this lecture, in a few lines of code!

</div>

---
<!-- _class: scale-90 -->

# Take-home messages

<div class="note-box" data-title="Key ideas from today">

- **VAE**: shrink the image first, and diffusion gets cheap enough for one GPU
- **CLIP**: put words and pictures in the same space (like the word embeddings from Lecture 11)
- **Cross-attention**: let each part of the image look at the words (like Lecture 15, with keys and values from the text)
- **Guidance**: guess with and without the prompt, and then exaggerate the difference
- **U-Net or DiT**: the network that does the cleaning up

</div>

<div class="tip-box" data-title="Think about it!">

Each piece fixes one problem, and you can swap them out. Which one would you try to improve next?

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

More diffusion applications (text-to-video, text-to-audio) and ethics of multimodal generative models

Now that Assignment 5 is done, you can compare your GPT with [another one built from scratch](https://colab.research.google.com/github/ContextLab/llm-course/blob/main/slides/week7/gpt_from_scratch_demo.ipynb).

</div>
