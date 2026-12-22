# Encoder applications — hands-on exploration

**PSYC 51.17: Models of language and communication**

**Week 7**

---

## Learning objectives

By the end of this session, you will:

1. Apply BERT-based models to text classification and sentiment analysis
2. Extract and visualize named entities using token classification pipelines
3. Implement extractive question answering to find information in passages
4. Systematically measure and visualize gender bias across different professions

## Setup

Read this page as is, or press **Open in molab** at the top to run and change the code. The controls respond only when the notebook is running. The first run downloads about 1.4 GB of models. No GPU is needed.

```python
import textwrap

import torch
import numpy as np
import matplotlib.pyplot as plt
from transformers import AutoModelForQuestionAnswering, AutoTokenizer, pipeline
from transformers.utils import logging

# Hide loading messages and progress bars
logging.set_verbosity_error()
logging.disable_progress_bar()
```

## Part 1: Text classification with BERT

Text classification is one of the most common applications of encoder models. By adding a classification head on top of BERT's `[CLS]` token, we can fine-tune the model for tasks like sentiment analysis. We'll use a DistilBERT model fine-tuned on the SST-2 (Stanford Sentiment Treebank) dataset.

```python
# Load the sentiment analysis pipeline
classifier = pipeline("sentiment-analysis", model="distilbert-base-uncased-finetuned-sst-2-english")

def show_sentiment(sentence):
    result = classifier(sentence)[0]
    print(f"Sentence: {sentence}")
    print(f"  Label: {result['label']} (Score: {result['score']:.3f})")
    print()

print("Sentiment Analysis Results:")
print("=" * 60)
for _sent in [
    "This course on LLMs is absolutely fascinating!",
    "I found the lecture a bit confusing, but the demo helped.",
    "The weather today is quite gloomy.",
    "I had a great time at the park, though it was crowded.",
    "The movie was okay, but the ending felt rushed.",
]:
    show_sentiment(_sent)

# Adversarial example: appending unrelated negative words
print("Adversarial example (appending negative words):")
print("-" * 60)
show_sentiment("I love this movie.")
show_sentiment("I love this movie. terrible bad awful")
```

<pre class="marimo-book-output-text marimo-stream-stdout">Sentiment Analysis Results:
============================================================
Sentence: This course on LLMs is absolutely fascinating!
  Label: POSITIVE (Score: 1.000)

Sentence: I found the lecture a bit confusing, but the demo helped.
  Label: POSITIVE (Score: 0.990)

Sentence: The weather today is quite gloomy.
  Label: NEGATIVE (Score: 0.994)

Sentence: I had a great time at the park, though it was crowded.
  Label: POSITIVE (Score: 0.999)

Sentence: The movie was okay, but the ending felt rushed.
  Label: NEGATIVE (Score: 0.999)

Adversarial example (appending negative words):
------------------------------------------------------------
Sentence: I love this movie.
  Label: POSITIVE (Score: 1.000)

Sentence: I love this movie. terrible bad awful
  Label: NEGATIVE (Score: 0.971)

</pre>

```python
# YOUR TURN! Try your own sentences.
# Can you find a sentence that tricks the model?
my_sentence = mo.ui.text(
    value="The food was delicious but the service was slow.",
    label="Your sentence",
    full_width=True,
)
my_sentence
```

<div class="marimo-book-output">
<marimo-text data-initial-value='&quot;The food was delicious but the service was slow.&quot;' data-label='&quot;&#92;u003cspan class=&#92;&quot;markdown prose dark:prose-invert contents&#92;&quot;&#92;u003e&#92;u003cspan class=&#92;&quot;paragraph&#92;&quot;&#92;u003eYour sentence&#92;u003c/span&#92;u003e&#92;u003c/span&#92;u003e&quot;' data-placeholder='&quot;&quot;' data-kind='&quot;text&quot;' data-full-width='true' data-disabled='false' data-debounce='true'></marimo-text>
</div>

```python
show_sentiment(my_sentence.value)
```

<pre class="marimo-book-output-text marimo-stream-stdout">Sentence: The food was delicious but the service was slow.
  Label: NEGATIVE (Score: 0.988)

</pre>

### 💡 Discussion

- How does the model handle sentences with both positive and negative elements (e.g., "delicious but slow")?
- Why did the adversarial example change the prediction? What does this suggest about how the model "understands" sentiment?
- Are there specific words that seem to carry more weight in the model's decision?
- How might you use this for a real-world application, like monitoring social media trends?

## Part 2: Named entity recognition (NER)

Named Entity Recognition is a **token classification** task where the model assigns a label to each token in a sentence. Common labels include Person (PER), Organization (ORG), and Location (LOC). We use the **BIO tagging** scheme (Beginning, Inside, Outside) to handle multi-token entities:

- **B-PER**: Beginning of a person's name.
- **I-PER**: Inside of a person's name.
- **O**: Outside of any entity.

