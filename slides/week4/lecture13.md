---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 13: Dimensionality reduction
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will">

1. Understand **why** we need dimensionality reduction for embeddings
2. Know the **matrix factorization** family (PCA, ICA, NMF, etc.)
3. Know the **manifold learning** family (t-SNE, UMAP, MDS, etc.)
4. Know **when to use** each technique
5. Apply **HyperTools** for quick visualization workflows

</div>

<div class="definition-box" data-title="The goal">

Go from $d$ dimensions (e.g., 300+) down to 2 or 3, so that we can *look* at our embeddings, and keep as much of the structure as we can.

</div>

---
<!-- _class: scale-85 -->

# The challenge of high dimensions

<div class="quote-box">

> "To deal with a 14-dimensional space, visualize a 3-D space and say 'fourteen' to yourself very loudly. Everyone does it."
> 
> — Geoffrey Hinton

</div>

<div class="warning-box" data-title="Counterpoint: the curse of dimensionality">

High-dimensional spaces are strange: all points tend to be about equally far apart!

- **Word2Vec / GloVe:** 300 dimensions
- **BERT:** 768 dimensions  
- **GPT-3:** 12,288 dimensions

</div>

---

# Why dimensionality reduction?

<div class="note-box" data-title="Applications">

- **Visualization:** see which words or documents sit near each other
- **Sanity checks:** do the embeddings capture the relationships we expect?
- **Preprocessing:** reduce noise before clustering
- **Interpretation:** understand how words and documents relate to each other

</div>

<div class="tip-box" data-title="Two major families">

1. **Matrix factorization:** linear methods that decompose data into factors
2. **Manifold learning:** non-linear methods that preserve geometric structure

</div>

---
<!-- _class: scale-90 -->

# What is matrix factorization?

<div class="definition-box" data-title="Core idea">

Decompose the data matrix into a product of smaller matrices:

$$\mathbf{Y} \approx \mathbf{W} \mathbf{F}$$

Where:
- $\mathbf{Y}$ is $n \times d$ (observations × features)
- $\mathbf{W}$ is $n \times k$ (observations × components): the **weights**
- $\mathbf{F}$ is $k \times d$ (components × features): the **factors**

</div>

<div class="note-box" data-title="Matrix factorization comes in many flavors!">

- **PCA:** maximize variance, orthogonal factors
- **ICA:** maximize statistical independence
- **Factor Analysis:** model latent variables with noise
- **NMF:** non-negative constraints (interpretable parts)
- **Dictionary Learning:** sparse, overcomplete representations
- **Topographic Factor Analysis:** spatially organized factors
</div>

---

# PCA: Principal Component Analysis

<div class="note-box" data-title="Further reading">

