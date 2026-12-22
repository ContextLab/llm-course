# Demos: notes for coding agents

Fifteen browser demos in plain JavaScript modules, without a build step. [README.md](README.md) lists them, with how to run, link to, and test them, and the licenses of bundled data. Each demo's own README describes its files.

## Shared files

| File | Use |
|-|-|
| `shared/css/demo-styles.css` | Colors and spacing as CSS variables for the dark and light themes, navigation bar, buttons, `.demo-guide` ("Try this"), `.model-status` |
| `shared/js/model-loader.js` | Loads every neural model and tokenizer |
| `shared/js/crisis.js` | `isCrisis(text)`: messages about suicide or self-harm. eliza and chatbot-evolution then show where to find help instead of a reply |
| `shared/js/visualization-utils.js` | Older helpers. No demo loads it now |

The theme is `data-theme` (`dark` or `light`) on `<html>`, remembered in `localStorage.theme`.

## The model loader

```js
import { loadPipeline, ModelStatus } from '../../shared/js/model-loader.js';

const status = new ModelStatus(document.getElementById('model-status'), { onRetry: load });
const extractor = await loadPipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { label: 'MiniLM', status });
```

- It pins one version of Transformers.js, loaded from jsDelivr (`TRANSFORMERS_VERSION`).
- It uses WebGPU when the graphics card supports 16-bit floats, and the CPU (`wasm`) otherwise or when WebGPU fails. `?device=wasm` or `?device=webgpu` in the address forces one. Defaults: `fp16` on the GPU, `q8` on the CPU; pass `dtype` or `device` to change them.
- It shows progress, tries again when the connection drops, and offers a button after a failure.
- `loadModel` gives a tokenizer and model for raw scores, `loadTokenizer` a tokenizer only, and `unloadModel` frees memory.
- Demos that run a model in a worker pass `location.search` to it, so that `?device=` still works.

## Demos that use files of others

| Demo | Uses |
|-|-|
| chatbot-evolution | `eliza/js/eliza-engine.js`, `eliza/js/eliza-breakdown-renderer.js`, `eliza/data/eliza-rules.json` |
| attention | `gpt2.js`, `inspect-graph.js`, `draw.js`, and `trace.js` in `transformer/js/` |
| semantic-search | `sample-docs.js`, `wikipedia-corpus.json`, and `embeddings.bin` in `topic-modeling/data/` |
| embeddings-comparison | `analogies/js/vectors.js` and the GloVe files in `analogies/data/`; its word counts come from `topic-modeling/data/` |

Run the tests of both demos after changing one of these files.

## Conventions

- Models load only when the visitor asks, and the button or text gives the size.
- Numbers on a page come from a real computation, or are labeled as made up.
- Text from visitors is never inserted as raw HTML.
- Messages appear in the page, not in `alert()`.
- Pages work at 390 pixels wide and in both themes.
- Tests are `tests/test-*.mjs`, run with `npm run test:<name>`. They import the demo's modules instead of copying code.
- Stored vectors and maps (`.i8`, `.u8`, `.u16`, `.bin`, `.json`) are made by scripts in the demo's `scripts/` or `data/` folder. Run them again after changing the texts they were made from.
