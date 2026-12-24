<script lang="ts">
  /**
   * Generation, with the in-budget guarantee stated where you can check it (FR-605).
   *
   * The logits of `GENERATION_BANNED_IDS` are set to −∞ before sampling, and the model's
   * vocabulary IS the budget — so every word it emits is a budget word by construction.
   * There is no trie, no post-filter, and no filtering step that could be wrong: the
   * source project's word-boundary trie emitted run-together tokens like `" hameat"`,
   * which is precisely the class of bug a word-level budget cannot have.
   *
   * `<eos>` is deliberately NOT banned — it is how the model ends a line.
   *
   * The model and the vocabulary always arrive as a pair, and `generate` refuses a
   * mismatched one outright — a model can only be sampled with the vocabulary its ids
   * mean something in.
   */
  import {
    DEFAULT_MAX_NEW_TOKENS,
    DEFAULT_TEMPERATURE,
    GENERATION_BANNED_IDS,
    LexModel,
    LexVocab,
    MAX_NEW_TOKENS,
    SPECIAL_TOKENS,
    generate,
    tokenize,
  } from "../../lib/lexEngine";
  import { errorText } from "../../lib/errorText";
  import Explain from "../../lib/Explain.svelte";
  import type { Provenance } from "./provenance";

  interface Props {
    model: LexModel | null;
    vocab: LexVocab | null;
    /** What these weights are: untrained, trained, or either of those hand-edited. */
    provenance: Provenance;
  }
  let { model, vocab, provenance }: Props = $props();

  /** One phrase per state, so the header never names weights that are not running. */
  const sourceHint = $derived(
    {
      trained: "This text comes from the model you trained.",
      untrained: "Nothing has been trained yet, so the words come out in random order. Train the model above and compare.",
      unrecorded: "This text comes from a model in a file that does not record whether it was trained.",
      "edited-trained": "This text comes from your trained model with hand-edited weights.",
      "edited-untrained": "Nothing has been trained yet, and the weights are hand-edited, so the words come out in random order.",
      "edited-unrecorded": "This text comes from a model loaded from a file, with hand-edited weights.",
    }[provenance],
  );

  let prompt = $state("");
  let temperature = $state<number>(DEFAULT_TEMPERATURE);
  let maxNewTokens = $state<number>(DEFAULT_MAX_NEW_TOKENS);
  let seed = $state(0);
  let output = $state<{ text: string; words: string[] } | null>(null);
  let error = $state("");
  let busy = $state(false);

  const bannedNames = GENERATION_BANNED_IDS.map((id) => SPECIAL_TOKENS[id]).join(", ");

  /**
   * A prompt is tokenized against the budget like any other text, so out-of-budget words
   * in it become `<unk>`. Saying so beats letting somebody wonder why `sarsaparilla` had
   * no effect.
   */
  const promptOov = $derived.by(() => {
    const v = vocab;
    if (!v || !prompt.trim()) return [];
    // The engine's own tokenizer and membership test, so this agrees with what the model
    // will actually be handed rather than approximating it with a second regex.
    return [...new Set(tokenize(prompt).filter((t) => !v.has(t)))];
  });

  function run(): void {
    if (!model || !vocab) return;
    error = "";
    busy = true;
    try {
      const r = generate(model, vocab, { prompt, temperature, maxNewTokens, seed });
      output = { text: r.text, words: r.words };
    } catch (e) {
      // Drop the previous sample too: the engine now REFUSES to generate from weights
      // that have left float32 range (an edit of `1e40`, or a `×2` preset applied often
      // enough), and leaving the last good text on screen would put an "in budget by
      // construction" caption beside a model that can no longer produce anything.
      output = null;
      error = errorText(e);
    } finally {
      busy = false;
    }
  }
</script>