[**Pearson (1901, *Philosophical Magazine*)**](https://www.tandfonline.com/doi/abs/10.1080/14786440109462720) On lines and planes of closest fit to systems of points in space.

</div>

<div class="definition-box" data-title="The classic linear method">

Finds directions of **maximum variance** and projects data onto these orthogonal "principal components."

</div>

<div class="example-box" data-title="Properties">

- **Linear transformation:** keeps the directions of greatest spread, so global structure is only partly preserved
- **Deterministic:** same result every time (for some implementations)
- **Fast:** efficient computation via SVD
- **Interpretable:** PCs ranked by variance explained

</div>

<div class="tip-box" data-title="When to use PCA">

When you want a quick first look, when you're preparing data for another method, or when you need the answer fast.

</div>

---
<!-- _class: scale-90 -->

# PCA: 20 Newsgroups visualization

![width:900px](figures/pca_visualization.png)

<div class="example-box" data-title="What do you see?">

Each dot is a message (there are about 7,000). PCA finds the broadest differences: sports, computers, and everything else. Within those, the categories pile up. It only captures **linear** relationships, but it takes well under a second!

</div>

---

# Matrix factorization methods compared

![width:1100px](figures/matrix_factorization_grid.png)

<div class="note-box" data-title="Same documents, different goals">

PCA maximizes variance, ICA maximizes independence, and NMF only allows positive numbers. Which one you want depends on your data and on what you'd like the factors to mean.

</div>

---

# t-SNE: t-Distributed Stochastic Neighbor Embedding

<div class="note-box" data-title="Further reading">

[**van der Maaten & Hinton (2008, *JMLR*)**](https://www.jmlr.org/papers/volume9/vandermaaten08a/vandermaaten08a.pdf) Visualizing data using t-SNE.

</div>

<div class="definition-box" data-title="Non-linear visualization">

Models similarity as probability distributions. Tries to preserve **local structure**: many (not all!) neighbors stay neighbors.

</div>

<div class="warning-box" data-title="Caveats">

- **Slow:** O(N²) complexity (O(N log N) with the Barnes-Hut approximation)
- **Can be non-deterministic:** different random starts give different layouts
- **Cluster sizes are arbitrary:** "bigger" doesn't mean "more variance"
- **Distances between clusters are meaningless**

[See for yourself](https://contextlab.github.io/llm-course/demos/embeddings/?data=balls&method=tsne&dims=2): one of these balls is 4 times as wide as the others, and one is 5 times as far away!

</div>

---
<!-- _class: scale-90 -->

# t-SNE: 20 Newsgroups visualization

![width:900px](figures/tsne_visualization.png)

<div class="example-box" data-title="What do you see?">

Now most categories have their own clumps, although the middle is still a jumble. The **perplexity** setting (here, 30) controls how many neighbors each document "cares about."

</div>

---

# UMAP: Uniform Manifold Approximation & Projection

<div class="note-box" data-title="Further reading">

[**McInnes et al. (2018, *arXiv*)**](https://arxiv.org/abs/1802.03426) UMAP: Uniform Manifold Approximation and Projection.

</div>

<div class="definition-box" data-title="A newer alternative to t-SNE">

UMAP borrows ideas from topology. It preserves **local** structure, and *aims* to preserve more **global** structure too.

</div>

<div class="tip-box" data-title="Key advantages">

- **Fast:** O(N log N) complexity
- **Scalable:** handles millions of points
- **Out-of-sample:** can place new points without refitting
- **Global structure:** related clusters often (not always!) end up near each other

</div>

---
<!-- _class: scale-90 -->

# UMAP: 20 Newsgroups visualization

![width:900px](figures/umap_visualization.png)

<div class="example-box" data-title="What do you see?">

We get clumps again, and related categories (graphics and windows, baseball and hockey) are neighbors. UMAP is also much faster than t-SNE on large datasets. (A few far-away outliers are cropped out.)

</div>

---

# Manifold learning: the big picture

<div class="definition-box" data-title="Core idea">

Assume that the data lie on a **manifold** (a curved surface) with fewer dimensions. Find that surface and "unfold" it.

</div>

<div class="example-box" data-title="Example methods">

- **MDS:** preserve pairwise distances
- **Isomap:** geodesic distances on manifold
- **Spectral Embedding:** graph Laplacian eigenvectors
- **t-SNE:** probability-based local structure
- **UMAP:** topological structure preservation

</div>

<div class="tip-box" data-title="What's the catch?">

These methods can find **non-linear** structure that matrix factorization misses. But they can be slow and hard to interpret, and they'll happily find "structure" in noise.

</div>

---
<!-- _class: scale-90 -->

# Manifold learning methods compared

![width:840px](figures/manifold_learning_grid.png)

<div class="note-box" data-title="What does each one try to keep?">

MDS keeps all of the distances, Isomap keeps distances *along the surface*, and spectral embedding keeps connections. t-SNE and UMAP mostly keep neighbors.

</div>

---

# Visualization best practices

<div class="note-box" data-title="Preparation">

- **Standardize:** use `StandardScaler` for PCA
- **Sample:** for very large datasets, subsample or use PCA first
- **Iterate:** try multiple hyperparameters

</div>

<div class="tip-box" data-title="Presentation">

- **Color intelligently:** by semantic category, cluster, or feature
- **Interactive:** use Plotly, datamapplot, or Bokeh for hover tooltips
- **Annotate selectively:** label representative points, not every one

</div>

<div class="warning-box" data-title="What you CANNOT conclude">

- Exact distances or true high-D geometry
- Quantitative relationships between distant clusters  
- Absolute cluster sizes (especially in t-SNE)
- That clusters are real: [here is t-SNE on pure noise](https://contextlab.github.io/llm-course/demos/embeddings/?data=noise&method=tsne&dims=2&perplexity=2)

</div>

---
<!-- _class: scale-80 -->

# HyperTools: quick visualization workflows

<div class="note-box" data-title="What is HyperTools?">

A Python toolbox for **dimensionality reduction-based visual exploration** of high-dimensional data. Reduce, align, and plot in a single function call.

[**GitHub**](https://github.com/ContextLab/hypertools) | [**Documentation**](https://hypertools.readthedocs.io/) | [**Paper**](https://www.jmlr.org/papers/v18/17-434.html)

</div>

<div style="text-align: center;">

<img src="https://github.com/ContextLab/hypertools/raw/master/images/hypertools.gif" width="600" style="border: 3px solid #888; border-radius: 4px;">

</div>

---
<!-- _class: scale-70 -->

# HyperTools: Python example

<div class="example-box" data-title="Example">

```python
import hypertools as hyp

# Load sample high-dimensional data
data = hyp.load('weights').get_data()

# All-in-one: reduce, align, and plot
hyp.plot(data, reduce='UMAP', align='hyper', ndims=3)

# Or use functions individually
reduced = hyp.reduce(data, reduce='PCA', ndims=10)
aligned = hyp.align(data, align='hyper')
hyp.plot(aligned, fmt='o')
```

</div>

<div class="tip-box" data-title="Key functions">

- `hyp.plot()`: reduce the data and plot them
- `hyp.reduce()`: reduce dimensions (PCA, UMAP, t-SNE, etc.)
- `hyp.align()`: line up multiple datasets (Procrustes, hyperalignment)

</div>

---

# Summary

<div class="note-box" data-title="What we learned">

1. **Curse of dimensionality:** high-dimensional spaces are strange, and we can't look at them directly
2. **Matrix factorization** ($\mathbf{Y} \approx \mathbf{W}\mathbf{F}$): PCA, ICA, NMF, Factor Analysis
3. **Manifold learning** (for non-linear structure): MDS, Isomap, t-SNE, UMAP
4. **UMAP:** fast, and keeps local structure (and some global structure). A good default.
5. **HyperTools:** reduce, align, and plot in one line

</div>

<div class="tip-box" data-title="Try it yourself!">

[Companion Notebook](https://colab.research.google.com/github/ContextLab/llm-course/blob/main/slides/week4/xhour_dimred_demo.ipynb): interactive demo with BERTopic and datamapplot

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

<div class="tip-box" data-title="Up next">

Cognitive models of semantic representation: how do *humans* represent meaning?

</div>
