<script lang="ts">
  import { onDestroy } from "svelte";
  import Explain from "../../lib/Explain.svelte";
  import { get } from "svelte/store";
  import {
    archModelId,
    archPrompt,
    archSystemPrompt,
    archTemperature,
    archMaxNewTokens,
  } from "../../lib/explorerStores";
  import { client, type ArchGenerateResult, type ArchGeneratedToken } from "../../lib/dataClient";
  import { showTip, hideTip } from "../../lib/tooltip";
  import { MODEL_FACTS, downloadSize, plainError, tokenTip } from "./archShared";
  import RuntimeStatus from "../../lib/RuntimeStatus.svelte";
  import { rove } from "../../lib/rove";

  // One question, one reply. The reply is drawn token by token by the model running in
  // the browser, and each token explains how likely it was. Running it again draws again.
  let busy = $state(false);
  let error = $state("");
  let result = $state<ArchGenerateResult | null>(null);
  let forModel = $state(""); // replies are model-specific — drop them when the model changes
  /**
   * The temperature the reply on screen was drawn at, kept with it: the slider describes
   * the next reply, so the explanations of this one must not read the slider.
   */
  let forTemperature = $state(0);

  $effect(() => {
    const m = $archModelId;
    if (result && forModel !== m) {
      result = null;
      error = "";
    }
  });

  let seq = 0;
  async function generate(): Promise<void> {
    const my = ++seq;
    const m = get(archModelId);
    busy = true;
    error = "";
    try {
      const sys = get(archSystemPrompt).trim();
      const temperature = get(archTemperature);
      const r = await client.archGenerate({
        model_id: m,
        prompt: get(archPrompt),
        system_prompt: sys ? sys : null,
        temperature,
        max_new_tokens: get(archMaxNewTokens),
      });
      if (my !== seq) return;
      result = r;
      forModel = m;
      forTemperature = temperature;
    } catch (e) {
      if (my !== seq) return;
      error = plainError(e);
    } finally {
      if (my === seq) busy = false;
    }
  }

  // Special tokens (e.g. <|im_end|>, <|endoftext|>) are template control markers,
  // not model prose — render them as a subtle small pill (keeping the probability
  // tooltip) instead of leaking the raw marker into the reply text.
  const SPECIAL_TOKEN_RE = /^<\|[^|]+\|>$/;
  function isSpecial(text: string): boolean {
    return SPECIAL_TOKEN_RE.test(text);
  }
  function specialLabel(text: string): string {
    return text.slice(2, -2); // "<|im_end|>" -> "im_end"
  }

  // The temperature handed to `tokenTip` is `forTemperature` — the one this reply was
  // drawn at — never the live slider. The slider describes the NEXT run; the reply
  // describes the last one.
  const tip = (t: ArchGeneratedToken): string => tokenTip(t, forTemperature);
  /** True once the slider has moved away from what the reply on screen was drawn at. */
  const staleTemperature = $derived(result !== null && $archTemperature !== forTemperature);

  /** Likely tokens are underlined in green, unlikely ones in red. */
  const probColor = (p: number): string =>
    `color-mix(in srgb, var(--accent) ${Math.round(Math.max(0, Math.min(1, p)) * 100)}%, var(--bad))`;

  let ready = $state(false); // the current model is downloaded and running
  const isBase = $derived($archModelId === "gpt2");
</script>

