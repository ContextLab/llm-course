# Marimo book and grader: pilot (2026-12-21)

Jeremy wants marimo-book (https://marimobook.org) for tutorials and marimo-grader (https://marimograder.org) for assignments, replacing GitHub Classroom.
Both are by Luke Chang; the grader already runs at https://grader.dartbrains.org with Dartmouth sign-in. It serves one course (DartBrains) but supports more.

## Works
- `book/`: ELIZA tutorial with Assignment 1 attached. Build with `cd book && marimo-book build` (marimo 0.25.2, marimo-book 0.1.48). Not deployed.
- Tested against a grader run locally from Luke's repository: published Assignment 1, opened the student copy, signed in, submitted. The grading worker was not run.
- Publish command: `grader publish eliza.py --server URL --offering COURSE/TERM --slug eliza --title "ELIZA chatbot" --no-autograde --notebook-points 100 --due 2027-01-25T23:59:59-05:00`
- Whole-notebook submission takes a rubric on the assignment page, which suits how these assignments are graded.

## Left
- An offering on a grading server, with https://context-lab.com among its allowed origins (needed to submit from inside the book page). Only a platform administrator can create one.
- `marimo convert` handles the other 17 notebooks; diffusion_demo has 3 cells it cannot parse. After converting: return names that later cells use, guard cells that run before the student's answer exists (`mo.stop`), replace `input()` loops, remove Colab text.
- Instructor notebooks with solutions or hidden tests belong in a private repository.
- Tutorials that need a GPU or large models: build without running them, or save outputs first.
- Replace GitHub Classroom text: the six assignment READMEs, assignments/README.md, admin/canvas-content.md, github-tutorial.md, scripts/build-pages.py (Accept button). Colab links in slides.
- molab notebooks can be opened by anyone who has the link; GPUs there are granted to verified academic users.
- Late policy: the grader marks late work but does not apply the 10% per week deduction.
