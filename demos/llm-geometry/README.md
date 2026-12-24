# LLM geometry

A look inside transformer language models, for Lecture 15 (the transformer). It runs in the browser, at https://context-lab.com/llm-course/demos/llm-geometry/.

| Tab | What it shows |
|-|-|
| Architecture | Every step in every layer of four published models (Qwen2.5 0.5B, SmolLM2 135M and 360M, GPT-2), the attention and predictions for six recorded prompts, the exact weights, a chat, and an experiment with replaced words |
| Geometry | A transformer with three numbers per token, trained on *Alice's Adventures in Wonderland*: 1000-word vocab in 1003 rows, drawn as points on a sphere. Its weights can be edited, fine-tuned or trained again |
| Lexicon | A small model that students train on *The Real Mother Goose* with a word list of 40 to 314 words |
| Info | Terms, equations, what is computed where, known limits, sources |

## Where it comes from

This is the course's own copy of the frontend of [ContextLab/llm-geometry](https://github.com/ContextLab/llm-geometry), copied at commit [`bff1186`](https://github.com/ContextLab/llm-geometry/commit/bff1186e81bad611ad2b145fba86b08dd8e51dc4). The original is at https://context-lab.com/llm-geometry/. Changes here do not affect it, and changes there do not arrive here.

`public/static-data/` holds 52 files (66 MB) that were computed in advance: the diagrams and recordings of the four models, the trained Geometry model, and the Lexicon tab's text and word lists. The original project's `scripts/export_static_assets.py` produced them. They are the published files of the original site, and their sizes were checked against `public/static-data/index.json`. To compute them again, use the original project, which has the Python code.

## Differences from the original

- It uses the colors, the light and dark theme, and the page layout of the other course demos (`../shared/css`).
- The text is rewritten for students of the course, with a list of things to try.
- The code paths that need the original's Python server are gone. The tests that need that server are not copied.
- The diagram has the lines from the query, key and value projections and from the activation, which the recorded data lack, and corrects two lines at the position steps. GPT-2's steps have the same names as those of the other models.
- The chat applies top-p, which transformers.js 4.2 accepts but ignores (`src/lib/staticClient/nucleus.ts`).
- A model trained on the Lexicon tab stays in use when you visit another tab.
- The page says how large a download is before it starts, and explains errors in plain words.
- The build leaves out two WebAssembly files that the page never loads (50 MB).

## Run, test and build it

This demo needs a build step, unlike the others. With Node.js 20 or newer:

```bash
cd demos/llm-geometry
npm ci
npm run dev          # http://localhost:5173
npm run check        # types
npm test             # unit tests
npm run build:site   # writes dist/, with the addresses of the course site
```

`npm test` needs the network: some tests read real files and datasets from Hugging Face. When it is busy they wait and try again, and they fail if that does not help.

`npm run test:e2e` builds the site and drives it in Chromium (`npx playwright install chromium` once). It downloads two models from Hugging Face, and takes several minutes. The part that needs a graphics card skips itself where there is none.

`.github/workflows/deploy-demos.yml` builds the demo and publishes only the built files. `.github/workflows/test-demos.yml` runs the type check, the unit tests and the build.

## Known limits

- The chat and the replaced-words experiment download a model: about 160 to 540 MB, once per model.
- Attention and per-layer predictions exist only for the six recorded prompts, because the browser version of the models does not give out attention weights.
- The browser models have weights rounded to 8 bits, so their numbers differ a little from the original models.

## License

MIT, see [LICENSE](LICENSE). *Alice's Adventures in Wonderland*, *Through the Looking-Glass* and *The Real Mother Goose* are in the public domain in the United States and come from Project Gutenberg.
