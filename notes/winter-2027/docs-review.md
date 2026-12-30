# Review of the instructions and submission steps (December 30, 2026)

Goal: make the slides, syllabus, assignment pages, demos and grading agree; check that each assignment can really be turned in, collected and graded; write everything in Jeremy's voice.

## Where the work is

- Course repo: branch `docs-review`
- Six assignment templates (`assignments/*-llm-course`): branch `docs-review` in each
- Grading app: branch `course-docs-fixes`, off `desktop-app` (worktree `~/llm-course-grading-docs`)

Merge the six templates first, then the course repo (its submodules point at the template branches), and the grading app any time after the templates.

## What was tested

Every assignment was completed, pushed to a real private repository, collected and graded with the real app. After figures and extension reviews were added (Claude / OpenAI, before bonus): A1 91.7 / 96.2, A2 90.6 / 94.5, A3 86.8 / 88.9, A4 86.3 / 89.3. A5 85.8 / 88.8, final project 70.9 / 74.5 out of the 80 points that the models score.

## Things to remember

- If the extensions on an assignment page change, run `python scripts/copy_extensions.py ~/llm-course/assignments` in the grading app. A live test compares the two.
- `scripts/try_submission.py` in the grading app grades a test submission without touching the real records.
- Interactive and SVG figures can't be sent to the graders. Names inside pictures aren't covered up.
- `rubrics/final.md` line 7 changed (figures). Canvas never had that sentence, so nothing to change there.
- Canvas: the six assignment descriptions were updated on December 30 (new summaries, how to turn it in, late policy). Points, dates and rubrics weren't touched.
- Not tested: running the revised notebooks on Colab.
- Couldn't be reached from this computer on December 30, so not verified: gluebenchmark.com, marp.app, chinalawtranslate.com, crewai.com.

## Test repositories that can be deleted (all private, in ContextLab)

`eliza-llm-course-jeremymanning`, `spam-classifier-llm-course-jeremymanning`, `embeddings-llm-course-jeremymanning`, `customer-service-bot-llm-course-jeremymanning`, `gpt-llm-course-jeremymanning`. Test commits were also added to `final-project-llm-course-team-99`, which already existed.

## Next: make the assignments need understanding (asked for on December 30)

Jeremy wants a one-shot attempt by Claude's or OpenAI's flagship to earn about 75% or less, so that students need to understand the material. The test submissions above earned 86 to 96 (they weren't strict one-shots). Design to be agreed before any changes. Assignment 1 is released January 13.
