# PROJECT KNOWLEDGE BASE

**Generated:** 2026-01-23
**Commit:** 081e5b6
**Branch:** main

## OVERVIEW

LLM/NLP educational course repository: 15 browser-based interactive demos + Marp/LaTeX lecture slides + Jupyter assignments. Dartmouth PSYC 51.17 "Models of Language and Communication".

## STRUCTURE

```
llm-course/
├── demos/           # 15 interactive web demos (vanilla JS, Transformers.js)
│   ├── shared/      # CSS theme, model loader, helpers
│   └── <name>/      # eliza, tokenization, transformer, ...
├── slides/          # Marp markdown lectures
│   ├── week1-10/    # Each week symlinks to template_deck/themes/
│   └── template_deck/  # Build engine (compile.sh, autoscale.js)
├── tests/           # Demo tests, plain Node (no framework)
├── assignments/     # Assignment web pages + assignment repositories (submodules)
│   ├── assignment-X/    # Rendered HTML instruction pages
│   └── *-llm-course/    # Submodules (template repos with notebooks)
├── notes/           # Internal debugging logs (not student-facing)
└── admin/           # Syllabus, fonts, compile scripts
```

## SUBMODULES

Assignment template repositories are git submodules under `assignments/`:

| Submodule | Notebook | Data Files |
|-----------|----------|------------|
| `eliza-llm-course` | Assignment1_ELIZA.ipynb | instructions.txt |
| `spam-classifier-llm-course` | Assignment2_SPAM_Classifier.ipynb | training.zip |
| `embeddings-llm-course` | Assignment3_Wikipedia_Embeddings.ipynb | - |
| `customer-service-bot-llm-course` | Assignment4_Customer_Service_Chatbot.ipynb | - |
| `gpt-llm-course` | Assignment5_GPT.ipynb | - |
| `final-project-llm-course` | FinalProject_Template.ipynb | - |

Each notebook has an "Open in Colab" badge. Students use the marimo versions in `book/content/`, opened in molab.

**Assignment instruction pages** (GitHub Pages):
- Pattern: `https://contextlab.github.io/llm-course/assignments/assignment-X/`
- Example: `https://contextlab.github.io/llm-course/assignments/assignment-1/`
- Final project: `https://contextlab.github.io/llm-course/assignments/final-project/`

**Submodule commands:**
```bash
git submodule update --init --recursive  # Clone submodules after fresh clone
git submodule update --remote            # Pull latest from submodule remotes
```

## WHERE TO LOOK

| Task | Location | Notes |
|------|----------|-------|
| Add/edit demo | `demos/<name>/` | Read `demos/AGENTS.md` first |
| Edit demo visuals | `demos/shared/css/demo-styles.css` | CSS variables for dark/light |
| Load a neural model | `demos/shared/js/model-loader.js` | Used by every demo that runs a model |
| Compile slides | `slides/template_deck/compile.sh` | Run from week dir: `../template_deck/compile.sh lecture.md` |
| Edit slide theme | `slides/template_deck/themes/cdl-theme.css` | Propagates via symlinks |
| Run tests | `npm test` or `npm run test:<name>` | Names are in `package.json` |
| CI workflows | `.github/workflows/` | test-demos, deploy-demos, build-pages |

## CONVENTIONS

**Indentation**: 2-space for JS/HTML/CSS.

**Demo structure**: Each demo has `index.html`, `js/`, `css/`, and most have `data/` and `README.md`. Shared files are used by relative path.

**Slide compilation**: Markdown → `process_markdown.py` (splits long content) → Marp → `autoscale.js` injected into HTML.

**Testing**: One or more `.mjs` files per demo, run with plain Node. No Jest or Mocha. They import the demo's own modules, and several run the real model files.

**Naming**:
- Demos: `kebab-name/` (eliza, chatbot-evolution)
- Tests: `test-<name>.mjs`
- Slides: `lectureN.md` per week directory

## ANTI-PATTERNS (THIS PROJECT)

| Pattern | Why Forbidden |
|---------|---------------|
| `git checkout/restore/reset` without backup | **CRITICAL**: Always `git stash` or commit first. Violating destroys work. |
| Refreshing slides without F5 | Browser caches. MUST hard-refresh after compile. |
| Modifying `.diagram-container` in autoscale | Fixed-size elements break if scaled. |
| Partial regex matches in chatbots | Use word boundaries (`\b`) to avoid "you" matching "young". |
| PARRY feelings outside their limits (`LIMITS` in `parry.js`) | The moods depend on them. |
| Bidirectional substitution without placeholders | "I"→"you" then "you"→"me" overwrites. Use temp placeholders. |

## UNIQUE STYLES

**Autoscaling philosophy**: Start at max font size, scale DOWN only when overflow detected. Never scale up.

**Cross-demo imports**: Some demos use files of others (chatbot-evolution uses eliza, for example). The list is in `demos/AGENTS.md`.

**Slide preprocessing**: `process_markdown.py` auto-splits tables/code >N lines, adds "continued..." markers, renders ```flow blocks as SVG. Per-slide override: `<!-- split: N -->` or `<!-- split: N, M -->` before a code block or table. Splits inside callout boxes auto-wrap continuations in the same box type.

## COMMANDS

```bash
# Development
npm install                     # Install what the tests need
python -m http.server 8000      # Serve demos locally

# Testing
npm test                        # Run all demo tests
npm run test:tokenization       # Run the tests of one demo (names in package.json)
npm run test:chatbot           # Runs ELIZA, PARRY, ALICE subtests

# Slides
cd slides/weekN
../template_deck/compile.sh lectureN.md   # Compile single lecture
cd slides && ./compile_all_slides.sh      # Compile all LaTeX slides

# Syllabus
cd admin && ./compile.sh       # Rebuild syllabus.pdf
```

## CHATBOT EVOLUTION

| Bot | File (in `demos/chatbot-evolution/`) | What runs |
|-|-|-|
| ELIZA | `js/eliza.js`, using `demos/eliza/js/eliza-engine.js` | The engine and rules of the ELIZA demo |
| PARRY | `js/parry.js`, `js/parry-rules.js` | A small reconstruction: 25 topics, three feelings |
| A.L.I.C.E. | `js/alice.js`, `data/alice-rules.json` | An AIML 1.0 interpreter with 41,357 original rules |
| BlenderBot, SmolLM2 | `js/neural-bot.js` | Neural networks, loaded on request |

`convert-aiml-to-json.py` builds `alice-rules.json` from `alice-aiml-original/`.

## NOTES

- **GitHub Pages** auto-deploys on push to main. Live at `contextlab.github.io/llm-course/demos/` and `contextlab.github.io/llm-course/assignments/`.
- **Root index.html** is dynamic: parses `/slides/README.md` client-side to build course outline.
- **Fonts**: Duplicated in `/admin/` and `/fonts/`. Both needed for different build targets (LaTeX vs HTML).
- **notes/** is dev logs, not course notes. Don't expose to students.
- **Cross-demo imports**: chatbot-evolution, attention, semantic-search and embeddings-comparison use files of other demos. See `demos/AGENTS.md` before changing eliza, transformer, topic-modeling or analogies.
