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
| chatbot-evolution, rag, semantic-search, attention | yes | running | |
| gpt-playground, embeddings-comparison | running | | |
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
