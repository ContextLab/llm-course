# Brief for the demo agents (Winter 2027 revamp)

The instructor uses these demos live in class, and undergraduates explore them alone. Goal: a student who does NOT already know the topic can open the page, understand what to do, discover the idea, and never hit a broken, silent or misleading state.

## Builder
1. Be the student first. Before reading the code, use the page in a real browser as someone who has never met the topic. What is this? What do I press? What does that number mean? What if I...? Do about 50 distinct, purposeful interactions: every control, every preset, every tab, odd input (empty, very long, emoji, non-English, HTML), rapid repeated clicks, changing options mid-run, theme toggle, 390px-wide phone, keyboard only. Log each: what you did, what you expected, what happened, verdict.
2. Check the CONTENT too. Are the numbers real computations and are they right? Is any output hard-coded, faked, random or simulated while being presented as real? Fix that with the real thing, or label it plainly. Is an explanation wrong or out of date?
3. Fix what you found, then improve: clearer first screen, good presets, a short "Try this" guide (`<details class="demo-guide" open><summary>Try this</summary><ol>…`) of 3-6 experiments that each lead to an insight, plain-language labels and tooltips, more modern models where that helps the lesson. Depth over decoration. Keep historic models where history is the point.
4. Repeat the interactions that failed, plus a full pass at the end, on your final code.

## Rules
- Edit only your own `demos/<name>/` and its own test file(s) in `tests/`. Not `demos/shared/`, `demos/index.html`, slides or other demos; report wanted changes there instead. Other agents work in the same checkout: never run git checkout, stash, reset, clean or add -A, and do not commit; the coordinator commits.
- Load every neural model through `demos/shared/js/model-loader.js` (read it first) with a visible `ModelStatus`. Never load a big model before the user asks. First-use download of the default path should be about 150 MB or less; label bigger choices with their size. A class shares one wifi network.
- Memory: dispose tensors and old models, never create more than one large model at a time, and keep heavy loops off the main thread or chunked so the page stays responsive.
- No `alert()`/`confirm()`: show messages in the page. Say what went wrong and what to do.
- Style: shared CSS variables and classes; must look right in dark and light themes, with no horizontal scroll at 390px. Escape user text (no raw innerHTML of input).
- No mocks, canned data or fake fallbacks. Tests exercise the real code: import the demo's modules rather than copying functions into the test. Never weaken an existing test to make it pass; if a test encodes wrong behavior, fix it and say so. Tests should finish within a minute.
- Write plainly, American English, sentence case headings, no hype. Do not state course policy or speak for the instructor. Update the demo's README.md if behavior changed (keep it short) and delete stale report files only if they are clearly generated leftovers about that demo; list any you delete.

## Tools
- Site: http://127.0.0.1:8790/demos/<name>/ (already serving this checkout; do not start or stop it).
- Browser: write Playwright scripts in your own folder `/private/tmp/claude-501/s/680807267250/scratchpad/work/<name>/` using `const {launch, BASE} = require('/private/tmp/claude-501/s/680807267250/scratchpad/pw/harness.js')`. It opens real Chrome with WebGPU; huggingface.co is served from a local mirror of the real files (first request for a new model really downloads it, at about 4 MB/s, so be choosy). Do not use the Playwright MCP or Claude in Chrome tools: they are shared.
- `?device=wasm` in the URL forces the CPU path. Test both paths if your demo uses a model. Close your browsers.
- Take screenshots (dark, light, phone) into your folder and LOOK at them with Read.
- Keep each script to about a minute; run independent ones at the same time, at most 3 browsers. Always bound waits.
- zsh: quote globs; `echo ====` fails.

## Report (under 2000 characters)
What was broken, what you changed, what you decided, tests run with real results, what is still imperfect, requests for shared files. Write the full interaction log to your folder as `interactions.md`.

## Checker
You did not build this. Do not read the builder's report or log until you have used the page yourself as a new student (about 25 interactions of your own choosing, including model loading on GPU and `?device=wasm`, odd input, phone width, both themes). Independently verify that displayed numbers are right by recomputing some. Then read the diff (`git diff HEAD -- demos/<name> tests` plus untracked files) for bugs, faked output, leaks and broken rules, run the tests, and check the builder's claims. Fix clear defects yourself under the same rules, and re-check. Report: verdict (ready / not ready), defects found and fixed, anything left, under 1500 characters.
