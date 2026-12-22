# Possible errors in the original tutorials (for Jeremy; nothing here was changed)

Found while converting the notebooks to marimo. Jeremy asked for compatibility fixes only (2026-12-22).

## classification
- Part 7: "10.8%" variance is of a 50-dimension reduction; of the full data it is 1.5%.
- Error analysis: the "pushing toward WRONG class" list includes words that favor the right class; negatives print "+-0.024".
- "Plateaus around 1478" is a fixed position, not computed. The "90% baseline" line is not a baseline (guessing gives 25%); bars start at 0.85.
- Exercise 2 asks about high counts, but every count shown is 1.
- Cross-validation leaves out Part 2's `sublinear_tf`. The network has no random seed.

## embeddings
- The analogies "should give" queen, stick and school; none appear.
- Part 6 promises LDA but compares only LSA and Word2Vec. "hospital" is missing from the cluster plot (not in the top 1,000 words).
- Word2Vec also trains on the test documents. LDA topics vary with the number of processor cores.
- Gensim prints about 10 harmless red "Exception ignored" lines.

## dimred
- Windows, politics and religion all get the short label "misc".
- "Pre-computed clusters": BERTopic clusters again (27-28 topics against 24 clusters), differently each run.
- "Subset of documents": all 6,902 are used. t-SNE is a learning objective but is never applied. MDS (Exercise 2) is very slow on the full data.
