# Slides brief (Winter 2027)

Goal: link the revised demos where they fit, make the corrections in `slide-fixes.md`, and leave every slide looking right.

Rules
- Read `CLAUDE.md` (slide workflow) and your lectures in full first. Edit only your own lectures' files. Do not commit; do not run git reset, checkout, restore or stash.
- Keep Jeremy's voice, structure, examples and running jokes. Change only what is wrong or what a demo link needs. No new policies or opinions. Lecture order, titles and dates stay.
- Same visual style: existing boxes (`note-box`, `tip-box`, `important-box`, `warning-box`, `example-box`, `definition-box`, with `data-title`), existing link wording and address style (see how Lectures 2, 4, 6 and 8 link to demos).
- Demo links: put each on the slide where the class would use it, with one concrete thing to try, checked in the demo itself (a real preset or deep link that shows what the slide says). One or two per lecture, more only if they clearly help; none is fine. Add to an existing slide when it fits; add a slide only when the activity deserves one.
- Corrections: verify each against the source named in `slide-fixes.md` before editing. If you find another factual error, fix it when you can cite evidence, otherwise report it.
- If a figure or animation shows a wrong number, do not redraw it: add a short caption or report it.
- Compile each changed deck: `cd slides/weekN && ../template_deck/compile.sh lectureN.md` (makes HTML and PDF). Then look at every changed slide and its neighbors as images at full size, in the HTML (autoscale.js runs there) and in the PDF: no overflow, no clipped box, text not much smaller than on similar slides, links readable. Use the existing scale classes when needed. Also click through the whole deck once for damage elsewhere.
- Local pages: http://127.0.0.1:8790/ serves the repository. Keep screenshots in your scratch folder, never in the repository.
- Check that every link you add opens (local copy for demos; the live site still has the old demos).
- Report, under 2,000 characters: per lecture, what changed (slide title and change), what you verified it against, what you left and why, and anything Jeremy must decide.
