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
| gpt-playground | yes | yes | yes |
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
- gpt-playground: Jeremy approved publishing its three model files; they are public on Hugging Face (contextlab/smollm2-135m-onnx-8bit, smollm2-135m-instruct-onnx-8bit, gpt2-small-onnx-8bit; checksums match the local builds). test:gpt passes 28/28 with them.
- Package updated to Transformers.js 4.3.2; every other test passes.
- Lecture 26, "Strategic dishonesty": Jeremy keeps Motwani et al. 2024 (secret collusion is a form of strategic dishonesty). Do not change it.
- Deleted, with Jeremy's OK: slides/week10/lecture24.pdf, lecture26.html, lecture26.pdf (earlier versions of the final-project session, now Lecture 27; still in git history).
- Pull request from winter-2027 to main: merging makes the site live.

## Canvas and other decisions, 2026-12-21 night
- Canvas site https://canvas.dartmouth.edu/courses/83995 (unpublished): imported the six assignments, project groups and course image from 76824; set dates, points (18.75 each, final 25, Assignment 5 worth 0 as extra credit) and instructions. Left out a student's discussion post and notebook, and old announcements. Submissions are still Canvas file uploads.
- Grading Scale section restored to last year's text (with rounding) at Jeremy's request.
- PR 60 not merged: its author runs the linked site and opened near-identical pull requests on dozens of repositories; the link has a tracking code.
- Marimo pilot is on branch `marimo` (notes/winter-2027/marimo.md there).

## Assignment weights and dates (changed 2026-12-21)
- Assignment 5 is required. Five problem sets at 15% each, final project 25%.
- Assignments 4 and 5 moved a week earlier: A4 released Feb 5 (L14), due Feb 15; A5 released Feb 8 (L15), due Feb 22. Canvas matches.
- Lecture 17 (RAG), which Assignment 4 builds on, is Feb 12, three days before it is due. Jeremy has been told.

## 2026-12-22
- Bonus problems: +1 point each, capped at +5 on every problem set (out of 100). Jeremy's rule. Final project's bonus sentence unchanged.
- Assignment 2's evaluation function crashed on training.zip; fixed and run on the real file.
- scripts/build-pages.py changed code inside code samples (comments became headings, list tags appeared); fixed. All samples now match the READMEs.
- PR 60 closed with a thank-you comment. Funding email to Roopika Risam (cc DCAL) sent Dec 21. Spring courses: PSYC 11 and PSYC 81.09. Course Redesign Grant applications (due Jan 17, 2027) are drafted, not submitted.
- Marimo conversion and the replacement of GitHub Classroom are on branch `marimo`.

