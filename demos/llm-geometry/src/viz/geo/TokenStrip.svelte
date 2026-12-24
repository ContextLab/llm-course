<script lang="ts">
  import type { GeoTokenizeResult } from "../../lib/dataClient";

  // Tokenization strip: one chip per token, <unk> substitutions visibly marked
  // (spec acceptance 2.4), truncation indicator when the prompt exceeds the
  // 50-token context window.
  interface Props {
    result: GeoTokenizeResult | null;
  }
  let { result }: Props = $props();
</script>

{#if result && result.tokens.length > 0}
  <div class="strip" data-testid="geo-tokenize-strip">
    {#each result.tokens as t, i (i)}
      {#if t.unk}
        <span
          class="chip unk"
        >{t.text}<small>&lt;unk&gt;</small></span>
      {:else}
        <span class="chip">{t.text}</span>
      {/if}
    {/each}
    {#if result.truncated}
      <span class="chip trunc" >… cut at 50 tokens</span>
    {/if}
    <span class="meta">{result.tokens.length} {result.tokens.length === 1 ? "token" : "tokens"}</span>
  </div>
  {#if result.n_unk > 0}
    <p class="note">
      The model does not know the {result.n_unk === 1 ? "word" : "words"} marked &lt;unk&gt;, because
      {result.n_unk === 1 ? "it is" : "they are"} not among its 1,000 words. It reads every unknown word as the same token.
    </p>
  {/if}
  {#if result.truncated}
    <p class="note">This model reads at most 50 tokens. The attention map uses the first 50. The arrows use the end of your prompt.</p>
  {/if}
{/if}

<style>
  .strip {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.28rem;
  }
  .chip {
    font-family: var(--mono);
    font-size: 0.88rem;
    padding: 0.14rem 0.42rem;
    border-radius: 7px;
    background: var(--bg-elev-2);
    border: 1px solid var(--border);
    color: var(--text);
    white-space: pre;
  }
  .chip.unk {
    background: color-mix(in srgb, var(--bad) 10%, transparent);
    border: 1px dashed var(--bad);
    color: var(--bad);
    display: inline-flex;
    align-items: baseline;
    gap: 0.3rem;
  }
  .chip.unk small {
    font-size: 0.82rem;
    opacity: 0.85;
    letter-spacing: 0.03em;
  }
  .chip.trunc {
    background: color-mix(in srgb, var(--warn) 12%, transparent);
    border-color: color-mix(in srgb, var(--warn) 55%, transparent);
    color: var(--warn-text);
  }
  .note {
    margin: 0;
    font-size: 0.95rem;
    color: var(--text-dim);
  }
  .meta {
    margin-left: 0.3rem;
    font-size: 0.88rem;
    color: var(--text-dim);
    font-family: var(--mono);
  }
</style>
