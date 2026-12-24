# GPT playground

How a language model turns probabilities into text, in six activities:

1. **Pick a token**: temperature, top-k, top-p and repetition penalty acting on a real probability distribution, before and after, with random picks from it. Works before any download, on saved scores.
2. **Write step by step**: one token at a time; swap any token and compare the branches.
3. **Same start, four versions**: greedy decoding beside three random seeds, with repeated phrases marked.
4. **Teach with examples**: few-shot prompting, with a ten-word test for 0 to 6 examples.
5. **Base or instruct?**: the same prompt before and after instruction tuning.
6. **Surprise**: loss per token and perplexity of any text.

## Models

| Model | Use | Download |
|-|-|-|
| SmolLM2 135M (`contextlab/smollm2-135m-onnx-8bit`) | default | 146 MB |
| GPT-2 small (`contextlab/gpt2-small-onnx-8bit`) | choice in all but activity 5 | 132 MB |
| SmolLM2 135M Instruct (`contextlab/smollm2-135m-instruct-onnx-8bit`) | activity 5 | 146 MB |

Nothing is downloaded until a button is pressed. The three files are built from the original weights by `scripts/build_models.py`, because the usual 4-bit and 8-bit files are off by 10 percentage points or more on many probabilities. In these, the largest error of any next-token probability is 0.5 (GPT-2), 1.1 (SmolLM2) and 1.6 (Instruct) points on average; `scripts/check_models.py` measures it. The GPU and the CPU give the same probabilities. On a CPU, SmolLM2 writes about four tokens a second and the ten-word test takes about 35 seconds. Add `?device=wasm` to the address to force the CPU.

The output is unfiltered. In a check of 192 texts of 40 tokens for each combination, "Careful" gave no swear words or slurs with either model; "Wild" gave a few swear words with GPT-2.

## Code

- `js/sampling.js`: all the arithmetic (penalty, temperature, top-k, top-p, picking, perplexity)
- `js/network.js`, `js/worker.js`, `js/remote.js`: the model, in a worker
- `js/app.js`, `js/settings.js`, `js/views/`: the page
- `scripts/`: build and check the model files
- `data/`: SmolLM2's scores for the example texts; rebuild with `node demos/gpt-playground/scripts/save-probabilities.mjs`

Tests: `npm run test:gpt`. The first run downloads SmolLM2. It needs `@huggingface/transformers` 4.3 or later.
