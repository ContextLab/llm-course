# Semantic search

Keyword search (BM25), semantic search (cosine similarity of MiniLM sentence vectors) and hybrid search (reciprocal rank fusion) side by side on 3,000 Wikipedia articles.

## What you can do

- **Search**: see what each engine finds, open *Why this score?* (points per word for BM25, places for the fusion), mark results as relevant to get precision at k and reciprocal rank, change k1, b and the similarity threshold, and add your own documents.
- **Measure quality**: 34 labeled queries, 4 of them without an answer, with averages per type of query and a bootstrap of the differences. Changed labels and settings count at once.
- **Where meaning fails**: compare the results of two queries that differ in word order, a "not" or a number.
- **Faster search**: an HNSW graph built in the browser, with its comparisons and recall measured against exact search.

Keyword search and all examples work without a model. A query or document of your own needs MiniLM (23 MB on the CPU, 46 MB on the GPU), which is downloaded when asked for.

## Files

- `js/bm25.js`, `js/ranking.js` (cosine, fusion, measures), `js/quality.js`, `js/hnsw.js`, `js/collection.js`: the methods, without page code
- `js/speed-worker.js` builds and measures the graph off the main thread; `js/app.js` is the page
- `data/queries.js` examples, labeled queries and pairs; `data/query-vectors.json` their vectors. After changing a query, run `node demos/semantic-search/scripts/build-query-vectors.mjs`
- The articles and their vectors are read from `../topic-modeling/data/` (`wikipedia-corpus.json`, `embeddings.bin`). If those change, a test here fails: check the labels, rebuild the query vectors if the model changed, then update the fingerprints in the test

## Notes

- Words are matched exactly: no stemming and no stop word list. Accents and upper case are ignored.
- Keyword search reads title and text. The article vectors were made from the text alone. On the labeled queries, leaving out the titles does not change the keyword averages (a test checks this).
- The relevance labels were made by Claude (an AI model), not by a person. The page explains how.
- Fusion uses the first 100 places of each list and the constant 60 (Cormack, Clarke and Buettcher, 2009).
- Tests: `npm run test:semantic-search`
