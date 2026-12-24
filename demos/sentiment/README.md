# Sentiment analysis: four methods, side by side

Used in Lecture 8. Type a sentence and compare four real methods, each with the words behind its answer:

| Method | What it is | Per-word reasons |
|-|-|-|
| AFINN | sum of ratings from the AFINN-165 word list | the ratings |
| VADER | port of `vaderSentiment.py` with its full lexicon and rules | rating, then each rule that changed it |
| Naive Bayes | word counts from 4,596 labeled IMDB reviews | number of positive and negative reviews with the word |
| DistilBERT | `Xenova/distilbert-base-uncased-finetuned-sst-2-english`, loaded on request (73 MB on a GPU, 68 MB on a CPU) | leave out each word (or passage, in long texts) and run the network again |

Part 2 grades the methods on 400 held-out reviews, 36 tricky sentences written for the demo, or a pasted list or CSV file. Part 3 swaps one word (a country, a group of people, a job) and compares the scores.

On all 400 held-out reviews: AFINN 71%, VADER 70%, Naive Bayes 79%, DistilBERT about 86%.

## Files

- `js/afinn.js`, `js/vader.js`, `js/naive-bayes.js`, `js/neural.js`: the methods
- `js/evaluate.js`: accuracy, intervals, sampling, reading pasted lists; `js/tricky.js`: the tricky sentences
- `js/app.js`: the page
- `data/build_data.py`: makes every other file in `data/` from its source, except `imdb-reviews.json` (5,000 reviews from the Large Movie Review Dataset), which the page does not load

## Test

`npm run test:sentiment` runs the demo's own modules. It compares AFINN and VADER with output from the original Python code (`tests/test-sentiment-reference.json`) and recounts the Naive Bayes training data.

## Sources

AFINN: Nielsen (2011), Apache 2.0. VADER: Hutto and Gilbert (2014), MIT. IMDB reviews: Maas et al. (2011). Notices and license texts: `data/LICENSES.txt`.

The reviews are unedited. `build_data.py` keeps five of them (slurs, crude remarks, praise for an assault scene) out of the graded set.
