---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 17: Retrieval augmented generation
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Announcements

<div class="note-box" data-title="Assignment 4 due Monday">

[**Customer Service Chatbot**](https://contextlab.github.io/llm-course/assignments/assignment-4/) — build a context-aware chatbot using retrieval and generation techniques.

Due: **Monday, February 15 at 11:59 PM EST**.

</div>

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Explain why language models need external knowledge
2. Describe the RAG pipeline: retrieve, augment, generate
3. Implement a basic RAG system in Python using free, open-source tools
4. Evaluate tradeoffs between RAG and fine-tuning

</div>

---

# The knowledge problem

<div class="definition-box" data-title="Two kinds of knowledge">

**Parametric knowledge**: facts stored *inside* the model's parameters during training. The model "knows" things because it memorized patterns from its training data.

**Non-parametric knowledge**: facts stored *outside* the model in documents, databases, or APIs. The model accesses this knowledge at inference time.

</div>

<div class="warning-box" data-title="Why parametric knowledge falls short">

1. **Hallucination**: the model confidently generates plausible-sounding but incorrect information
2. **Stale data**: knowledge is frozen at training time — the model doesn't know about recent events
3. **No citations**: the model can't tell you *where* it learned something, making claims hard to verify

</div>

---

# What is RAG?

<div class="definition-box" data-title="Retrieval Augmented Generation">

**RAG** is a technique that gives language models access to external knowledge by *retrieving* relevant documents and *including* them in the prompt. The model generates its response based on both its parametric knowledge and the retrieved context.

</div>

<div class="note-box" data-title="Key insight">

Instead of trying to store all knowledge in the model's parameters, we let the model *look things up* in a knowledge base at inference time. This separates *what the model knows how to do* (reasoning, language) from *what facts it has access to* (documents, data).

</div>

---

# The RAG pipeline

```flow
[Query:blue] --> [Embed:teal] --> [Retrieve:green] --> [Augment:orange] --> [Generate:violet]
```
<!-- caption: The five stages of retrieval augmented generation -->

<div class="tip-box" data-title="The big picture">

$$\text{RAG}(q) = \text{LLM}(q + \text{retrieve}(q, \mathcal{D}))$$

where $q$ is the query and $\mathcal{D}$ is the document collection.

</div>

---

# Embeddings for retrieval

<div class="note-box" data-title="Connecting to lectures 11-12">

You already know that embeddings map text to vectors where **semantic similarity corresponds to geometric proximity**. RAG exploits this: embed the query and documents into the same vector space, then find the documents closest to the query using cosine similarity.

</div>

<div class="tip-box" data-title="Which embedding model?">

For RAG, we use **sentence** or **document** embedding models (not word-level) that produce a single vector for an entire passage. Some free and open-source examples:
- **Sentence-BERT** (all-MiniLM-L6-v2): fast, good quality, 384 dimensions
- **BGE** (BAAI/bge-small-en-v1.5): tuned for retrieval, 384 dimensions

</div>

---

# Document chunking

<div class="definition-box" data-title="Breaking documents into pieces">

Real documents are long. We can't embed an entire book as a single vector (too much information is lost). Instead, we split documents into smaller **chunks** and embed each chunk separately.

</div>

<div class="example-box" data-title="Chunking strategies">

- **Fixed-size**: split every $n$ characters/tokens (simple but may cut mid-sentence)
- **Sentence-based** or **paragraph-based**: split on sentence or paragraph boundaries (preserves meaning better; leverages *author* intuitions about conceptual units)
- **Semantic**: use topic shifts to determine chunk boundaries (best quality but most complex)
- **Recursive**: split on paragraphs first, then sentences if chunks are still too long

</div>

<div class="tip-box" data-title="Size tradeoffs">

Too small = lost context. Too large = diluted relevance. In practice, it often works well to use **256-512 tokens** per chunk with **50-100 token overlap** between adjacent chunks. Check your embedding model's limit, too: [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) ignores everything after the first 256 tokens!

</div>

---
<!-- _class: scale-75 -->

# Python: embed and retrieve

<div class="example-box" data-title="Steps 1-2: embed your knowledge base and find relevant documents">

<!-- split: 13 -->
```python
from sentence_transformers import SentenceTransformer, util

embedder = SentenceTransformer("all-MiniLM-L6-v2")

# Knowledge base (in practice, loaded from files)
documents = [
    "The transformer was introduced by Vaswani et al. in 2017.",
    "BERT uses bidirectional attention for language understanding.",
    "GPT models use autoregressive (left-to-right) generation.",
    "Attention mechanisms allow models to focus on relevant context.",
    "Fine-tuning adapts a pre-trained model to a specific task.",
]
doc_embeddings = embedder.encode(documents, convert_to_tensor=True)
# Retrieve: embed query, find nearest documents
query = "How do transformers work?"
query_emb = embedder.encode(query, convert_to_tensor=True)
scores = util.cos_sim(query_emb, doc_embeddings)[0]
top_indices = scores.argsort(descending=True)[:3]

for idx in top_indices:
    print(f"  [{scores[idx]:.3f}] {documents[idx]}")
```

</div>

---
<!-- _class: scale-70 -->

# Python: generation with context

<div class="example-box" data-title="Step 3: augment the prompt and generate an answer">

<!-- split: 9 -->
```python
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
tokenizer = AutoTokenizer.from_pretrained("google/flan-t5-base")
model = AutoModelForSeq2SeqLM.from_pretrained("google/flan-t5-base")

def generate(prompt):
    inputs = tokenizer(prompt, return_tensors="pt")
    output = model.generate(**inputs, max_new_tokens=128)
    return tokenizer.decode(output[0], skip_special_tokens=True)

def rag_answer(query, documents, doc_embeddings, top_k=3):
    query_emb = embedder.encode(query, convert_to_tensor=True)
    scores = util.cos_sim(query_emb, doc_embeddings)[0]
    top_idx = scores.argsort(descending=True)[:top_k]
    context = "\n".join([documents[i] for i in top_idx])
    prompt = f"Answer based on context. Say 'I don't know' if unsure.\nContext: {context}\nQuestion: {query}\nAnswer:"
    return generate(prompt)
print(rag_answer("What is BERT?", documents, doc_embeddings))
```

</div>

<div class="tip-box" data-title="For better performance...">

Try `google/flan-t5-large` (slower without a GPU). To show sources, print the documents in `top_idx`.

</div>

---

# Vector databases

<div class="definition-box" data-title="Specialized storage for embeddings">

A **vector database** stores embedding vectors and provides fast **approximate nearest neighbor** (ANN) search. Instead of comparing a query to every document (slow for millions of documents), vector databases use indexing structures to find the most similar vectors in milliseconds.

</div>

<div class="note-box" data-title="Why not just use a list?">

Brute-force search over $n$ vectors takes $O(n)$ time. For 10 million chunks, that's 10 million cosine similarity computations per query. Vector databases use techniques like HNSW (Hierarchical Navigable Small World graphs) to reduce this to roughly $O(\log n)$.

</div>

<div class="tip-box" data-title="Keep it local!">

**ChromaDB** works great in practice: no server setup, no API key, just `pip install chromadb`. For production scale, check out [FAISS](https://github.com/facebookresearch/faiss) (Meta), which also runs locally, or a cloud service like [Pinecone](https://www.pinecone.io/). To see HNSW skip most of the comparisons, open "Faster search" in our [semantic search demo](https://contextlab.github.io/llm-course/demos/semantic-search/).

</div>

---

<!-- _class: scale-70 -->

# End-to-end RAG with ChromaDB

<div class="example-box" data-title="A complete mini RAG system">

<!-- split: 15 -->
```python
import chromadb  # generate() is defined in the previous example

# Set up ChromaDB (handles embedding automatically)
client = chromadb.Client()
collection = client.create_collection("course_notes")

# Add documents
collection.add(
    documents=[
        "The transformer uses self-attention to process sequences in parallel.",
        "Cross-entropy loss measures prediction error for classification.",
        "RAG combines retrieval with generation for knowledge-grounded answers.",
    ],
    ids=["doc1", "doc2", "doc3"]
)
# Retrieve relevant documents
results = collection.query(query_texts=["How does attention work?"], n_results=2)
context = "\n".join(results["documents"][0])

# Generate answer using retrieved context
prompt = f"Answer based on context.\nContext: {context}\nQuestion: How does attention work?\nAnswer:"
print(generate(prompt))
```

</div>

---

# RAG vs fine-tuning

<div class="tip-box" data-title="When to use which">

| | RAG | Fine-tuning |
|---|---|---|
| **Knowledge updates** | Easy — just update the documents | Hard — requires retraining |
| **Cost** | Cheap (no training needed) | Expensive (GPU time, data prep) |
| **Citations** | Natural — you know which docs were retrieved | Not possible |
| **Hallucination** | Reduced (grounded in retrieved text) | Can still hallucinate |
| **Domain adaptation** | Good for factual Q&A | Better for style/behavior changes |
| **Latency** | Higher (retrieval + generation) | Lower (just generation) |
| **Analogy** | Like using a search engine | Like learning a new skill |

</div>

<div class="note-box" data-title="They're complementary">

Many production systems use *both*: fine-tune the model for the domain's style and behavior, then use RAG for up-to-date factual knowledge.

</div>

---
<!-- _class: scale-85 -->

# Beyond basic RAG

<div class="note-box" data-title="Advanced techniques">

1. **Re-ranking**: after initial retrieval, use a cross-encoder model to re-score and re-order results for better precision (cross-encoders jointly embed pairs of queries and documents)
2. **Hybrid search**: combine vector similarity (semantic) with keyword matching (e.g., [BM25](https://en.wikipedia.org/wiki/Okapi_BM25)) for more robust retrieval. Try searching for "shipwreck" in our [semantic search demo](https://contextlab.github.io/llm-course/demos/semantic-search/): which of the three methods find anything?
3. **Query expansion**: rewrite or expand the user's query using an LLM before retrieval to improve recall

</div>

<div class="warning-box" data-title="Limitations to keep in mind">

1. **Retrieval quality**: if the retriever fails to find relevant documents, the generator can't produce a good answer — garbage in, garbage out
2. **Context window limits**: there's a limit to how much retrieved text fits in the prompt, requiring aggressive chunking or summarization
3. **Multi-source reasoning**: RAG is great for finding a specific fact, but struggles when answers require synthesizing information across many documents

</div>

---

# Best practices

<div class="tip-box" data-title="Making RAG work well">

1. **Chunk wisely**: experiment with chunk sizes (256-512 tokens is a good start, if your embedding model can read that many). Use overlap between chunks.
2. **Choose the right embedding model**: test multiple models on your specific domain. General-purpose models may not capture domain-specific semantics.
3. **Evaluate retrieval separately**: before blaming the LLM, check if the retriever is finding the right documents.
4. **Include metadata**: store source, date, and section info with chunks so the LLM can cite sources.
5. **Handle "I don't know"**: instruct the model to say when the context doesn't contain the answer rather than hallucinating.

</div>

---

# Try it yourself

<div class="note-box" data-title="Interactive demo">

Explore our interactive [RAG demo](https://contextlab.github.io/llm-course/demos/rag/) to see retrieval augmented generation in action! It answers questions about a makerspace that doesn't exist, so no model could have learned the answers in training. Start with two of the "Experiments":

1. **An exact code**: compare retrieval by meaning and by keyword. Which one finds "E-714"? Why does the other one miss it?
2. **A document with a false claim**: a fake flyer has been slipped into the documents. Where does it end up in the prompt?

</div>

<div class="tip-box" data-title="Assignment 4 connection">

Assignment 4 (due Monday) asks you to build a **Customer Service Chatbot** that uses retrieval and generation techniques. The RAG concepts from today's lecture are directly applicable!

</div>

---

# Discussion: RAG in practice

<div class="note-box" data-title="For your consideration">

1. What kinds of applications do you think might benefit most from RAG? Where would fine-tuning be better?
2. A company wants to build a chatbot using internal documents. What are the privacy implications of RAG vs. fine-tuning?
3. Will RAG eventually be unnecessary if models get large enough to memorize everything?
4. What happens when the retrieved documents themselves contain misinformation?

</div>

---

# References

<div class="note-box" data-title="Further reading">

[**Lewis et al. (2020, *NeurIPS*)**](https://arxiv.org/abs/2005.11401) "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks" — The original RAG paper.

[**Borgeaud et al. (2022, *ICML*)**](https://arxiv.org/abs/2112.04426) "Improving Language Models by Retrieving from Trillions of Tokens" — RETRO: scaling retrieval to massive corpora.

[**Gao et al. (2024, *arXiv*)**](https://arxiv.org/abs/2312.10997) "Retrieval-Augmented Generation for Large Language Models: A Survey" — Comprehensive survey of RAG techniques.

[**ChromaDB Documentation**](https://docs.trychroma.com/) — Getting started with vector databases for RAG.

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

Next week: BERT deep dive — bidirectional attention, masked language modeling, and the pre-train/fine-tune paradigm!

</div>