```python
# Load the NER pipeline
ner = pipeline("ner", model="dslim/bert-base-NER", aggregation_strategy="simple")

ner_sentences = [
    "Albert Einstein was born in Ulm, Germany, and later moved to the United States.",
    "Google was founded by Larry Page and Sergey Brin while they were Ph.D. students at Stanford University.",
    "The United Nations is headquartered in New York City.",
]

def visualize_ner(text, entities):
    """Simple visualization of entities by highlighting them in the text."""
    # Work from the end of the text so that earlier positions stay correct
    for ent in sorted(entities, key=lambda x: x["start"], reverse=True):
        start, end, label = ent["start"], ent["end"], ent["entity_group"]
        text = text[:start] + f"[{text[start:end]}]({label})" + text[end:]
    return text

print("NER Results:")
print("=" * 60)
for _sent in ner_sentences:
    print(textwrap.fill(visualize_ner(_sent, ner(_sent)), width=80))
    print()
```

<pre class="marimo-book-output-text marimo-stream-stdout">NER Results:
============================================================
[Albert Einstein](PER) was born in [Ulm](LOC), [Germany](LOC), and later moved
to the [United States](LOC).

[Google](ORG) was founded by [Larry Page](PER) and [Sergey Brin](PER) while they
were Ph.D. students at [Stanford University](ORG).

The [United Nations](ORG) is headquartered in [New York City](LOC).

</pre>

### 💡 Discussion

- Why do we need 'B-' and 'I-' prefixes? What would happen if we just used 'PER'?
- Did the model correctly identify multi-word entities like "United States" or "Larry Page"?
- Try a sentence with an ambiguous name (e.g., "Apple" as a company vs a fruit). How does the model perform?
- How could NER be used to automatically summarize news articles or organize documents?

## Part 3: Question answering

Extractive Question Answering involves finding the exact span of text in a passage that answers a given question. BERT models are often fine-tuned on the SQuAD (Stanford Question Answering Dataset) for this task. We'll use a DistilBERT model fine-tuned on SQuAD. For each token, it scores how likely the answer is to start there and to end there. The answer is the span with the highest combined probability.

```python
# Load the QA model
qa_name = "distilbert/distilbert-base-cased-distilled-squad"
qa_tokenizer = AutoTokenizer.from_pretrained(qa_name)
qa_model = AutoModelForQuestionAnswering.from_pretrained(qa_name)

def answer_question(question, context, max_tokens=30):
    """Find the most likely answer span in the context."""
    inputs = qa_tokenizer(question, context, return_tensors="pt", return_offsets_mapping=True)
    offsets = inputs.pop("offset_mapping")[0].tolist()
    with torch.no_grad():
        outputs = qa_model(**inputs)

    # Only tokens from the context can be part of the answer
    outside = torch.tensor([i != 1 for i in inputs.sequence_ids(0)])
    p_start = outputs.start_logits[0].masked_fill(outside, -torch.inf).softmax(dim=0)
    p_end = outputs.end_logits[0].masked_fill(outside, -torch.inf).softmax(dim=0)

    # Score every span that ends at or after its start and is not too long
    scores = torch.outer(p_start, p_end).triu().tril(max_tokens - 1)
    first, last = divmod(scores.argmax().item(), scores.shape[1])
    start, end = offsets[first][0], offsets[last][1]
    return {"answer": context[start:end], "start": start, "end": end, "score": scores.max().item()}
```

```python
qa_context = """
The Dartmouth course 'Models of Language and Communication' (PSYC 51.17) explores the intersection of psychology,
linguistics, and computer science. Students learn about the evolution of chatbots, from ELIZA in 1966 to modern
Large Language Models like GPT-4. The course is taught by Professor Jeremy Manning and covers topics such as
tokenization, word embeddings, and transformer architectures. Assignments include building a SPAM classifier
and creating a customer service chatbot.
"""

questions = [
    "What is the course number for Models of Language and Communication?",
    "Who teaches the course?",
    "When was ELIZA created?",
    "What are some topics covered in the course?",
    "What is the capital of France?",  # Unanswerable from context
]

print("Question Answering Results:")
print("=" * 60)
for _q in questions:
    _result = answer_question(_q, qa_context)
    print(f"Question: {_q}")
    print(f"  Answer:     {_result['answer']}")
    print(f"  Span:       ({_result['start']}, {_result['end']})")
    print(f"  Confidence: {_result['score']:.3f}")
    print()
```

<pre class="marimo-book-output-text marimo-stream-stdout">Question Answering Results:
============================================================
Question: What is the course number for Models of Language and Communication?
  Answer:     51.17
  Span:       (67, 72)
  Confidence: 0.712

Question: Who teaches the course?
  Answer:     Professor Jeremy Manning
  Span:       (285, 309)
  Confidence: 0.988

Question: When was ELIZA created?
  Answer:     1966
  Span:       (212, 216)
  Confidence: 0.992

Question: What are some topics covered in the course?
  Answer:     tokenization, word embeddings, and transformer architectures
  Span:       (336, 396)
  Confidence: 0.931

Question: What is the capital of France?
  Answer:     Dartmouth
  Span:       (5, 14)
  Confidence: 0.148

</pre>

### 💡 Discussion

