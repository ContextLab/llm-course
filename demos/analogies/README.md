# Word analogy explorer

Used in Lecture 11 (word embeddings). Solve analogies such as *man : king :: woman : ?* with real
word vectors and see when and why they work.

## Sections

1. **Which vectors?** GloVe (loaded first) or Word2Vec (downloaded when chosen), 9 MB each.
2. **Solve an analogy.** Ten nearest words, with or without leaving out the typed words, and what changed.
3. **Is it really a parallelogram?** The best flat view (PCA) or a random one, with the similarity of the arrows measured in all 300 dimensions.
4. **How often does it work?** 700 questions from the Word2Vec test set, scored with the leave-out rule, without it, and with no arithmetic.
5. **Which words are close together?** Nearest words by cosine similarity.
6. **What else did the vectors pick up?** Similarity to *man* minus similarity to *woman*, against the range of all words, and the well-known stereotyped analogies with and without the leave-out rule.

## Vectors

| Set | Learned from | Original size | Here |
|-|-|-|-|
| GloVe 6B, 300 dimensions | Wikipedia 2014 and Gigaword 5, about 6 billion words | 400,000 words | 30,076 words |
| Word2Vec, 300 dimensions | Google News, about 100 billion words | 3 million words and phrases | 30,071 words |

Both keep the 30,000 most common words plus those the test set and examples need, rounded to 8 bits. About 50
slurs and crude words are left out. `data/build_vectors.py` rebuilds the files from the original downloads
and documents each choice.

Rounding moves a similarity by about 0.0005 on average (0.004 at most in 200,000 random pairs). Trimming the word list
matters more: some examples get a different answer from the full Word2Vec list, which also holds phrases.

Licenses, as listed in the gensim-data catalog: GloVe is under the Open Data Commons Public Domain Dedication (PDDL).
For the Google News vectors the catalog says "not found".

## Code

- `js/embeddings.js`: vector arithmetic, nearest words, analogies
- `js/geometry.js`: PCA and random views
- `js/scoreboard.js`: the analogy test
- `js/vectors.js`: downloading the vectors
- `js/picture.js`, `js/app.js`: drawing and the page itself

No libraries are needed. Run the page from a web server (`python3 -m http.server`), not from a `file://` address.

Tests: `npm run test:analogies`, `python3 tests/test-demo11-embeddings.py`, `python3 tests/test-demo11-integration.py`
(the last one recomputes answers in plain Python).