<div class="panel-body" data-testid="lex-sample">
  <h3>4. Let it write</h3>
  <p class="panel-note">
    The model writes one word at a time, and each word is added to what it reads next. {sourceHint}
  </p>
  <div class="controls">
    <label class="prompt">
      <span class="ctl-label">Beginning (optional)</span>
      <input type="text" data-testid="lex-prompt" bind:value={prompt} placeholder="Leave empty, or try: the little" />
    </label>
    <label class="slider">
      <span class="ctl-label">Temperature: <b>{temperature.toFixed(2)}</b></span>
      <input type="range" min="0" max="2" step="0.05" data-testid="lex-temperature" bind:value={temperature} />
    </label>
    <label class="slider">
      <span class="ctl-label">At most <b>{maxNewTokens}</b> tokens</span>
      <input type="range" min="5" max={MAX_NEW_TOKENS} step="5" data-testid="lex-max-tokens" bind:value={maxNewTokens} />
    </label>
    <label class="slider narrow">
      <span class="ctl-label">Random seed: <b>{seed}</b></span>
      <input type="range" min="0" max="99" step="1" data-testid="lex-gen-seed" bind:value={seed} />
    </label>
  </div>
  <div class="actions">
    <button data-testid="lex-generate" disabled={busy || !model || !vocab} onclick={run}>
      {busy ? "Writing…" : "Write"}
    </button>
    <span class="hint" data-testid="lex-inbudget-badge">
      {temperature === 0
        ? "At temperature 0 the model always takes the most probable word, so the result is the same each time."
        : "Change the seed to get another text from the same settings."}
    </span>
  </div>
  {#if promptOov.length > 0}
    <p class="oov" data-testid="lex-prompt-oov">
      Not on the model's word list, so read as <code>&lt;unk&gt;</code>:
      <b>{promptOov.slice(0, 12).join(", ")}</b>{promptOov.length > 12 ? `, and ${promptOov.length - 12} more` : ""}
    </p>
  {/if}
  {#if error}
    <div class="err" data-testid="lex-generate-error" role="alert">{error}</div>
  {/if}
  {#if output}
    <div class="output" data-testid="lex-output" role="status">
      <p class="text">{output.text}</p>
      <p class="meta">
        {output.words.length} {output.words.length === 1 ? "word" : "words"}, all from the model's
        list of {vocab?.budgetSize ?? 0}. A new line is where it chose <code>&lt;eos&gt;</code>.
      </p>
    </div>
  {/if}
  <Explain title="Why it never uses another word" hint="the output has one score per known token" testid="lex-explain-generation">
    <p>
      The last step of the model computes one score for each token it knows. A word that is not on
      the list has no score, so it can never be picked. The page also blocks
      <code>{bannedNames}</code>, which are not words. <code>&lt;eos&gt;</code> stays allowed and ends
      the line.
    </p>
    <p>
      The scores are divided by the temperature and turned into probabilities with a softmax. Then
      one token is drawn at random according to them.
    </p>
  </Explain>
</div>

<style>
  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    min-width: 0;
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
  }
  .hint {
    font-size: 0.88rem;
    color: var(--text-dim);
    line-height: 1.4;
  }
  .controls {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
    gap: 0.45rem 0.8rem;
    align-items: end;
  }
  .prompt {
    display: flex;
    flex-direction: column;
    gap: 0.24rem;
    grid-column: 1 / -1;
    min-width: 0;
  }
  .prompt input {
    font-family: var(--mono);
    font-size: 0.92rem;
  }
  .slider {
    display: flex;
    flex-direction: column;
    gap: 0.22rem;
    min-width: 0;
  }
  .slider.narrow {
    max-width: 12rem;
  }
  .ctl-label {
    font-size: 0.88rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-dim);
    font-weight: 600;
  }
  .ctl-label b {
    color: var(--text);
    font-variant-numeric: tabular-nums;
    text-transform: none;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .actions button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .oov {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.5;
    color: var(--warn-text);
  }
  .oov b {
    font-family: var(--mono);
  }
  .oov code {
    font-family: var(--mono);
  }
  .output {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 0.6rem 0.7rem;
  }
  .output .text {
    margin: 0;
    font-family: var(--mono);
    font-size: 0.92rem;
    line-height: 1.7;
    color: var(--text);
    overflow-wrap: anywhere;
  }
  .output .meta {
    margin: 0;
    font-size: 0.82rem;
    color: var(--text-dim);
    line-height: 1.5;
  }
  .output .meta code {
    font-family: var(--mono);
    color: var(--accent);
  }
  .err {
    background: color-mix(in srgb, var(--bad) 10%, transparent);
    color: var(--bad);
    border: 1px solid color-mix(in srgb, var(--bad) 30%, transparent);
    border-radius: 9px;
    padding: 0.45rem 0.6rem;
    font-size: 0.92rem;
  }
</style>
