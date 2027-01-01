---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 15: The transformer model
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Announcements

<div class="note-box" data-title="Assignment 5 released">

[**Build GPT**](https://contextlab.github.io/llm-course/assignments/assignment-5/): build and train a small GPT model from scratch, starting from the transformer architecture we cover today.

Due: **Monday, February 22 at 11:59 PM EST**.

</div>

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Understand the transformer as a function that predicts the next word
2. Follow data from raw text through tokenization, embedding, and attention
3. Explain how queries, keys, and values enable self-attention
4. See how multiple attention heads capture different patterns
5. Understand how stacking blocks creates deep representations

</div>

---
<!-- _class: scale-90 -->

# The transformer model

<div class="note-box" data-title="Further reading">

See [The Animated Transformer](https://prvnsmpth.github.io/animated-transformer/) for a visual walkthrough of the transformer architecture. (Today's lecture is heavily inspired by this resource!)

</div>

<div class="definition-box" data-title="Definition">

The transformer is a machine learning model for **sequence modeling**. Given a sequence of *things*, the model can predict what the next *thing* in the sequence might be.

</div>

<div class="tip-box" data-title="The big picture">

We can think of the transformer as a function: $\text{Transformer}(X, \theta) \rightarrow Y$
- $X$ is our input sequence
- $\theta$ represents the model parameters
- $Y$ is the predicted next token

</div>

---

<!-- The animations play in the HTML version. The PDF (print) version shows the last frame of each one instead. -->
<style>
img.still { display: none; }
@media print {
  img.animation { display: none; }
  img.still { display: inline; }
}
</style>

# The transformer model

<p><img class="animation" src="animations/gifs/transformerfunc.gif" height="500" alt="Animation: transformerfunc"><img class="still" src="animations/stills/transformerfunc.png" height="500" alt=""></p>

---

# Tokenization

<div class="note-box" data-title="Why tokenize?">

The transformer operates on sequences of *numbers*. So first we need to **tokenize** the input text: we split it into pieces (tokens), and then look up each token's ID number in the vocabulary.

</div>

<div class="example-box" data-title="Our running example">

"the robots will bring" → [1169, 14193, 481, 2222]

Each word maps to a unique ID in the vocabulary. These are GPT-2's real IDs; the ones in the animations (3206, 2736, 3657, 400) are made up. (Real tokenizers also split up long words, handle punctuation, and so on, but we'll keep it simple here.)

</div>

---

# Embeddings: numbers speak louder than words

<div class="note-box" data-title="Remember embeddings?">

The transformer maintains **embeddings** of each token in its vocabulary. These embeddings are learned vectors that capture semantic information about the tokens.

</div>

<div class="tip-box" data-title="Recall from Lectures 10 and 11...">

This is the same idea as LSA, LDA, Word2Vec, GloVe, FastText, etc., but here the embeddings are learned along with the rest of the model.

</div>

---

# Token embeddings

<p><img class="animation" src="animations/gifs/wordembeddings.gif" height="500" alt="Animation: wordembeddings"><img class="still" src="animations/stills/wordembeddings.png" height="500" alt=""></p>

---

# Token embeddings

<div class="definition-box" data-title="Dimensions">

Our transformer has embedding vectors of length $C = 768$. All embeddings can be packed together in a single $T \times C$ matrix, where (in our example) $T = 4$ is the number of input tokens.

</div>

<div class="note-box" data-title="Intuition">

Each *row* of this matrix corresponds to a token in the input sequence, and each *column* corresponds to a dimension in the embedding space.

</div>

---

# Position embeddings

<p><img class="animation" src="animations/gifs/positionembeddings.gif" height="500" alt="Animation: positionembeddings"><img class="still" src="animations/stills/positionembeddings.png" height="500" alt=""></p>

---

# Position embeddings

<div class="definition-box" data-title="Constructing position embeddings">

Each position in the input sequence (1st, 2nd, 3rd, etc.) also has a learned embedding vector of length $C = 768$. These position embeddings are stored in a separate $T \times C$ matrix.

</div>

<div class="note-box" data-title="Why positions matter">

Without position information, "cat sat" and "sat cat" would look identical to the model!

Each *row* of this matrix is a position in the input sequence, and each *column* is a dimension in the embedding space.

</div>

<div class="tip-box" data-title="Token vs. position embeddings">

Both matrices have the same shape: $T \times C$. That means that we can add them together!

</div>

---

# Combined embeddings

<p><img class="animation" src="animations/gifs/preparingembeddings.gif" height="500" alt="Animation: preparingembeddings"><img class="still" src="animations/stills/preparingembeddings.png" height="500" alt=""></p>

---

# Combined embeddings

<div class="definition-box" data-title="Token + position = input">

The token and position embedding matrices ($T \times C$ each) are **added together** to obtain a position-dependent embedding for each token.

The token and position embeddings are all part of $\theta$, meaning they are tuned during model training.

</div>

<div class="tip-box" data-title="Why is this useful?">

Now each row tells the model *which* token it's looking at and *where* that token is in the sequence.

</div>

---

# Queries, keys, and values

<div class="definition-box" data-title="Self-attention">

The Transformer computes three vectors for each token: **query**, **key**, and **value**. This is done by multiplying with learned weight matrices:

$$Q = XW_Q \quad K = XW_K \quad V = XW_V$$

The weight matrices $W_Q$, $W_K$, $W_V$ are all part of $\theta$.

</div>

<div class="note-box" data-title="Dimensions">

The $W_Q$, $W_K$, and $W_V$ matrices each have shape $C \times C$. Multiplying the input matrix $X$ ($T \times C$) by these weight matrices results in three new $T \times C$ matrices: $Q$, $K$, and $V$.

</div>

---

# Queries, keys, and values

<p><img class="animation" src="animations/gifs/querykeyvalue.gif" height="500" alt="Animation: querykeyvalue"><img class="still" src="animations/stills/querykeyvalue.png" height="500" alt=""></p>

---

# Queries, keys, and values

<div class="note-box" data-title="First let's start with an analogy">

Imagine you have a database of images with text descriptions:

- **Query:** the user's search text
- **Key:** the text descriptions in your database
- **Value:** the actual images

Only those images (values) whose descriptions (keys) best match the search (query) are returned.

</div>

<div class="tip-box" data-title="Self-attention intuition">

Tokens "query" other tokens to find out which ones they should "pay attention" to. Here, "paying attention" to a token means mixing some of its information into your own representation (your row in the output matrix).

</div>

---

# Many heads are better than one

<div class="definition-box" data-title="Multiple attention heads">

The Transformer splits the Q, K, V matrices into multiple **heads**. With $C = 768$ columns and 12 heads, each head operates on 64 dimensions.

</div>

<div class="note-box" data-title="Why multiple heads?">

Different heads can specialize in different patterns: syntax, co-reference, semantic roles, etc. The model "decides" (i.e., learns from training data) what's useful!

</div>

---

# Splitting into heads

<p><img class="animation" src="animations/gifs/splittingheads.gif" height="500" alt="Animation: splittingheads"><img class="still" src="animations/stills/splittingheads.png" height="500" alt=""></p>

---
<!-- _class: scale-80 -->

# Time to pay attention

<div class="definition-box" data-title="Self-attention">

*Self-attention* is the core idea behind the transformer. We compute an **attention scores** matrix:

$$A = \frac{Q \cdot K^T}{\sqrt{H}}$$

This matrix tells us how much attention each token should pay to every other token.

</div>

<div class="note-box" data-title="Dimensions">

For each head:

- $Q$ is $T \times H$
- $K^T$ is $H \times T$
- $A$ is $T \times T$
- $H$ is the head dimension (e.g., 64)

</div>

<div class="important-box" data-title="Two things to notice">

1. $A$ can be enormous for long sequences (e.g., $2048$ tokens → $2048 \times 2048$ matrix). This is a key computational bottleneck.
2. Notice that the "$V$" matrix isn't used yet; it'll come back soon!

</div>

---

# Computing attention scores

<p><img class="animation" src="animations/gifs/selfattn.gif" height="500" alt="Animation: selfattn"><img class="still" src="animations/stills/selfattn.png" height="500" alt=""></p>

---
<!-- _class: scale-85 -->

# From scores to weights

![width:830px](figs/masking-steps.svg)

<div class="definition-box" data-title="Mask, then softmax">

"Bring" can look back at "robots," but "robots" can't look ahead: that would be cheating! So we set those scores to $-\infty$. The **softmax** turns each row into probabilities, and every $-\infty$ becomes 0:

$$\text{softmax}(z_i) = \frac{e^{z_i}}{\sum_{j} e^{z_j}}$$

</div>

---

# Applying attention

<div class="note-box" data-title="3. Bring back V">

Now we multiply $A$ by the value matrix $V$. $V$ holds the information in each token, and $A$ says *how much* of it to use.

</div>

<div class="example-box" data-title="What does &quot;robots&quot; get?">

$$Y_1(\text{robots}) = 0.47 \cdot V_1(\text{the}) + 0.53 \cdot V_1(\text{robots})$$

Each token's new representation is a weighted sum of the value vectors for that token and the ones before it. For each head, we end up with a new $T \times H$ matrix.

</div>

---

# Applying attention

<p><img class="animation" src="animations/gifs/selfattnpt2.gif" height="500" alt="Animation: selfattnpt2"><img class="still" src="animations/stills/selfattnpt2.png" height="500" alt=""></p>

---

# Try it! Attention by hand

<div class="example-box" data-title="Four words, small numbers">

[Attention, up close](https://contextlab.github.io/llm-course/demos/attention/#arithmetic) computes attention for "the robots will bring," using queries, keys, and values that are small enough to work out in your head.

1. Which word does "bring" attend to the most? Which numbers in $Q$ and $K$ make that happen?
2. Change *one* number so that "bring" looks mostly at "will" instead.
3. Pick "robots" as the asking word, then untick "Hide later words" (the causal mask). Where does its attention go? Why would that be cheating?

</div>

<div class="tip-box" data-title="Now try it with a real model">

The "Real heads" tab shows every attention head in GPT-2 at once. Can you guess what any of them are looking for?

</div>

---
<!-- _class: scale-95 -->

# Merging heads

![width:840px](figs/merging-heads.svg)

<div class="definition-box" data-title="Put the heads side by side">

We **concatenate** the outputs from all of the heads into a single $T \times C$ matrix. Each head noticed something different about the input, and this way we keep all of it.

</div>

<div class="tip-box" data-title="Remember ELIZA?">

ELIZA combined features of the input to come up with a response. Here, each row combines a token with its *context*, and we'll use that to predict the next token.

</div>

---

# Merging heads

<p><img class="animation" src="animations/gifs/selfattnpt3.gif" height="500" alt="Animation: selfattnpt3"><img class="still" src="animations/stills/selfattnpt3.png" height="500" alt=""></p>

---

# Feed forward

<div class="definition-box" data-title="Feed-forward network (FFN)">

A **feed-forward network** processes each token's representation independently using two linear transformations with a non-linear activation in between:

$$\text{FFN}(x) = \text{ReLU}(xW_{nn} + b_1)W_{mm} + b_2$$

The hidden layer expands to $4C = 3072$ dimensions, then projects back to $C = 768$.

</div>

<div class="note-box" data-title="Dimensions">

- $W_{nn}$: $C \times 4C$
- $b_1$: $4C$ (gets replicated for each token; not shown in next animation)
- $W_{mm}$: $4C \times C$
- $b_2$: $C$ (gets replicated for each token; not shown in next animation)

</div>

<div class="tip-box" data-title="Why is this important?">

Attention uses softmax to choose its weights, but what comes out is just a **weighted average** of value vectors. The non-linearity (ReLU) in the FFN allows the model to learn complex, non-linear relationships.

</div>

---

# Feed-forward network

<p><img class="animation" src="animations/gifs/feedfwd.gif" height="500" alt="Animation: feedfwd"><img class="still" src="animations/stills/feedfwd.png" height="500" alt=""></p>

---

# Feed-forward network

<div class="note-box" data-title="Why it matters">

All of the weight matrices in the FFN are part of $\theta$ (i.e., the model parameters), so they're learned during training. Attention *gathers* information from other tokens, and the FFN lets each token *do something* with it.

</div>

<div class="tip-box" data-title="Intuition">

The $4C$ dimensions in the middle give the model more room to work. Then we go back to $C$ so that the output fits into the next part of the model.

</div>

---

# We need to go deeper

<div class="definition-box" data-title="Transformer block">

All of those steps make up a *single* **transformer block**. Each block takes a $T \times C$ matrix as input and outputs a $T \times C$ matrix.

</div>

<div class="tip-box" data-title="Model sizes">

- GPT-2: 12–48 blocks
- GPT-3: 96 blocks
- GPT-4 and later: not public

</div>

---

# Stacking transformer blocks

<p><img class="animation" src="animations/gifs/goingdeeper.gif" height="500" alt="Animation: goingdeeper"><img class="still" src="animations/stills/goingdeeper.png" height="500" alt=""></p>

---

# Making a prediction

<div class="definition-box" data-title="The final step">

Take the last token's output vector ($1 \times C$) and multiply by a $C \times V$ weight matrix, where $V$ is the vocabulary size. Normalize (softmax) to get a probability distribution over all words.

</div>

<div class="example-box" data-title="How does it work?">

In our example, "prosperity" might get a 70% probability, but "suffering" only 20%, and so on. (Across the whole vocabulary, the probabilities add up to 100%.)

So if "prosperity" has the highest probability, the model predicts "the robots will bring **prosperity**"

</div>

<div class="tip-box" data-title="Why use only the last token?">

We only care about predicting the *next* token after the entire input sequence, so we only use the output corresponding to the last token. But we needed to process the entire sequence to get context!

</div>

---

# Making a prediction

<p><img class="animation" src="animations/gifs/prediction.gif" height="400" alt="Animation: prediction"><img class="still" src="animations/stills/prediction.png" height="400" alt=""></p>

<div class="note-box" data-title="Note">

The probabilities in this animation are made up (they add up to more than 100%). Real ones always add up to 100%.

</div>

---

# Text generator go brrr

<p><img class="animation" src="animations/gifs/generatingtext.gif" height="500" alt="Animation: generatingtext"><img class="still" src="animations/stills/generatingtext.png" height="500" alt=""></p>

---

# Autoregressive generation

<div class="definition-box" data-title="How text generation works">

The first token produced is added to the prompt and fed back to produce the second token, which is then fed back to produce the third, and so on.

</div>

<div class="warning-box" data-title="Context limit">

Transformers have a maximum context length (N tokens). As generation continues, we drop the oldest tokens.

</div>

<div class="tip-box" data-title="Impact of context length">

Remember that $A$ matrix? It's $N \times N$, so doubling the context length makes it 4 times as big. That limits how far back the model can "remember": **the model can't see anything from before the start of the context window!**

</div>

<div class="note-box" data-title="Try it!">

Generate text one token at a time in the [GPT playground](https://contextlab.github.io/llm-course/demos/gpt-playground/).

</div>

---
<!-- _class: scale-75 -->

# And...that's it!

<div class="definition-box" data-title="The complete picture">

1. **Tokenize** text to IDs
2. **Embed** tokens + positions
3. **Project** to Q, K, V
4. **Split** into attention heads
5. **Compute** attention scores
6. **Apply** masking and softmax
7. **Multiply** by V for output
8. **Feed forward** with non-linearity
9. **Stack** many blocks
10. **Predict** next token

</div>

<div class="example-box" data-title="See it run">

[Inside a transformer](https://contextlab.github.io/llm-course/demos/transformer/#prediction) follows a sentence through GPT-2, step by step. How would *you* continue "Monday, Tuesday, Wednesday,"? What about "the robots will bring"? Run both. Why is GPT-2 so much less sure about the second one?

</div>

---

# ...Mostly!

<div class="note-box" data-title="Some things we skipped">

To focus on the most important aspects, we skipped:
- **Layer normalization** (stabilizes training)
- **Residual connections** (helps gradient flow)
- **Dropout** (regularization)
- **Training** (how $\theta$ is learned)

See [nanoGPT](https://github.com/karpathy/nanoGPT/blob/master/model.py) for a complete implementation.

</div>

<div class="tip-box" data-title="Find the missing pieces">

[LLM geometry](https://contextlab.github.io/llm-course/demos/llm-geometry/) traces every operation in a real language model. In the diagram for Layer 0, click on "pre-attention norm" and "residual add" to see where the first two items fit in.

</div>

---

# References

<div class="note-box" data-title="Further reading">

[**Vaswani et al. (2017, *arXiv*)**](https://arxiv.org/abs/1706.03762) "Attention Is All You Need." The original transformer paper.

[**The Animated Transformer**](https://prvnsmpth.github.io/animated-transformer/): the visual walkthrough that inspired this lecture.

[**The Illustrated Transformer**](https://jalammar.github.io/illustrated-transformer/): Jay Alammar's detailed visual guide.

[**nanoGPT**](https://github.com/karpathy/nanoGPT): Andrej Karpathy's minimal GPT implementation.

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

Training transformers: where do the parameters ($\theta$) come from?

</div>
