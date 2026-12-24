# Topic modeling studio

Three ways to find themes in a pile of documents, all computed in the browser: LSA (truncated SVD), LDA (collapsed Gibbs sampling) and BERTopic (sentence embeddings, UMAP, HDBSCAN, class-based TF-IDF).

## What you can do

- Watch LDA topics form: the model is saved at sweeps 0, 1, 2, 3 … 200, and every view can be scrubbed or replayed.
- Open an article, see the topic of each word, and click a word for the counts and odds behind its topic.
- Change K, alpha, beta, sweeps or the random start, and compare runs side by side (perplexity, coherence, topics per document, words per topic).
- Look up similar words in LSA space with 2 to 100 dimensions.
- See 3,000 articles on a UMAP map, grouped by BERTopic.
- Try your own text on a finished model, or bring your own documents.

## Files

- `js/text.js` words, stop words, stemming, vocabulary; `js/lda.js`, `js/lsa.js`, `js/bertopic.js` the methods; `js/metrics.js` coherence, distances and the topic map
- `js/worker.js` runs them off the main thread; `js/app.js` the page; `js/charts.js` drawing
- `js/vendor/umap-js.js` umap-js 1.4.0 (Apache 2.0), kept here so that the page needs no CDN
- `data/wikipedia-corpus.json` 3,000 articles by the contributors to Wikipedia ([CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/); titles are in the file), each cut at 2,000 characters
- `data/sample-docs.js` loads collections and holds three small sets of made-up snippets
- `data/embeddings.bin` all-MiniLM-L6-v2 embeddings of the built-in collections. After changing a collection, rebuild with `node demos/topic-modeling/scripts/build-embeddings.mjs`

## Notes

- The sentence encoder (23 MB on the CPU, 45 MB on the GPU) is downloaded only when BERTopic meets text of your own.
- On a laptop, the default runs on Wikipedia take about 4 seconds (LDA), 3 (LSA) and 10 (first BERTopic run).
- Differences from the BERTopic library: HDBSCAN uses leaf selection with `min_samples` 5, and new text is matched to the average embedding of each topic.
- Tests: `npm run test:topic-modeling`
