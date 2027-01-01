# Four kinds of embeddings, side by side

Used with Lectures 11 (word embeddings), 12 (contextual embeddings), and 14 (cognitive models). The same sentences go through
TF-IDF word counts, averaged GloVe word vectors, averaged BERT token vectors and a MiniLM sentence vector.

## Sections

1. **Which is closer?** Eight examples (no words in common, word order, negation, an exact number and others), or your own sentences. Each score is shown against what random pairs score with the same method.
2. **One word, many meanings.** "Bank", "cells", "bat" and "spring" in several sentences, at each of BERT's 12 layers, next to the one GloVe vector.
3. **Compared with people.** Rank correlation with human ratings of 500 sentence pairs, computed on the page, which differences could be chance, the pairs where each method is furthest off, and the pairs where a simpler method beats MiniLM.
4. **Which should I use?** What each method gives you, costs, and is good for.

Everything works from stored results. New sentences need GloVe (9 MB, from `../analogies/data/`), MiniLM (46 MB on
the GPU, 23 MB on the CPU) or BERT (97 MB, shared with the masked language model demo).

## Notes

- Sentence vectors are averages: over the words GloVe knows, or over all tokens of BERT's last layer, including `[CLS]` and `[SEP]`.
- The published BERT file does not report its inner layers. `js/inspect-bert.js` adds a few bytes to the end of the file so that it does; the weights are unchanged.
- `isn't` counts as `is not`, because the shortened GloVe list has no `n't`.
- TF-IDF uses how many of the 3,000 Wikipedia articles in `../topic-modeling/data/` contain each word.
- On a computer whose graphics card returns wrong numbers, the page notices and uses the CPU.

## Data and licenses

- `data/sentences.json`, `data/sentences.i8`: 500 pairs drawn at random with a fixed seed from [SICK](https://aclanthology.org/L14-1314/) (Marelli and others, 2014), taken from [mteb/sickr-sts](https://huggingface.co/datasets/mteb/sickr-sts), with the vectors of all sentences in 8 bits. SICK is under [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/), which also covers this selection. The repository's MIT license does not cover these two files. Attribution and changes: `data/LICENSES.txt`. People rated how *related* the sentences are, not whether they mean the same.
- `data/words.i8`: BERT vectors of the example words at 13 levels. `data/word-counts.json`: article counts.
- After changing `js/examples.js`, rebuild with `scripts/build.mjs` (its header lists what it needs).

Tests: `npm run test:embeddings-comparison`. The expected numbers come from `python3 tests/embeddings-comparison-reference.py`.