## 2026-12-23, afternoon
- GitHub Classroom is out of every page, slide, the tutorial and `canvas-content.md`; repositories come by invitation from the Grading app. `sync-classroom.yml` deleted with Jeremy's OK. Not merged to main yet.
- GitHub usernames: a one-question Canvas survey called "Your GitHub username", due Fri Jan 8 (https://canvas.dartmouth.edu/courses/83995/quizzes/91218, published; the course itself is not). The app's Setup screen opens Canvas's "Student Analysis" file. Fetching by itself needs a Canvas access token, which Dartmouth gives only on request: https://services.dartmouth.edu/TDClient/1806/Portal/Requests/ServiceDet?ID=55689
- Final project rubric and page wording approved and on the `winter-2027` branches.
- Grading app: steps 1 and 2 of `docs/superpowers/specs/2026-12-23-final-project-design.md` are done. Next is step 3 (collecting notebook and writeup), needed by Mar 8.
- Canvas: the five problem sets and the final project are now "No Submission" (approved). The app's grade file is in the form the Canvas gradebook imports, with percentages, so Canvas works out the points. Not yet tried on the real site.
- Asked Tammie Patten (Dartmouth's Canvas administrator) for a new token by email on 2026-12-23, to expire 2027-06-30. It has to be activated in Canvas user settings. Once it is in the keychain, build "Update from Canvas" in the app's Setup screen (class list and survey answers, read only).
- Grading app: step 3 of the final project design is done (pushed at 48b41e4 on `desktop-app`; 441 offline tests pass, app rebuilt). It collects a team's notebook and PDF writeup, asks when several files fit, holds late projects for Jeremy's decision (accept with nothing off, or no credit with a reason), covers names in the writeup, and scores items 1 to 6. Items 7 and 8 are Jeremy's. Checked on three made-up projects with the real models, not on a real team repository.
- Next is step 4, needed by Mar 8: presentation sheets on the tablet, who-did-what on the score page, returning the grade to every member, one Canvas row per student. Submit refuses final projects until then.
- Grading app: step 4 is done too, so the final project design is fully built (branch `desktop-app`; 458 offline tests, and the tablet tests on the real tablet). New: presentation sheets (`Grading/F/0 Presentations`, matched to teams by a printed code), the score page's presentation and teamwork part, one packet for each team, a GitHub message to every member, one Canvas row per student, and Submit stopping while an outsider can open the repository.
- Fixed a crash that could hit any assignment: PDFium was used by two threads at once. All use now goes through `src/grader/app/pdf.py`.
- Not tried yet: a team with other people in it on the real GitHub (invitations, the outsider check), real handwriting on a presentation sheet, importing the grade file into Canvas. A returned "no credit" can't be corrected in the app; change it in Canvas.
- With Jeremy's permission, a made-up project went through the real GitHub: ContextLab/final-project-llm-course-team-99, private, Jeremy the only member. Publish, collecting, a late change held for a decision, scoring, packet on the `feedback` branch (same bytes) and the issue all worked. Submitting twice sent it once. GitHub's issue list can lag a few seconds behind a new issue. Test repositories to delete when he likes: that one and grading-test-970c2f.

## Merged, 2026-12-23 night
- The six assignment repositories' `winter-2027` branches and PR 61 are on `main` (merge 5b99cd2); the live site is Winter 2027. PR 62 (marimo) closed, branch kept. Jeremy reviews the AI policy, disclaimer and grading note before the first class (Jan 6).
- A merge that touches assignments starts two deploys; GitHub cancels the older one. Harmless.
- New course work starts from `main`.

## Link audit, 2026-12-23 night (branch `fix-links`, here and in four assignment repositories)
- `scripts/check-links.py` collects every link (submodules, notebooks, PDFs) and checks it; `--local` runs in CI. It replaces verify-slide-links.py. Every paper link's title and authors were compared with what the text says.
- nlp.stanford.edu was down, from outside this network too; GloVe and SST links now go to GitHub, the ACL Anthology and Hugging Face.
- Sites that refuse programs (journals, BLS, FCC, ...) are listed separately by the script; papers were confirmed through Crossref or arXiv, other pages in a browser.
- Office hours are booked at https://context-lab.com/scheduler/ (Jeremy, 2026-12-24); the old youcanbook.me page is gone.
- A cancelled deploy marks `main` as failed, so deploys now wait for each other.

## Demo colors, Wikipedia links and LLM geometry, 2026-12-24 (branch `course-llm-geometry`)
- All demos and pages take their colors from `demos/shared/css/demo-styles.css`; `tests/test-theme.mjs` fails if one defines its own.
- 31 of the 3,000 Wikipedia articles in topic modeling and semantic search have been deleted; they are listed in `topic-modeling/data/sample-docs.js` and shown without a link.
- LLM geometry is now a course copy, `demos/llm-geometry/` (from ContextLab/llm-geometry at bff1186). It is the only demo with a build step, which deploy-demos.yml runs. The original project was not changed; its chat still has the top-p bug fixed here (transformers.js accepts `top_p` and ignores it).
- Its end-to-end tests (`npm run test:e2e`) run by hand, not in CI: they download models.
- Known: pasting a whole book into its text box freezes Chromium for 5 to 8 seconds; so does an empty page.

## First-day accounts, survey, and the Lecture 9 local agent (Dec 25, 2026; PR 68)

- Lecture 1 slides 25 to 28, the schedule and `admin/canvas-content.md` ask for GitHub and Hugging Face usernames through the Canvas survey. **To do:** add the Hugging Face question to the survey itself, second, without the word "GitHub" (the grading app finds its column by that word).
- `slides/week3/setup/` holds the laptop setup: `setup.sh`, `setup.ps1`, `configure.mjs`. The deployed site serves them, so the one-line commands work only after merging. `test-setup.yml` runs them on macOS, Windows and Ubuntu, on changes and weekly.
- OpenCode is pinned to 1.19.6: oh-my-opencode does not fully support version 2.
- The models are the `q4_K_M` (llama.cpp) builds. Ollama's MLX builds crash on Macs with prompts as long as an agent's, and a crash also breaks other models running at that moment.
- Same small coding task on an M2 Max: Qwen4 35B with the plugin, passed in 306 s; Qwen3.5 4B without it (`--pure`), passed in 42 s; Qwen3.5 4B with it, never finished. Qwen4 without the plugin was not measured. The 9B was not tried on the task.
- Qwen4 with a 64K context takes about 22 GB of memory.
- One Hugging Face seat per student covers all assignments and demos; final projects may need extra credits. Credits are pooled across the class.
- Google's free year of AI Pro for students: sign up by December 31, 2026.

### Paused Dec 25, 2026 (computer suspended)

PR 68 is merged (53d7324), deployed and checked live. Nothing is uncommitted except `.claude/compound/`, which is not ours to commit.

To do on resuming, in this order:
1. **Gemini announcement**, Dec 26 or later, and before the offer ends on Dec 31. Jeremy: "send an announcement about the Gemini trial tomorrow through canvas; I'll connect my browser before then but have it drafted. I don't want to send it today because it's Christmas". Text: `gemini-announcement.md`. Check first that it was not already posted.
2. Dec 27: the welcome note is filled in on the New Announcement page in Jeremy's Chrome, not posted. Jeremy will edit and post it themselves. The course must be published BEFORE posting, or Canvas notifies nobody.
3. Done Dec 27: the Canvas survey is now "Your GitHub and Hugging Face usernames" with two questions, saved and previewed; the grading app still reads the GitHub answer.
4. PR 67 (Heusser DOI link) stays open on purpose. When nature.com is back, open both links in Chrome: rdcu.be works, close PR 67; rdcu.be broken and the DOI works, merge it (Jeremy approved this rule); cannot tell, ask. A watcher in the old session checks every 30 minutes until about Dec 26.
5. Remove the test models pulled for PR 68 from Ollama: `course-qwen4-35b-a3b-q4_K_M`, `qwen4:35b-a3b-q4_K_M`, `course-qwen3.5-4b-q4_K_M`, `qwen3.5:4b-q4_K_M`. Keep `qwen4:35b-a3b-dflash2-nvfp4`: it is Jeremy's.
6. Later, with Jeremy's OK: the Hugging Face group and student seats, once usernames are in; the Canvas token, when it comes.

### Dec 27, 2026: rubrics on Canvas

- Each of the five problem sets and the final project has a rubric on its Canvas assignment page (Jeremy asked for it). The text is the approved wording from the grading app, with lines that describe the hidden tests left out or reworded (A1 item 1, A4 item 1, and the introductions).
- They are out of 100 and for reference only (not used for grading), so the assignments still count 15 points each and the final project 25.
- Build GPT has one row per quality within each part (25 rows). Bonus is a 0-point row that explains the extra points.
- If a rubric changes in the grading app, change it on Canvas too.
