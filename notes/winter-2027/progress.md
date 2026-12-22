# Winter 2027 refactor: progress (2026-12-21)

Branch `winter-2027` (also in each assignment submodule). `main` deploys the live site: merge only after Jeremy has looked.
Dates: `schedule.md`, checked by `python3 scripts/check-term-dates.py`. Demo process: `demo-brief.md` (builder, then an independent checker, then coordinator QC and commit).

Jeremy's decisions (2026-12-21): presentations 8-10 min; present in class, everything final by 11:59 PM; keep the optional Mar 4 x-hour; push the policy draft, he will edit it later; no chat histories; no rounding of grades.

## Demos
| Demo | Built | Checked | Committed |
|-|-|-|-|
| eliza | yes | yes | yes |
| transformer | yes | yes | yes |
| analogies | yes | yes | yes |
| topic-modeling | yes | yes | yes |
| tokenization | yes | yes | yes |
| pos-tagging | yes | yes | yes |
| bert-mlm | yes | yes | yes |
| embeddings, sentiment | yes | yes | yes |
| chatbot-evolution, rag, semantic-search, attention | yes | yes | yes |
| embeddings-comparison | yes | yes | yes |
| gpt-playground | yes | yes | yes, but its three model files are not online |
| llm-geometry (external, https://context-lab.com/llm-geometry/) | link from hub, outline, lectures | | |

## Then
- demos/index.html: update cards (transformer is no longer 3D; analogies links Lecture 11 under week3, should be week4), add llm-geometry, footer year.
- Slides: add demo links in the existing style, recompile all decks, look at every changed slide.
- Slide corrections reported by agents, to verify: L15 "Making a prediction" (92% and 20% cannot both hold); L11 bias scores and analogy answers; L3 memory example ("thinking a lot about my family" is not saved to memory; use "my job"); L2 sample chat.
- Re-export slides/week1/xhour_eliza_demo.html. Rubric PDF in the final project repo says March 9, 2026 (no source file found).
- CI: test:rag masking removed by the RAG builder (crash was an endless chunking loop when overlap >= chunk size). RAG card on demos/index.html should say 60 articles and link Lecture 17 (week5).
- scripts/audit-alice-patterns.py is obsolete; AGENTS.md may name removed files; .github/workflows/deploy-demos.yml has old demo paths.
- demos/README.md links to old numbered folders (11-, 13-, 14-, 15-) that do not exist.
- PR #60 (outside link with a tracking parameter): Jeremy's call.

## State, 2026-12-21 evening
- 14 demos built, checked and committed; gpt-playground is with its checker.
- GPT-2: accurate 8-bit file is public at https://huggingface.co/contextlab/gpt2-small-onnx-inspect (commit 7f1077bc). transformer uses it (20/20 pass); attention is being moved to it.
- To do: @huggingface/transformers ^3.8.1 -> ^4.3.2 in package.json (tested in a copy: all model tests pass except one gpt-playground value, being settled); then npm install and all tests.
- Slides: two agents working (Lectures 1-14, 15-27), brief in slides-brief.md. Then my own look at every changed slide.
- CI: checks out submodules, Node 22. Watch it on the pull request.
- Old files nothing uses, not deleted (Jeremy's call): demos/FINAL_SUMMARY.md, demos/COMPREHENSIVE_CHATBOT_BUG_REPORT.md, demos/DEMOS_13-15_TEST_REPORT.md, TEST_COVERAGE.md, demos/data, scripts/audit-alice-patterns.py, tests/final-verification-demo15.sh, demos/shared/js/visualization-utils.js.
- Licenses to know: SICK CC BY-NC-SA 3.0 (embeddings-comparison), LaMini CC BY-NC 4.0 (rag), no license found for the Word2Vec vectors or IMDB reviews.

## State, later on 2026-12-21
- Slides: all 27 lectures corrected, linked, compiled and looked at.
- gpt-playground needs contextlab/smollm2-135m-onnx-8bit, smollm2-135m-instruct-onnx-8bit and gpt2-small-onnx-8bit on Hugging Face. Built by demos/gpt-playground/scripts/build_models.py; asked Jeremy for permission to publish. Until then no model loads there and test:gpt fails. The alternative is a patch back to the old files with their error stated.
- Package updated to Transformers.js 4.3.2; every other test passes.
- Asked Jeremy: citation for "Strategic dishonesty" (Lecture 26), deleting slides/week10/lecture24.pdf and lecture26.*.
- Pull request from winter-2027 to main: merging makes the site live.
