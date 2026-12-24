# Part-of-speech tagging

Tags each word of a text as you type, with rules and, after a download, with a neural network. The two can be compared word by word. The page also draws the grammar of a sentence and finds names.

## Files

- `js/text.js` splits text and tags it with the rules of [compromise](https://github.com/spencermountain/compromise)
- `js/neural-parser.js` ELECTRA-small tagger and dependency parser, [shonenash/electra-small-tagger-parser](https://huggingface.co/shonenash/electra-small-tagger-parser) (30 MB, pinned to one revision)
- `js/neural-ner.js` names, [onnx-community/distilbert-NER-ONNX](https://huggingface.co/onnx-community/distilbert-NER-ONNX) (66 MB)
- `js/tagsets.js` the Universal and Penn tags; `js/diagrams.js` arcs and trees; `js/app.js` the page
- `data/wikipedia-passages.json` the openings of 500 articles by the contributors to Wikipedia ([CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/); titles are in the file), each cut at 1,000 characters
- `scripts/evaluate.mjs` measures both taggers on the English Web Treebank; the accuracy figures on the page come from it

Tests: `npm run test:pos-tagging`
