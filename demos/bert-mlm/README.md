# Fill in the blank with BERT

Students hide words in a sentence and see what BERT guesses. Seven tabs, each reachable by link:

| Address | What it shows |
|-|-|
| `#hide` | Press words to hide them; top five guesses, and the chance of any word you type |
| `#sides` | The same blank guessed from the left side, the right side, and both; which words mattered |
| `#swap` | Two sentences that differ by a word, including Winograd pairs and negation |
| `#several` | Separate guesses that clash ("new beach") against filling one blank at a time ("new york") |
| `#steps` | Hiding 15% to 100% of a passage and filling it in one go or step by step (text diffusion) |
| `#jobs` | Pronouns by job, next to the share of women in each job in the United States |
| `#models` | BERT (2018) and ModernBERT (2024) on the same sentences |

Used with Lectures 18, 19 and 21.

## Files

- `js/text.js`: splits a sentence into words that can be hidden
- `js/masked-lm.js`: model choices, token handling, probabilities
- `js/analysis.js`: the experiments, with no page code
- `js/remote.js`, `js/worker.js`: running the model outside the page's own thread
- `js/ui.js`, `js/views.js`, `js/app.js`: the page

Models load through `../shared/js/model-loader.js` when the visitor asks. They run in a worker (`js/worker.js`), which keeps the page responsive and frees the memory when the visitor switches models. Both use 4-bit weights (`q4f16`): BERT 97 MB, ModernBERT 142 MB. Over 40 sentences these stay closer to the 16-bit files than the 8-bit ones do (see `js/masked-lm.js`). ModernBERT gives every word the same score on WebGPU at this precision, so it runs on the CPU.

Workforce figures (`JOBS` in `js/views.js`) are 2025 annual averages from the U.S. Bureau of Labor Statistics, [Current Population Survey, table 11](https://www.bls.gov/cps/cpsaat11.htm).

Tests: `npm run test:bert-mlm`
