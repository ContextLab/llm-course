<script lang="ts">
  import { reducedMotion } from "../../lib/motion";
  import { view } from "../../lib/stores";

  // The reference tab. Its equations and numbers restate the code in geoEngine/,
  // lexEngine/ and staticClient/arch.ts: if one of those changes, change the matching
  // sentence here. tests/unit/archStaticFacts.test.ts checks some of them.

  const SECTIONS = [
    { id: "terms", label: "Terms and symbols" },
    { id: "arch", label: "The four real models" },
    { id: "geo", label: "The model on a sphere" },
    { id: "lex", label: "The nursery-rhyme model" },
    { id: "vacancy", label: "The word-replacement experiment" },
    { id: "real", label: "What is computed where" },
    { id: "limits", label: "Known limits" },
    { id: "refs", label: "Sources" },
  ];

  // Move the reading position, not just the page: without the focus change, the next Tab
  // press would jump back up to this list. The headings carry tabindex="-1" for that.
  function jump(id: string): void {
    const target = document.getElementById(id);
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  }
</script>

<section class="viz panel info" data-testid="info-view">
  <header>
    <h2>Reference</h2>
    <p class="lede">
      This tab explains the terms and equations used on the others, and says what is computed live,
      what was computed in advance and what is simplified. You do not need to read it from start to
      end. Pick a section:
    </p>
    <nav class="toc" aria-label="Sections">
      {#each SECTIONS as s (s.id)}
        <button onclick={() => jump(s.id)}>{s.label}</button>
      {/each}
    </nav>
  </header>

  <h3 id="terms" tabindex="-1">Terms and symbols</h3>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="tblwrap" role="group" aria-label="terms" tabindex="0">
    <table class="tbl">
      <tbody>
        <tr><th scope="row">token</th><td>The unit a model reads and writes. In the four real models it is a word or a piece of a word. In the two small models it is a whole word or a punctuation mark.</td></tr>
        <tr><th scope="row">vocabulary</th><td>The list of tokens a model knows. Its size is written V.</td></tr>
        <tr><th scope="row">embedding</th><td>The vector (list of d numbers) that stands for a token. The matrix of all of them is E, with V rows.</td></tr>
        <tr><th scope="row">residual stream</th><td>The running total for one token. It starts as the embedding, and each step adds its result to it. Written z.</td></tr>
        <tr><th scope="row">layer</th><td>One round of attention and feed-forward network. A model repeats it, with other weights each time.</td></tr>
        <tr><th scope="row">query, key, value</th><td>Three vectors that attention computes from each token's vector: what the token looks for, what it offers to be matched with, and what it hands on. The matrices that compute them are W_Q, W_K and W_V.</td></tr>
        <tr><th scope="row">head</th><td>One set of queries, keys and values with its own attention weights. Most models run several in each layer, side by side.</td></tr>
        <tr><th scope="row">projection</th><td>Multiplying a vector by a matrix of learned weights.</td></tr>
        <tr><th scope="row">feed-forward network (MLP)</th><td>The part of a layer after attention. It works on each token separately: a matrix, a curved function (the activation), and another matrix.</td></tr>
        <tr><th scope="row">attention weights</th><td>The matrix A. Row i says how token i shares its attention among itself and the tokens before it. Each row adds up to 1.</td></tr>
        <tr><th scope="row">softmax</th><td>Turns any list of scores into positive numbers that add up to 1: softmax(x)_i = exp(x_i) / Σ_j exp(x_j).</td></tr>
        <tr><th scope="row">score (logit)</th><td>The number a model gives to each token of its vocabulary at the last step. A softmax turns the scores into probabilities.</td></tr>
        <tr><th scope="row">temperature</th><td>The scores are divided by it before the softmax. Low values favor the most probable tokens, and high values even out the chances.</td></tr>
        <tr><th scope="row">loss</th><td>How surprised the model is by the real next token: minus the natural logarithm of the probability it gave to that token, averaged over tokens. Also called cross-entropy.</td></tr>
        <tr><th scope="row">nat</th><td>The unit of the loss, because it uses the natural logarithm. One nat less means the model gave the right token e ≈ 2.72 times the probability.</td></tr>
        <tr><th scope="row">logit lens</th><td>Applying a model's last step to the residual stream of an earlier layer, to see what it would predict there.</td></tr>
      </tbody>
    </table>
  </div>

  <h3 id="arch" tabindex="-1">The four real models</h3>
  <p class="para">
    The <button class="linklike" onclick={() => view.set("architecture")}>Architecture tab</button> shows models that people have published and use. The diagram was
    made by running each model once and recording every step that changed the data. So it also shows
    steps without weights, which drawings often leave out: the softmax, the residual adds and the
    rotation of the queries and keys.
  </p>
  <h4>How they differ from the transformer in the lecture</h4>
  <ul class="para">
    <li><b>They have only a decoder.</b> There is no encoder, and no cross-attention.</li>
    <li><b>The norm comes first.</b> Each vector is normalized before attention and before the feed-forward network. The first transformer normalized after them.</li>
    <li><b>They encode position in another way.</b> GPT-2 learns one embedding per position. The other three rotate queries and keys by an angle that depends on the position (see below).</li>
    <li><b>Three of them use RMS norm.</b> It divides a vector by the root mean square of its numbers. Layer norm, in GPT-2, also subtracts the mean.</li>
    <li><b>Three of them use a gated feed-forward network.</b> It has two matrices that widen the vector. One result, passed through the activation, is multiplied by the other.</li>
    <li><b>Heads can share keys and values.</b> In the diagram, open the key projection of Qwen2.5: it gives 128 numbers, and the query projection gives 896. The 14 query heads share 2 sets of keys and values. This is called grouped-query attention.</li>
    <li><b>All four use weight tying.</b> The matrix that turns tokens into vectors also scores the next token.</li>
  </ul>
  <h4>Attention</h4>
  <p class="para">In each head, with queries Q, keys K and values V of size d_h:</p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="eq" role="group" aria-label="equation" tabindex="0">
    A = softmax(Q Kᵀ / √d_h + mask), &nbsp; output = A V<br />
    <span class="note">mask is −∞ for later tokens, so their attention weight becomes 0</span>
  </div>
  <h4>Rotary position embedding (RoPE)</h4>
  <p class="para">
    The numbers of each query and key are taken in pairs. Pair k at position i is rotated by the
    angle i × θ_k, where θ_k gets smaller from pair to pair:
  </p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="eq" role="group" aria-label="equation" tabindex="0">
    (x, y) → (x cos iθ_k − y sin iθ_k, &nbsp; x sin iθ_k + y cos iθ_k)
  </div>
  <p class="para">
    When a query at position i meets a key at position j, only the difference i − j matters. So the
    model sees how far apart two tokens are. Values are not rotated.
  </p>
  <h4>The numbers in "Follow one text"</h4>
  <ul class="para">
    <li>They were recorded for six example prompts with each model, because the version of the models that runs in a browser does not give out its attention weights.</li>
    <li>The recording keeps at most the last 64 tokens of a prompt.</li>
    <li>The first token often has a much longer vector than the others, and many heads pay it a lot of attention. Most large language models do this. The chart cuts such bars off and draws them striped, so that the others stay visible.</li>
    <li>The colors of a whole weight matrix are averages over blocks of weights. When you zoom in, the page reads the exact values from the model's file on Hugging Face.</li>
  </ul>
  <h4>How the chat picks a token</h4>
  <p class="para">
    First, tokens that were already used are made a little less likely (a repetition penalty of
    1.1). At temperature 0 the model then takes the token with the highest score. Above 0:
  </p>
  <ol class="para">
    <li>the scores are divided by the temperature,</li>
    <li>only the 50 most probable tokens stay (top-k),</li>
    <li>of those, only the most probable ones that together reach 90% stay (top-p),</li>
    <li>one of them is drawn at random, according to its probability.</li>
  </ol>
  <p class="para">A reply has at most 128 tokens.</p>

  <h3 id="geo" tabindex="-1">The model on a sphere</h3>
  <p class="para">
    Pictures of word embeddings usually squeeze hundreds of numbers into two or three, and lose
    much on the way. The model on the <button class="linklike" onclick={() => view.set("geometry")}>Geometry tab</button> was built and trained with three numbers per
    token, so nothing has to be squeezed. Its embeddings have length 1 and lie on a sphere. The
    residual stream does not stay on the sphere: it moves through the space around it.
  </p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="tblwrap" role="group" aria-label="facts about the model" tabindex="0">
    <table class="tbl">
      <tbody>
        <tr><th scope="row">size</th><td>4 layers, 1 head, d = 3, feed-forward width 12, 1,003 tokens, at most 50 tokens at a time; 3,651 weights</td></tr>
        <tr><th scope="row">training text</th><td><i>Alice's Adventures in Wonderland</i>, in lower case, split into words and punctuation marks</td></tr>
        <tr><th scope="row">training</th><td>30 passes with the Adam optimizer, learning rate 0.02, batches of 64 stretches of text</td></tr>
        <tr><th scope="row">extra rule</th><td>A second term in the loss (weight 0.3) pushes the embeddings apart, so they spread over the sphere (Wang and Isola, 2020). After every step they are rescaled to length 1.</td></tr>
        <tr><th scope="row">result</th><td>a loss of 4.88. Guessing at random scores ln 1,003 ≈ 6.91.</td></tr>
      </tbody>
    </table>
  </div>
  <h4>Next-word arrows</h4>
  <p class="para">For each token v, the page adds v to the end of your prompt and runs the model. The arrow is</p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="eq" role="group" aria-label="equation" tabindex="0">
    at temperature 0: &nbsp; E[u] − E[v], &nbsp; u = the most probable next token<br />
    above 0: &nbsp; E[u] − E[v] for each of the most probable tokens u, colored by its probability
  </div>
  <p class="para">
    The arrows depend on your prompt. Change it, and all 1,003 are computed again.
  </p>
  <h4>Attention force</h4>
  <p class="para">
    M. J. Latifi Jebelli's paper <a href="https://arxiv.org/abs/2607.13295" target="_blank" rel="noopener">On Transformer Dynamics</a>
    describes tokens as particles, and attention as the forces between them. The page draws
  </p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="eq" role="group" aria-label="equation" tabindex="0">
    <b class="k-thin">thin arrows</b>: &nbsp; W_V x, &nbsp; for every embedding x<br />
    <b class="k-force">orange arrows</b>: &nbsp; F_i = {"Σ_{j≤i}"} A_ij v_j, &nbsp; for every token i of your prompt
  </div>
  <p class="para">
    A matrix M is called antisymmetric if Mᵀ = −M. Then M x is always at a right angle to x, so the
    arrow runs along the surface of the sphere. "Swirl only" uses the antisymmetric part of W_V,
    which is (W_V − W_Vᵀ)/2. The orange arrows are sums of value vectors from several places, so they
    need not run along the surface. The page draws only the part that does:
  </p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="eq" role="group" aria-label="equation" tabindex="0">
    F_i − (F_i · x_i) x_i, &nbsp; with x_i the embedding of token i
  </div>
  <p class="para">The largest part it leaves out, the largest |F_i · x_i|, is printed below the sphere.</p>
  <h4>What the colors mean</h4>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="tblwrap" role="group" aria-label="colors on the sphere" tabindex="0">
    <table class="tbl">
      <tbody>
        <tr><td><span class="sw tok"></span> green dots</td><td>the 1,003 token embeddings</td></tr>
        <tr><td><span class="sw dim"></span> to <span class="sw hi"></span> thin arrows</td><td>gray is weak and violet is strong: probability for next-word arrows, length for value vectors</td></tr>
        <tr><td><span class="sw force"></span> orange arrows</td><td>the total push of attention on each token of the prompt</td></tr>
        <tr><td><span class="sw path"></span> blue path</td><td>the tokens of the prompt in order</td></tr>
        <tr><td><span class="sw last"></span> last dot</td><td>the last token of the prompt</td></tr>
      </tbody>
    </table>
  </div>
  <h4>Changing it</h4>
  <ul class="para">
    <li><b>Editing a weight</b> makes a new model. The original is kept.</li>
    <li><b>Fine-tuning</b> uses plain gradient descent with learning rate 0.01, for 100 steps unless you change it.</li>
    <li><b>Training from scratch</b> uses the same method on your text, with 12 passes unless you change it, and builds a new vocabulary from it. So token number 17 is a different word in each model, and a saved file has to contain the vocabulary as well as the weights.</li>
  </ul>

  <h3 id="lex" tabindex="-1">The nursery-rhyme model</h3>
  <p class="para">
    The <button class="linklike" onclick={() => view.set("lexicon")}>Lexicon tab</button> trains a model on <i>The Real Mother Goose</i> (1916), without the
    header and license that Project Gutenberg adds. Capital letters are changed to small ones, and
    punctuation is left out. The text then has 16,000 words, 2,211 of them different, in 3,071 lines.
  </p>
  <h4>The word lists</h4>
  <ul class="para">
    <li>
      <b>Dolch.</b> Edward Dolch published 220 words in 1936 that he thought children should
      recognize on sight, and 95 nouns in a separate list. The split of the 220 into school grades
      came later. The lists here have 40, 92, 133, 220 and 314 words, and each contains the one before.
    </li>
    <li>
      <b>Most common words.</b> The words that appear most often in the training text, in the same
      five sizes.
    </li>
  </ul>
  <p class="para">
    With 314 words, the Dolch list covers 60.8% of the text and the most common words cover 70.7%.
    The second list has an advantage, because it was made from this very text. With the Dolch list,
    only 215 of the 3,071 lines can be read in full.
  </p>
  <h4>The effective rank</h4>
  <p class="para">
    The effective rank tells you about how many directions the embeddings spread over. It is
    computed after subtracting the average embedding:
  </p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="eq" role="group" aria-label="equation" tabindex="0">
    p_i = σ_i² / Σ_j σ_j², &nbsp; effective rank = exp(−Σ_i p_i ln p_i)<br />
    <span class="note">σ_i is the i-th singular value of the embedding matrix</span>
  </div>
  <p class="para">
    It can be at most the smaller of V − 1 and d. It also grows with the number of words when the
    weights are random. So compare it with the random model in the chart, and do not read it alone.
  </p>

  <h3 id="vacancy" tabindex="-1">The word-replacement experiment</h3>
  <p class="para">
    What does a model know about a word? It can know the word itself, from having seen it before. And
    it can use the words around it. Lewis Carroll's poem "Jabberwocky" leaves a reader only the
    second: "'Twas brillig, and the slithy toves did gyre and gimble in the wabe." The experiment
    does the same to any text. It keeps the grammar words, the endings, the punctuation and the
    lines, and replaces the content words.
  </p>
  <h4>A model trained from scratch</h4>
  <p class="para">
    On the <button class="linklike" onclick={() => view.set("lexicon")}>Lexicon tab</button>, each word is only the number of a row in a table. If every word is
    always replaced by the same new word, the rows keep their places and only the labels change. The
    training is then exactly the same calculation, so the two loss curves are equal to the last
    digit. This model learns all it knows about a word from its neighbors.
  </p>
  <h4>A model that already knows English</h4>
  <p class="para">
    The last part of the <button class="linklike" onclick={() => view.set("architecture")}>Architecture tab</button> does this with a trained model. It compares three versions
    of a text, and measures the loss only on the grammar words, which are the same in all three:
  </p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="eq" role="group" aria-label="equation" tabindex="0">
    loss(real words swapped) − loss(original) &nbsp;= the cost of nonsense<br />
    loss(made-up words) − loss(real words swapped) &nbsp;= the extra cost of unknown words, at most
  </div>
  <p class="para">
    "At most", because made-up words are also split into more tokens than real ones, and that alone
    can make a text harder to predict. With GPT-2 at full precision, on the six excerpts from
    <i>The Real Mother Goose</i>, the first cost is 0.69 nats and the second is 0.29 nats. So for
    these texts, the nonsense costs the model more than the unknown words do.
  </p>
  <h4>What the version in your browser can measure</h4>
  <p class="para">
    To make the download smaller, the browser uses models whose weights are rounded to 8 bits. This
    changes the loss a little. In earlier tests the differences were off by up to 0.054, 0.073 and 0.110 nats,
    so the page shows them with an error of ±0.2 nats. Those tests used an earlier version of the
    word swap, and have not been repeated with this one. The page does not show what the rounding makes unreliable:
  </p>
  <ul class="para">
    <li>the loss of a single version, or of a single excerpt</li>
    <li>the difference between made-up and swapped words, which is about as small as the error</li>
    <li>any result from fewer than 700 grammar-word tokens</li>
  </ul>

  <h3 id="real" tabindex="-1">What is computed where</h3>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="tblwrap" role="group" aria-label="what is computed where" tabindex="0">
    <table class="tbl">
      <thead><tr><th scope="col">What you see</th><th scope="col">Where it comes from</th></tr></thead>
      <tbody>
        <tr><th scope="row">Architecture: diagram, attention, probabilities</th><td>computed in advance by running the real models on six example prompts</td></tr>
        <tr><th scope="row">Architecture: weight matrices</th><td>overview computed in advance; the zoomed view is read from the model's file on Hugging Face</td></tr>
        <tr><th scope="row">Architecture: chat and experiment</th><td>computed in your browser, by the real model with weights rounded to 8 bits</td></tr>
        <tr><th scope="row">Geometry</th><td>the original model was trained in advance; everything else is computed in your browser</td></tr>
        <tr><th scope="row">Lexicon</th><td>everything is computed in your browser</td></tr>
      </tbody>
    </table>
  </div>
  <p class="para">
    Your text is not sent anywhere. The page downloads models and datasets from Hugging Face, which
    can see which ones you ask for.
  </p>

  <h3 id="limits" tabindex="-1">Known limits</h3>
  <ul class="para">
    <li>The two small models are for looking inside, not for good writing. What you see in them need not hold for large models.</li>
    <li>Leaving a tab stops a training run on it. The page asks you first.</li>
    <li>Models you make are gone when you close the page, unless you save them to a file.</li>
    <li>The word replacement works with the letters a to z. On the Architecture tab, a text with words such as "café" is refused, because only a part of the word would be replaced.</li>
    <li>Endings and stress patterns are found by simple spelling rules, which are sometimes wrong.</li>
    <li>The same settings give the same trained model on this page. Another program with the same settings would give a similar model, not an identical one.</li>
  </ul>

  <h3 id="refs" tabindex="-1">Sources</h3>
  <ul class="para links">
    <li>This is the course's copy of <a href="https://github.com/ContextLab/llm-geometry" target="_blank" rel="noopener">ContextLab/llm-geometry</a>, which also has the Python code that trained and recorded the models.</li>
    <li>A. Vaswani and others (2017), <a href="https://arxiv.org/abs/1706.03762" target="_blank" rel="noopener">Attention Is All You Need</a>: the first transformer.</li>
    <li>J. Su and others (2021), <a href="https://arxiv.org/abs/2104.09864" target="_blank" rel="noopener">RoFormer: Enhanced Transformer with Rotary Position Embedding</a>: RoPE.</li>
    <li>M. J. Latifi Jebelli (2026), <a href="https://arxiv.org/abs/2607.13295" target="_blank" rel="noopener">On Transformer Dynamics</a>: attention as a force.</li>
    <li>T. Wang and P. Isola (2020), <a href="https://arxiv.org/abs/2005.10242" target="_blank" rel="noopener">Understanding Contrastive Representation Learning through Alignment and Uniformity on the Hypersphere</a>: the term that spreads the embeddings.</li>
    <li>E. W. Dolch (1936), <a href="https://doi.org/10.1086/457353" target="_blank" rel="noopener">A Basic Sight Vocabulary</a>, The Elementary School Journal 36(6), 456–460: the word lists.</li>
    <li>Texts from Project Gutenberg: <a href="https://www.gutenberg.org/ebooks/11" target="_blank" rel="noopener">Alice's Adventures in Wonderland</a>, <a href="https://www.gutenberg.org/ebooks/10607" target="_blank" rel="noopener">The Real Mother Goose</a> and <a href="https://www.gutenberg.org/ebooks/12" target="_blank" rel="noopener">Through the Looking-Glass</a>, which contains "Jabberwocky".</li>
  </ul>
</section>

<style>
  .info {
    padding: 1.2rem 1.4rem 2rem;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    max-width: 62rem;
  }
  h2 {
    margin: 0;
    font-size: 1.25rem;
    letter-spacing: -0.01em;
  }
  .lede {
    margin: 0.45rem 0 0;
    font-size: 0.95rem;
    line-height: 1.65;
    color: var(--text-dim);
  }
  .toc {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    margin-top: 0.9rem;
  }
  .toc button {
    background: var(--bg-elev-2);
    border: 1px solid var(--border);
    color: var(--text-dim);
    border-radius: 999px;
    padding: 0.22rem 0.7rem;
    font-size: 0.88rem;
  }
  .toc button:hover {
    color: var(--accent);
    border-color: var(--accent);
  }
  h3 {
    margin: 1.7rem 0 0.2rem;
    font-size: 1.02rem;
    scroll-margin-top: 1rem;
    padding-bottom: 0.35rem;
    border-bottom: 1px solid var(--border);
  }
  /* The TOC focuses the heading it jumps to; a sighted keyboard user has to be able to
     see where they landed. */
  h3:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 5px;
    border-radius: 4px;
  }
  .para {
    margin: 0.45rem 0 0;
    font-size: 0.92rem;
    line-height: 1.68;
    color: var(--text-dim);
  }
  .para b {
    color: var(--text);
    font-weight: 600;
  }
  ul.para {
    padding-left: 1.15rem;
  }
  ul.para li {
    margin: 0.35rem 0;
  }
  ul.para li::marker {
    color: var(--accent);
  }
  a {
    color: var(--accent);
    text-decoration: none;
    border-bottom: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  }
  a:hover {
    border-bottom-color: var(--accent);
  }
  .eq {
    font-family: var(--mono);
    font-size: 0.92rem;
    color: var(--text);
    background: var(--bg-elev-2);
    border-left: 2px solid var(--accent);
    border-radius: 0 8px 8px 0;
    padding: 0.6rem 0.85rem;
    margin: 0.6rem 0 0.2rem;
    /* nowrap is what makes overflow-x mean anything: without it a long line reflows
       mid-formula on a phone and reads as two equations instead of scrolling. */
    white-space: nowrap;
    overflow-x: auto;
    line-height: 1.9;
  }
  .eq:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .eq .note {
    color: var(--text-dim);
  }
  .eq b {
    font-weight: 600;
    color: var(--text);
  }
  /* A key that names a colour must be printed in it — `.eq b`'s violet is the colour of
     the OTHER field's bright arrows, which made the amber label actively misleading. */
  .eq b.k-force { color: var(--warn-text); }
  .eq b.k-thin { color: var(--accent-2-text); }
  .tblwrap {
    /* The scroll container, NOT the table: `display: block` on a <table> strips its
       implicit table role, so headers stop associating with cells for assistive tech.
       tabindex makes the overflow reachable without a mouse. */
    overflow-x: auto;
    margin-top: 0.6rem;
  }
  .tblwrap:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .tbl {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.92rem;
  }
  .tbl th {
    text-align: left;
    font-size: 0.88rem;
    color: var(--accent);
    padding: 0.35rem 0.6rem;
    border-bottom: 1px solid var(--border);
    white-space: nowrap;
  }
  .tbl td {
    padding: 0.42rem 0.6rem;
    border-bottom: 1px solid var(--border);
    color: var(--text-dim);
    line-height: 1.55;
    vertical-align: top;
  }
  /* A row whose two runtime columns say the same thing says it once, across both — the
     Lexicon Lab is byte-identical in either mode, and splitting that into two identical
     cells would invite a reader to hunt for a difference that does not exist. */
  /* The one cell of the 2×2 this instrument occupies: marked in the table rather than
     described underneath it, so the claim and the picture cannot drift apart. */
  .links li {
    margin: 0.45rem 0;
  }
  /* Legend swatches: the exact colours GeoScene paints with, so the key cannot drift
     into describing one colour while the scene draws another. */
  .sw {
    display: inline-block;
    width: 0.72rem;
    height: 0.72rem;
    border-radius: 3px;
    vertical-align: -1px;
    margin-right: 0.15rem;
  }
  .sw.tok { background: var(--accent); }
  .sw.dim { background: var(--border); }
  .sw.hi { background: var(--accent-2); }
  .sw.force { background: var(--warn); }
  .sw.path { background: var(--path); }
  .sw.last { background: var(--text); }
  .info h4 { margin: 1.4rem 0 0.2rem; }
  ol.para { padding-left: 1.4rem; }
</style>
