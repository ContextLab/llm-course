# Inside a transformer

Follow one sentence through GPT-2 small, step by step: tokens, embeddings, one attention head, twelve heads, the feed-forward network, all 12 blocks, and the next-token prediction. A last step switches off position embeddings, attention or feed-forward networks to show what each contributes. Used in Lecture 15.

Every value comes from the model running in the browser. The first run downloads 129 MB (GPT-2 with 8-bit weights, plus its tokenizer), and later visits use the browser's cache. Texts are limited to 20 tokens.

Steps can be linked directly: `#tokens`, `#embeddings`, `#attention`, `#heads`, `#feedforward`, `#blocks`, `#prediction`, `#break`.

## How it works

The published ONNX file returns only final scores. `js/inspect-graph.js` edits it during the download so that it also reports embeddings, queries, keys, values, attention weights, feed-forward values and block outputs. It adds a logit lens (the model's own final step applied after every block) and three on/off inputs. No weights change. The edited file is cached under its own address, so other demos never receive it; change `CACHE_TAG` in `js/gpt2.js` whenever the edit changes.

- `js/inspect-graph.js`: the edit, and the name of every value
- `js/gpt2.js`: download and run (through `../shared/js/model-loader.js`)
- `js/trace.js`: the arithmetic shown on the page
- `js/draw.js`, `js/app.js`: pictures and page

Known limits: this published 8-bit file rounds coarsely (one scale per matrix). Compared with full-precision GPT-2, probabilities of the final guess are off by up to 18 points on the presets, about 3 in 10 logit-lens squares name another token, and in some sentences a head attends elsewhere (for example, “I think the dog saw the cat” in block 5, head 12). Presets were chosen so that what the guide points out also holds at full precision; check new ones the same way. In the switch experiment, block 1's feed-forward network stays on.

Tests: `npm run test:transformer` runs this code on the real model in Node.

For a deeper look at every operation, see [LLM geometry](https://context-lab.com/llm-geometry/).
