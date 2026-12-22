# Attention, up close

Five short parts on attention, for Lectures 15 and 18:

1. **Work it out** (`#arithmetic`): queries, keys and values for four words with numbers you can edit, every step from dot product to result, switches for √H scaling and the causal mask, and a mode that hides the answers. Below it, an experiment on why scores are divided by √H.
2. **Real heads** (`#heads`): every head of MiniLM, BERT or GPT-2 at once, on 24 stored sentences or your own.
3. **Two models** (`#compare`): where each layer looks (back, itself, ahead, markers) in two models side by side.
4. **Heads with jobs** (`#jobs`): every head scored on eight jobs, averaged over the sentences, or judged by a single one.
5. **A caution** (`#caution`): attention from [MASK] next to what happens when a token is hidden from BERT.

Everything but your own sentence works without a model download. Texts are limited to 24 tokens. One model is in memory at a time.

## Where the numbers come from

- **Stored maps** (`data/*.u8`, `data/*.json`, `data/gaps.json`): computed by `scripts/build-maps.mjs` from GPT-2's 32-bit weights and the 16-bit weights of BERT and MiniLM, then rounded to 1/255. Run the script again after changing the text of a sentence; labels can change freely.
- **Your own sentence**: the published ONNX files do not return attention, so `js/graph.js` adds a few bytes to the end of the file that list each layer's softmax result as an output. No weights change, and the browser's cache keeps the original file, which other demos can share. GPT-2 comes from the transformer demo (`../transformer/js/gpt2.js`), whose file already reports its attention weights, so its download is shared too. This demo also uses drawing helpers and `softmax` from that folder.

| Model | Download | Attention that lands elsewhere, compared with the precise weights (average, worst head) |
|-|-|-|
| MiniLM, 8-bit | 24 MB | 4%, 8% |
| BERT, 4-bit (`q4f16`) | 97 MB | 5%, 12% |
| GPT-2, 8-bit (built by `../transformer/scripts/build_gpt2.py`) | 133 MB | 0.4%, 2% |

BERT's 4-bit file is both smaller and closer than its 8-bit file, which badly distorts layer 12. The page shows how far each head is off when it reads your own sentence, and warns above 10%.

Known limits: 24 short sentences give only a rough ranking of heads. The labels for the three language jobs (`js/sentences.js`) were written for this demo and compared with a second, independent labeling of 18 sentences. Hiding a token puts BERT in a situation it never met in training.

Tests: `npm run test:attention` checks the arithmetic, the stored maps, what the page says about particular heads, and the real downloaded files.
