# Marimo book and grader: pilot (2026-12-21)

Jeremy wants marimo-book (https://marimobook.org) for tutorials and marimo-grader (https://marimograder.org) for assignments, replacing GitHub Classroom.
Both are by Luke Chang; the grader already runs at https://grader.dartbrains.org with Dartmouth sign-in. It serves one course (DartBrains) but supports more.

## Works
- `book/`: ELIZA tutorial with Assignment 1 attached. Build with `cd book && marimo-book build` (marimo 0.25.2, marimo-book 0.1.48). Not deployed until the marimo pull request and PR 61 are merged.
- Tested against a grader run locally from Luke's repository: published Assignment 1, opened the student copy, signed in, submitted. The grading worker was not run.
- Publish command: `grader publish eliza.py --server URL --offering COURSE/TERM --slug eliza --title "ELIZA chatbot" --no-autograde --notebook-points 100 --due 2027-01-25T23:59:59-05:00`
- Whole-notebook submission takes a rubric on the assignment page, which suits how these assignments are graded.

## Converted (2026-12-22)
- All 13 tutorials (`book/content/`) and all six assignment notebooks (`book/content/assignments/`). Originals (.ipynb) are kept.
- GitHub Classroom and Colab instructions replaced in the READMEs, assignment pages, syllabus, Canvas text, slides and `admin/notebook-guide.md`. The sync-classroom workflow is removed. The six assignment repositories have a matching `marimo` branch.
- Book pages show saved outputs from `book/_rendered` (`mode: cached`), so the site build runs no notebooks. After changing a notebook: `cd book && marimo-book render`, look at the page, commit `_rendered`. `marimo-book render --check` tells whether they are current.
- The deploy workflow builds the book into /llm-course/book/.

## Rule for the notebooks (Jeremy, 2026-12-22)
- Keep the course content as written; change only what the new system needs. No added teaching text, and no solutions to assignments.
- Suspected errors in the originals are listed in `notebook-findings.md`, not fixed.

## Traps
- marimo-book flattens nested lists indented by fewer than four spaces, and does not draw `\boldsymbol` (use `\pmb`).
- Progress bars fill saved pages: render with `TQDM_DISABLE=1`; diffusers also needs `pipe.set_progress_bar_config(disable=True)`.
- transformers 5 has no question-answering pipeline, so encoder_applications pins `<5`.
- marimo-book needs a blank line before a list; without it the list runs into the paragraph (marimo itself does not mind).
- molab shows "[blocked]" for raw HTML anchors. Link to marimo's own heading ids.
- gensim does not install on Python 3.14; those notebooks say `<3.14`.
- datamapplot below 0.7.3 draws a blank map.

## Left
- Pull request 62 (`marimo` into `winter-2027`, draft). GitHub runs no checks on it, because the workflows only cover pull requests into `main`; the deploy steps passed when run locally.
- Undecided (asked 2026-12-22): working code in the ELIZA and GPT tutorials; Assignment 2 rubric total (115); which Assignment 5 weights count.
- An offering on a grading server, with https://context-lab.com among its allowed origins. Until then the sign-in and submit cells show "No grader server configured". Then add the server to each assignment's header and to `book.yml`.
- **molab sign-ups were closed on 2026-12-22**: https://molab.marimo.io/sign-up says "Sign ups are currently disabled ... join the waitlist". Forking and server runs need an account, so new students could not do the assignments there. No public notice explains it; contact is contact@marimo.io. Recheck before merging.
- Without an account, molab shows previews from any branch and runs notebooks in the browser (WebAssembly; add `/wasm` to the link), but does not save changes. The ELIZA tutorial and Assignment 1 ran this way. Notebooks that need PyTorch are not expected to. Server runs are still untested.
- Watch the 788 MB file in Assignment 3. GPUs there are granted to verified academic users.
- The Canvas site still has the old submission text; update it from admin/canvas-content.md if marimo is adopted.
- Instructor notebooks with solutions or hidden tests belong in a private repository.
- Material for MkDocs, which marimo-book uses, gets no fixes after May 5, 2027.

## Backup grader (2026-12-21 night)
- Plan A: Luke Chang hosts the course (Jeremy has written to him). Plan B: Jeremy's own server with Google sign-in. Last resort: Canvas uploads, already set up.
- Code: `~/marimo-grader`, branch `google-signin-late-penalty` (local only, not pushed). Setup steps: `docs/content/auth/google.md` there.
- Google sign-in matches the roster by email. Canvas has a NetID and a name-style address for each student; `grader set-emails` links them.
- Late work: 10% per week or part of a week. A regrade keeps the lateness of the work it replaces. No per-student extensions yet.
- Checked: full test suite, database upgrade on PostgreSQL 16, and Assignment 1 published, submitted late, rendered, graded and shown to the student in a browser. Not checked: a live Google sign-in (needs an OAuth client) or a real server.
- The production files pull Luke's published images; Plan B needs images built from this branch.
- `grader token NETID --offering ...` makes that person staff. Use the normal sign-in for students.