<section class="panel chat" aria-labelledby="chat-h">
  <h2 id="chat-h">Ask the model yourself</h2>
  <p>
    The model picks one token at a time and adds it to the text, until it stops or reaches the
    limit. It runs in your browser: your text is not sent anywhere. Each reply is computed from
    your prompt alone, without earlier ones.
  </p>
  {#if isBase}
    <p data-testid="arch-base-note">
      GPT-2 is a <b>base model</b>: it continues your text and does not answer it. Try the start of
      a sentence, such as “The capital of France is”.
    </p>
  {/if}

  <div class="fields">
    <div class="control">
      <label for="arch-prompt"><b>Your prompt</b></label>
      <textarea
        id="arch-prompt"
        rows="3"
        data-testid="arch-prompt"
        bind:value={$archPrompt}
        placeholder="Type a question or the start of a sentence"
      ></textarea>
    </div>
    <div class="control">
      <label for="arch-system"><b>System prompt</b> (optional)</label>
      <textarea
        id="arch-system"
        rows="3"
        data-testid="arch-system-prompt"
        bind:value={$archSystemPrompt}
        placeholder="Instructions that come before your prompt, such as: Answer in one word."
      ></textarea>
    </div>
    <label class="control">
      <span><b>Temperature: {$archTemperature.toFixed(2)}</b></span>
      <input
        type="range"
        min="0"
        max="1.6"
        step="0.05"
        data-testid="arch-temperature"
        bind:value={$archTemperature}
      />
      <span class="small">At 0 the model always takes the most likely token. Higher values give unlikely tokens a better chance.</span>
    </label>
    <label class="control">
      <span><b>At most {$archMaxNewTokens} tokens</b></span>
      <input type="range" min="8" max="128" step="4" bind:value={$archMaxNewTokens} />
      <span class="small">Longer replies take longer to compute.</span>
    </label>
  </div>

  <div class="go">
    <button data-testid="arch-generate" disabled={busy || !$archPrompt.trim()} onclick={() => void generate()}>
      {busy
        ? "Working"
        : !ready
          ? `Download the model (${downloadSize($archModelId)}) and reply`
          : result
            ? "Reply again"
            : "Reply"}
    </button>
    <RuntimeStatus bind:ready {busy} />
  </div>
  {#if !$archPrompt.trim()}<p class="small">Type a prompt first.</p>{/if}
  {#if error}
    <div class="err" role="alert" data-testid="arch-error">
      <span>{error}</span>
      <button class="retry" onclick={() => void generate()}>Try again</button>
    </div>
  {/if}
  {#if result}
    <!-- prettier-ignore -->
    <div class="reply" data-testid="arch-reply" role="group" aria-label={`Reply of ${MODEL_FACTS[forModel]?.name ?? forModel}. Arrow keys move through the tokens.`} use:rove>{#each result.tokens as t, i (i)}<span
          class="tok"
          class:special={isSpecial(t.text)}
          data-rove
          role="note"
          tabindex="-1"
          aria-label={tip(t)}
          style:border-bottom-color={isSpecial(t.text) ? undefined : probColor(t.prob)}
          onmousemove={(e) => showTip(e, tip(t))}
          onmouseleave={hideTip}>{isSpecial(t.text) ? specialLabel(t.text) : t.text}</span>{/each}</div>
    <p class="small" data-testid="arch-reply-meta">
      {result.tokens.length} tokens at temperature {forTemperature.toFixed(2)}.
      {result.finish_reason === "eos"
        ? "The model ended the reply itself, with a special end token."
        : "It stopped at your limit of tokens."}
      Point at a token to see how likely it was and what else the model considered. A red underline
      marks an unlikely token.
    </p>
    {#if staleTemperature}
      <p class="small stalenote" data-testid="arch-temp-stale">
        You moved the slider to {$archTemperature.toFixed(2)}. This reply was made at
        {forTemperature.toFixed(2)}. Click “Reply again” to use the new value.
      </p>
    {/if}
  {/if}
  <Explain title="How the next token is chosen">
    <p>
      The model gives each token in its vocabulary a score. First, tokens that are already in the
      text have their scores lowered by a factor of 1.1, which reduces repetition. At temperature 0
      the highest score wins. Otherwise the scores are divided by the temperature, all but the 50
      best tokens are dropped, and of those only the most likely ones that together reach 90% are
      kept. Then a softmax turns the scores into probabilities, and one token is drawn at random.
    </p>
    <p>
      The percentages you see when you point at a token are computed before that repetition and
      cut-off step. “Chance of being drawn” uses your temperature. The top 5 is what the model gives at temperature 1.
    </p>
    <p>
      To keep the download small, the weights are rounded to 8 bits. The replies can therefore
      differ a little from those of the original model.
    </p>
  </Explain>
</section>

<style>
  .chat { padding: var(--spacing-lg); display: flex; flex-direction: column; gap: var(--spacing-md); }
  h2 { font-size: 1.5rem; }
  p { margin: 0; max-width: 800px; }
  b { color: var(--text); }
  .small { font-size: 0.9rem; color: var(--text-dim); }
  .fields { display: grid; grid-template-columns: 1fr 1fr; gap: var(--spacing-md) var(--spacing-lg); }
  .go { display: flex; align-items: center; flex-wrap: wrap; gap: var(--spacing-md); }
  .err { display: flex; align-items: center; flex-wrap: wrap; gap: var(--spacing-md); color: var(--bad); }
  .retry { background: var(--bg-elev-2); color: var(--text); border: 1px solid var(--divider-color); }
  .reply {
    padding: var(--spacing-md); background: var(--bg); border: 1px solid var(--border);
    border-radius: var(--radius-md); color: var(--text); line-height: 1.9;
    white-space: pre-wrap; overflow-wrap: anywhere;
  }
  .tok { border-bottom: 2.5px solid transparent; cursor: help; }
  .tok:hover { background: var(--bg-elev-2); }
  .tok.special {
    font-family: var(--mono); font-size: 0.8rem; color: var(--text-dim); border: 1px solid var(--divider-color);
    border-radius: 999px; padding: 0.05rem 0.5rem; margin-left: 0.3rem;
  }
  .stalenote { color: var(--warn-text); }
  @media (max-width: 760px) {
    .fields { grid-template-columns: 1fr; }
    .chat { padding: var(--spacing-md); }
  }
</style>
