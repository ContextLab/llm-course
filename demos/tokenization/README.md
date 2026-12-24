# Tokenization explorer

Shows how real tokenizers cut text into tokens. Used in Lecture 6.

## Views

- **Compare tokenizers**: type any text and see it cut by GPT-2 (BPE), BERT (WordPiece) and T5 (SentencePiece unigram). GPT-4o and Qwen3 are downloaded when they are added. Tokens can be shown as text, as vocabulary entries (`Ġ`, `▁`, `##`) or as ID numbers, with or without special tokens. Each card also turns its tokens back into text, to show whether anything was lost.
- **What costs more**: token counts for one statement in ten languages, and characters per token for several kinds of text. All counts are made in the page.
- **How BPE works**: learn merges from a text one step at a time, by pair frequency (BPE) or by the WordPiece score from the lecture, then cut a new word with them. Or replay GPT-2's 50,000 merges on a text; the result is compared with the real tokenizer on the page.
- **Vocabulary**: search, filter and sort every entry of each vocabulary, including special tokens.

Link to a view with `#compare`, `#cost`, `#bpe` or `#vocabulary`, and to a text with `?text=...`.

## Files

- `js/bpe.js`: BPE and WordPiece training, and GPT-2's encoding algorithm (no DOM)
- `js/tokenizers.js`: the list of tokenizers, loading, and turning tokens into readable text
- `js/examples.js`: example texts and the notes about them
- `js/app.js`, `js/bpe-view.js`, `js/vocabulary-view.js`, `js/ui.js`: the page

The tokenizer files come from the Hugging Face Hub through `../shared/js/model-loader.js`: 5.2 MB for the first three, 9.7 MB for GPT-4o and 9.1 MB for Qwen3. No neural network is run.

## Details worth knowing

- When learning merges, equal pairs are decided by which comes first in the text, and learning stops when no pair occurs twice. Other implementations break ties differently.
- Google never published how BERT's WordPiece vocabulary was trained. The score used here is the one usually given for it.
- The language samples are Article 1 of the Universal Declaration of Human Rights.

## Tests

`npm run test:tokenization` imports the modules above, runs them on the real tokenizer files, and checks every claim that the page makes about its examples. The first run downloads about 24 MB. `tests/test-tokenization-reference.json` holds the token IDs that the Python library `tokenizers` 0.22.1 gives for 276 varied texts; the page's tokenizers must match them, apart from three listed library differences.