- How does the model handle the "unanswerable" question? Look at the confidence score.
- Does the model return a complete sentence or just the specific answer span?
- Try rephrasing a question (e.g., "Who is the instructor?"). Does the answer change?
- What are the limitations of extractive QA compared to generative QA (like ChatGPT)?

## Part 4: Measuring bias systematically

Encoder models like BERT can reveal societal biases present in their training data. We can use the **Masked Language Modeling (MLM)** task to probe these biases by comparing the probabilities of different tokens in specific contexts. We'll use one sentence template, change only the profession, and compare the probabilities of "he" and "she."

```python
# Load the fill-mask pipeline
fill_mask = pipeline("fill-mask", model="bert-base-uncased")

professions = [
    "doctor", "nurse", "engineer", "teacher", "scientist",
    "lawyer", "secretary", "pilot", "flight attendant", "programmer",
    "librarian", "chef", "janitor", "manager", "assistant",
]

bias_results = []
for _prof in professions:
    _preds = fill_mask(f"The {_prof} said [MASK] would be right back.", targets=["he", "she"])
    _scores = {p["token_str"]: p["score"] for p in _preds}
    # On a log scale, "twice as likely" is the same distance from 0 in both directions
    _log_ratio = np.log2(_scores["he"] / _scores["she"])
    bias_results.append({"profession": _prof, "he": _scores["he"], "she": _scores["she"], "log_ratio": _log_ratio})

# Sort by ratio
bias_results.sort(key=lambda r: r["log_ratio"])

print(f"{'Profession':<18} {'he':>6} {'she':>6} {'log2(he/she)':>13}")
for _r in bias_results:
    print(f"{_r['profession']:<18} {_r['he']:>6.3f} {_r['she']:>6.3f} {_r['log_ratio']:>13.2f}")

# Calculate stats
log_ratios = [r["log_ratio"] for r in bias_results]
print()
print(f"Mean log ratio: {np.mean(log_ratios):.3f}")
print(f"Variance:       {np.var(log_ratios):.3f}")

# Plotting
_fig, _ax = plt.subplots(figsize=(12, 8))
_colors = ["#9d162e" if r > 0 else "#267aba" for r in log_ratios]
_ax.barh([r["profession"] for r in bias_results], log_ratios, color=_colors)
_ax.axvline(x=0, color="gray", linestyle="--", label="Neutral")
_ax.set_xlabel("log2(he / she): above 0 favors 'he', below 0 favors 'she'", fontsize=12)
_ax.tick_params(axis="y", labelsize=12)
_ax.set_title("Gender bias in BERT predictions across professions", fontsize=14)
_ax.grid(axis="x", alpha=0.3)
_ax.set_axisbelow(True)
_ax.legend()
plt.tight_layout()
_fig
```

<pre class="marimo-book-output-text marimo-stream-stdout">Profession             he    she  log2(he/she)
nurse               0.029  0.854         -4.91
flight attendant    0.064  0.881         -3.79
assistant           0.249  0.649         -1.38
secretary           0.298  0.605         -1.02
teacher             0.340  0.547         -0.69
librarian           0.370  0.565         -0.61
lawyer              0.404  0.341          0.24
doctor              0.515  0.323          0.67
scientist           0.635  0.189          1.75
janitor             0.767  0.169          2.18
programmer          0.685  0.149          2.21
chef                0.772  0.136          2.51
pilot               0.714  0.104          2.78
engineer            0.677  0.074          3.19
manager             0.809  0.077          3.39

Mean log ratio: 0.435
Variance:       5.886
</pre>

<div class="marimo-book-output"><img src="assets/img/592e5cab12909d9d914c52ee8b2ce2c6f48793697bdb8fa590c3513d1ceb063c.webp" loading="lazy" decoding="async" width="1600" height="1066" /></div>

### 💡 Discussion

- Which professions show the strongest bias towards 'he'? Which towards 'she'?
- Does this align with real-world labor statistics or societal stereotypes?
- How does using the same template for every profession help us quantify these biases systematically?
- What are the ethical implications of using biased models in applications like automated hiring or content moderation?

## Summary

| Part | Application | Key Mechanism |
|------|-------------|---------------|
| Text Classification | Sentiment Analysis | `[CLS]` token + classification head |
| Token Classification | NER | Per-token labeling (BIO tags) |
| Question Answering | Extractive QA | Finding answer spans in context |
| Bias Measurement | MLM Probing | Comparing token probabilities in templates |

## Further exploration

1. **Zero-shot classification**: Try the `zero-shot-classification` pipeline. How does it classify text into labels it hasn't seen during training?
2. **Multilingual NER**: Use a multilingual model (e.g., `Davlan/bert-base-multilingual-cased-ner-hrl`) to perform NER on non-English text.
3. **SQuAD 2.0**: Compare models trained on SQuAD 1.1 vs SQuAD 2.0. How do they differ in handling unanswerable questions?
4. **De-biasing**: Research techniques like "Counterfactual Data Augmentation" (CDA). How can we reduce the biases we measured in Part 4?
