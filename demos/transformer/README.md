# Inside a transformer

Follow one sentence through GPT-2 small, step by step: tokens, embeddings, one attention head, twelve heads, the feed-forward network, all 12 blocks, and the next-token prediction. A last step switches off position embeddings, attention or feed-forward networks to show what each contributes. Used in Lecture 15.

Every value comes from the model running in the browser. The first run downloads 133 MB (GPT-2 with 8-bit weights, plus its tokenizer), and later visits use the browser's cache. Texts are limited to 20 tokens. The model runs on the CPU; add `?device=webgpu` to the address to use the GPU.

Steps can be linked directly: `#tokens`, `#embeddings`, `#attention`, `#heads`, `#feedforward`, `#blocks`, `#prediction`, `#break`.

## The model file

Usual ONNX files of GPT-2 return only final scores, and their 8-bit versions round with one scale per matrix, which visibly changes some attention heads. `scripts/build_gpt2.py` writes a more accurate file from the original weights: one scale for every 128 weights, and 16 of the 768 embedding columns kept as 16-bit floats. The file also returns embeddings, queries, keys, values, attention weights, feed-forward values and block outputs, adds a logit lens (the model's own final step applied after every block), and has three on/off inputs. `scripts/check_gpt2.py` compares it with full-precision GPT-2:

| 72 texts | This file | `Xenova/gpt2`, 8-bit |
|-|-|-|
| Largest error of a next-token probability | 2.2 points | 83 points |
| Same first choice | 71 | 57 |
| Same guesses in step 6 | 99% | 69% |
| Attention a head places elsewhere, on average | 0.3% | 5% |

After rebuilding, upload the folder to the Hugging Face repository named in `js/inspect-graph.js`, and run `check_gpt2.py --write-reference` if the example sentences changed.

- `js/inspect-graph.js`: the repository, and the name of every value
- `js/gpt2.js`: download and run (through `../shared/js/model-loader.js`)
- `js/trace.js`: the arithmetic shown on the page
- `js/draw.js`, `js/app.js`: pictures and page

Known limit: in the switch experiment, block 1's feed-forward network stays on.

Tests: `npm run test:transformer` runs this code on the real model in Node, and compares it with full-precision values in `tests/transformer-reference.json`. It needs `onnxruntime-node` 1.30 or newer (part of Transformers.js 4.3.2).

For a deeper look at every operation, see [LLM geometry](https://context-lab.com/llm-geometry/).
