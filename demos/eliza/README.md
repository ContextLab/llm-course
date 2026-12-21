# ELIZA

Weizenbaum's 1966 chatbot, running on the rules students get in Assignment 1 (`instructions.txt`). Used in Lectures 2 and 3. It loads no models and no external libraries.

## The three tabs

- **Chat**: talk to ELIZA. Each reply names the keyword behind it, and "How ELIZA got this" opens the full trace of that reply.
- **Rule Breakdown**: trace one sentence through every stage: pre-substitutions, ranked keywords, pattern matching, memory, decomposition, reassembly (including `goto`), post-substitutions, response. Pick another template to see what ELIZA would have said. This tab has its own memory and response positions, separate from the chat.
- **Live Rule Editor**: edit the rules in a form or as JSON, try a sentence on the draft, then press "Use these rules". Invalid drafts are refused with a reason, and the chat keeps the last rules that worked. Imports and exports JSON and the `instructions.txt` format, so students can load their own rule files.

Links can open a tab with a sentence in place: `?tab=breakdown&say=I+am+sad+about+my+mother`, `?tab=editor`.

## How it behaves

1. Lowercase the input and apply pre-substitutions, whole words, in one pass.
2. Split into clauses at punctuation and at "but". Take the first clause that produces a reply.
3. Sort the clause's keywords by rank, highest first. Ties keep the order they were typed.
4. Try each keyword's patterns in the order written until one matches. `*` is zero or more words; `@group` is one word from a synonym group. Both are captured and numbered.
5. Take that pattern's next response. Lists are used in order and then start over. `goto x` applies the patterns of keyword `x` to the same clause.
6. Apply post-substitutions to the captured words only, and fill in the template.

**Memory.** A pattern that starts with `$` saves the input, and the search carries on, so the immediate reply comes from the next pattern that matches. When nothing matches a later input, the oldest memory is removed and answered with the `$` pattern's own responses. If memory is empty, `xnone` answers.

## Files

| File | Contents |
|-|-|
| `data/eliza-rules.json` | The rules, equivalent to `assignments/eliza-llm-course/instructions.txt` (a test checks this) |
| `js/pattern-matcher.js` | Substitution, clauses, keywords, matching, assembly |
| `js/eliza-engine.js` | `trace()` works out a reply and records every step; `getResponse()` commits it |
| `js/rules-format.js` | Rule validation; reading and writing `instructions.txt` |
| `js/eliza-breakdown-renderer.js` | Draws a trace |
| `js/rule-editor.js`, `js/app.js` | The editor and the page |

The chatbot evolution demo imports `eliza-engine.js` and `eliza-breakdown-renderer.js`.

## Tests

From the repository root (needs the assignment submodule):

```bash
npm run test:eliza
npm run test:eliza:memory
node demos/eliza/tests/rule-coverage.test.js
node demos/eliza/test/eliza-tests.mjs
```
