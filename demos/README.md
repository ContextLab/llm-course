# Interactive demos

Sixteen demos for PSYC 51.17, Models of Language and Communication. They run in the browser: there is no server program, and no build step except for LLM geometry (see its README). The gallery is at https://contextlab.github.io/llm-course/demos/.

## The demos

| Folder | Demo | Lectures | Downloads on request |
|-|-|-|-|
| [eliza](eliza/) | ELIZA: chat, trace of each reply, rule editor | 2, 3 | none |
| [chatbot-evolution](chatbot-evolution/) | Five chatbots, from ELIZA (1966) to SmolLM2 (2024) | 4 | 118 MB, 118 to 137 MB |
| [tokenization](tokenization/) | Tokenizers of GPT-2, BERT, T5, GPT-4o, and Qwen3; how BPE learns | 6 | 9 to 10 MB each for GPT-4o and Qwen3 |
| [pos-tagging](pos-tagging/) | Part-of-speech tags, sentence structure, and names | 8 | 30 MB, 66 MB |
| [sentiment](sentiment/) | AFINN, VADER, Naive Bayes, and DistilBERT compared | 8 | about 70 MB |
| [topic-modeling](topic-modeling/) | LSA, LDA, and BERTopic on 3,000 Wikipedia articles | 10 | 23 to 45 MB |
| [analogies](analogies/) | Word analogies with GloVe and Word2Vec | 11 | 9 MB for Word2Vec |
| [embeddings](embeddings/) | Maps of sentence embeddings: PCA, t-SNE, UMAP | 11, 13 | 23 to 46 MB |
| [embeddings-comparison](embeddings-comparison/) | TF-IDF, GloVe, BERT, and MiniLM compared | 11, 12, 14 | 9 MB, 23 to 46 MB, 97 MB |
| [semantic-search](semantic-search/) | Keyword, meaning-based, and hybrid search | 12, 17 | 23 to 46 MB |
| [transformer](transformer/) | One sentence through GPT-2, step by step | 15 | 133 MB (needed) |
| [attention](attention/) | Attention by hand, and the heads of three models | 15, 18 | 24 to 133 MB |
| [llm-geometry](llm-geometry/) | Every step of four real models, and two tiny ones to edit and train | 15 | 160 to 540 MB per model |
| [gpt-playground](gpt-playground/) | Sampling, few-shot prompts, instruction tuning, perplexity | 15, 16 | 132 to 146 MB per model |
| [rag](rag/) | Retrieval augmented generation | 17 | 23 MB, 95 MB, 570 MB |
| [bert-mlm](bert-mlm/) | Masked language modeling with BERT and ModernBERT | 18, 19, 21 | 97 MB (needed), 142 MB |

Most folders have a README with details: what is computed, known limits, and sources.

## Run them on your computer

```bash
git clone https://github.com/ContextLab/llm-course.git
cd llm-course
python3 -m http.server 8000
```

Then open http://localhost:8000/demos/. LLM geometry has to be built first: its [README](llm-geometry/README.md) says how. Opening the HTML files directly (`file://`) does not work. An internet connection is needed for the neural models, which come from Hugging Face, and for libraries from jsDelivr.

A recent version of Chrome, Edge, Firefox, or Safari is enough. Models use the graphics card where the browser offers WebGPU with 16-bit numbers, and the CPU otherwise. Add `?device=wasm` to the address of a demo to use the CPU.

## Link to a place in a demo

| Demo | Add to the address |
|-|-|
| eliza | `?tab=breakdown&say=I+am+sad`; tabs `chat`, `breakdown`, `editor` |
| chatbot-evolution | `?bot=parry&tab=breakdown&say=Do+you+like+horses%3F`, or `?ask=Hello` for all five |
| tokenization | `#compare`, `#cost`, `#bpe`, `#vocabulary`; `?text=...` |
| pos-tagging | `?text=I+saw+her+duck&view=structure`; views `tags`, `structure`, `entities` |
| embeddings | `?data=noise&method=tsne&dims=2&perplexity=2` |
| embeddings-comparison | `#closer`, `#word`, `#people`, `#choose` |
| transformer | `#tokens`, `#embeddings`, `#attention`, `#heads`, `#feedforward`, `#blocks`, `#prediction`, `#break` |
| attention | `#arithmetic`, `#heads`, `#compare`, `#jobs`, `#caution` |
| gpt-playground | `#choose`, `#write`, `#tries`, `#examples`, `#compare`, `#surprise` |
| bert-mlm | `#hide`, `#sides`, `#swap`, `#several`, `#steps`, `#jobs`, `#models` |

## Test them

From the top folder of the repository, with Node.js:

```bash
npm install
git submodule update --init assignments/eliza-llm-course   # the ELIZA test reads the assignment's rules
npm run test:tokenization                                  # one demo
npm test                                                   # all of them
```

`package.json` lists the test names. The tests run the demos' own code, and several run the real model files, which are downloaded the first time.

## Change one, or add one

Each demo is a folder with `index.html`, `css/`, and `js/`; most have `data/`. Edit the files and reload the page. (LLM geometry is the exception: its source is in `src/`, and it has its own tests.) For a new demo, add a folder, a card in `index.html`, a row in the table above, and a test in `tests/` with a line in `package.json`. [AGENTS.md](AGENTS.md) lists the shared files and which demos use files of others.

Pushing to `main` publishes the demos (`.github/workflows/deploy-demos.yml`).

## Licenses

The code in this repository is under the [MIT License](../LICENSE). Some of the data and code that come with the demos have their own terms:

| What | Where | License |
|-|-|-|
| A.L.I.C.E. rules | `chatbot-evolution/data/`, `chatbot-evolution/alice-aiml-original/` | GNU General Public License |
| Wikipedia text | `topic-modeling/data/` (also used by semantic-search), `embeddings/data/`, `rag/data/`, `pos-tagging/data/` | [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/) |
| Texts from the DBpedia classification dataset | `embeddings/data/things.json` | CC BY-SA 3.0 |
| Sentence pairs from SICK | `embeddings-comparison/data/` | [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/) (noncommercial) |
| AFINN and VADER word lists | `sentiment/data/` | Apache 2.0 and MIT; see [LICENSES.txt](sentiment/data/LICENSES.txt) |
| Movie reviews written by IMDB users (Large Movie Review Dataset) | `sentiment/data/` | no license recorded; source in [LICENSES.txt](sentiment/data/LICENSES.txt) |
| GloVe vectors | `analogies/data/` | Public Domain Dedication and License (PDDL) |
| Word2Vec vectors (Google News) | `analogies/data/` | none found in the gensim-data catalog |
| umap-js | `topic-modeling/js/vendor/` | Apache 2.0 |

The neural models are not in this repository. Each has the license given on its Hugging Face page. LaMini-Flan-T5, in the RAG demo, is for noncommercial use only (CC BY-NC 4.0).
