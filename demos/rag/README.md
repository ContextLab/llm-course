# Retrieval augmented generation (RAG)

Follows one question through the five steps of Lecture 17: query, embed, retrieve, augment, generate. Everything runs in the browser.

- **Documents:** a handbook for an invented makerspace (so no model can know the answers), 60 Wikipedia articles, or the student's own text (.txt, .md, .json, up to 20,000 words).
- **Chunking:** fixed size with overlap, whole sentences, or paragraphs. The chunks of every document can be seen.
- **Retrieval:** by meaning (all-MiniLM-L6-v2, cosine similarity), by keyword (BM25), or hybrid (reciprocal rank fusion), side by side.
- **Prompt:** shown exactly as the model receives it. The instruction can be edited.
- **Answers:** with and without retrieval. Each sentence of the answer is matched with the passage sentence that shares the most words, and words found in no passage are listed.
- **Experiments:** seven set-ups, most of them failures: chunks that are too small, no answer in the documents, a misread passage, a false document, and a document with an instruction for the model (prompt injection).

## Downloads

| What | When | Size |
|-|-|-|
| Built-in documents and questions, with stored vectors | page load | under 1 MB |
| all-MiniLM-L6-v2, 8-bit, on the CPU | a new question, new text, or a new chunk size for the Wikipedia articles | 23 MB |
| LaMini-Flan-T5-77M, 8-bit, on the CPU | on request | 95 MB |
| Qwen3-0.6B, on the GPU | on request | 570 MB |

LaMini-Flan-T5 is from the same family as the FLAN-T5 model in the lecture, and gets the lecture's prompt. It was picked by trying 12 questions with their passages: LaMini gave the expected fact in 10, SmolLM2-135M in at most 5, and Gemma 3 270M in at most 8. The answers were matched with a keyword pattern, which is generous: some of the matches are muddled sentences. Gemma is not offered because its browser versions also wrote garbled text on the GPU, and the 4-bit one did not load on the CPU. Its license (CC BY-NC 4.0) allows only noncommercial use.

## Files

- `js/chunking.js`, `js/search.js`, `js/prompt.js`, `js/own-text.js`: the steps, without page code; the tests import these
- `js/presets.js`: settings, questions, experiments, and models
- `js/worker.js`, `js/models.js`: the neural networks, in a web worker
- `js/app.js`: the page
- `data/build-vectors.mjs`: makes the stored vectors. Run it after changing a document, a question, or the chunking code:
  `node demos/rag/data/build-vectors.mjs`

Test: `npm run test:rag`
