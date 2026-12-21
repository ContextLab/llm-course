# Text embeddings explorer

Shows sentence embeddings (384 numbers per text) as a 2D or 3D map, and measures what the map gets wrong. Used with Lecture 13 (dimensionality reduction) and Lecture 11.

## What it does

- **Collections.** 630 Wikipedia openings of 14 kinds, 2,000 random Wikipedia articles, 50 invented headlines, 30 invented film opinions, and two sets of made-up numbers (pure noise, and three balls whose sizes and distances are known). Their embeddings ship with the page, so nothing has to be downloaded first.
- **PCA, t-SNE and UMAP**, computed in a web worker while the points move on screen. Perplexity, number of neighbors, minimum distance and the starting position can be changed.
- **Scores.** Share of nearest neighbors kept, rank correlation of all pairwise distances, and, for PCA, the share of variance. Every picture is added to a table for comparison.
- **Picking a point** draws lines to its ten nearest neighbors in all 384 dimensions and gives their rank in the picture.
- **Your own text** is embedded in the browser by `Xenova/all-MiniLM-L6-v2` (46 MB on a GPU, 23 MB on a CPU, loaded on request).
- **Clusters** by k-means, hierarchical clustering or DBSCAN, on the embeddings or on the picture, with silhouette scores for k = 2 to 20.

## Links to a particular picture

Add any of these to the address: `data` (`things`, `encyclopedia`, `headlines`, `films`, `noise`, `balls`), `method` (`pca`, `tsne`, `umap`), `dims` (`2`, `3`), `perplexity`, `neighbors`, `min-dist`. Example: `?data=noise&method=tsne&dims=2&perplexity=2`.

## Files

- `js/dimension-reducer.js`: PCA (exact), t-SNE (exact, scikit-learn defaults), UMAP (umap-learn defaults, PCA start)
- `js/clustering.js`, `js/measures.js`, `js/words.js`: clustering, scores, typical words of a cluster
- `js/worker.js`: runs the calculations; `js/map-view.js`: the canvas; `js/datasets.js`: the collections; `js/app.js`: the page
- `data/<name>.json` holds the texts and their source, `data/<name>.i8` the embeddings (one signed byte per number). `scripts/embed.mjs` rebuilds the `.i8` files from the `.json` files.

Test with `npm run test:embeddings`. It compares PCA, t-SNE, UMAP and the clustering methods with scikit-learn and umap-learn on the shipped data (`tests/embeddings-reference.py`).

Wikipedia text is by its contributors, shortened here, under [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/). The 630 texts and their 14 kinds come from the [DBpedia classification dataset](https://huggingface.co/datasets/fancyzhx/dbpedia_14) (CC BY-SA 3.0).
