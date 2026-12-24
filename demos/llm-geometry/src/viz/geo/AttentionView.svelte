<script lang="ts">
  import type { GeoTrace } from "../../lib/dataClient";
  import SegmentedControl from "../../lib/SegmentedControl.svelte";
  import MatrixHeatmap from "../../lib/MatrixHeatmap.svelte";

  // Attention view: the real (row-stochastic, causal) T×T attention matrix of each
  // layer for the current prompt, plus the model's top-10 next-token predictions.
  interface Props {
    trace: GeoTrace | null;
  }
  let { trace }: Props = $props();

  let layer = $state(0);
  const tokenLabels = $derived(trace ? trace.tokens.map((t, i) => `${i}: "${t.text}"`) : undefined);
  const att = $derived(trace?.layers[layer]?.attention ?? null);
  const topk = $derived(trace?.logits_topk ?? null);
  const maxProb = $derived(topk ? Math.max(...topk.probs, 1e-9) : 1);
</script>

<div class="panel-body" data-testid="geo-attention">
  <div class="head">
    <h3>Attention and predictions</h3>
    {#if trace}
      <SegmentedControl
        testid="geo-attention-layer"
        label="Layer of the attention map"
        value={String(layer)}
        onSelect={(v) => (layer = Number(v))}
        options={trace.layers.map((l) => ({ value: String(l.layer), label: `Layer ${l.layer}` }))}
      />
    {/if}
  </div>

  {#if trace && att}
    <div class="cols">
      <div class="att">
        <p class="hint">
          <b>Who attends to whom.</b> Each row is one token of your prompt, and shows how it
          shares its attention among itself and the tokens before it. A row adds up to 100%. The
          upper right is empty because a token cannot look ahead.
        </p>
        <div class="att-scroll">
          <MatrixHeatmap values={att} rowLabels={tokenLabels} colLabels={tokenLabels} maxCanvasPx={420} scale="weight" />
        </div>
      </div>
      <div class="preds">
        <p class="hint">
          <b>What comes next.</b> The ten most probable tokens after "{trace.tokens[trace.tokens.length - 1]?.text}",
          from the whole model at temperature 1. The bars are drawn relative to the first one.
        </p>
        {#if topk}
          <ol class="bars">
            {#each topk.ids as id, i (id)}
              <li>
                <span class="tok">{topk.texts[i]}</span>
                <span class="bar-track"><span class="bar" style={`width:${(topk.probs[i] / maxProb) * 100}%`}></span></span>
                <span class="prob">{(topk.probs[i] * 100).toFixed(1)}%</span>
              </li>
            {/each}
          </ol>
        {/if}
      </div>
    </div>
  {:else}
    <p class="hint">Type a prompt above to see its attention and the model's predictions.</p>
  {/if}
</div>

<style>
  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(220px, 0.8fr);
    gap: 1rem;
    align-items: start;
  }
  @media (max-width: 760px) {
    .cols {
      grid-template-columns: 1fr;
    }
  }
  .att,
  .preds {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
  }
  .att-scroll {
    max-width: 100%;
    overflow: auto;
  }
  .hint {
    font-size: 0.88rem;
    color: var(--text-dim);
  }
  .bars {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .bars li {
    display: grid;
    grid-template-columns: 6.5rem 1fr 3.8rem;
    align-items: center;
    gap: 0.5rem;
  }
  .tok {
    font-family: var(--mono);
    font-size: 0.88rem;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: pre;
  }
  .bar-track {
    height: 9px;
    border-radius: 999px;
    background: var(--bg-elev-2);
    overflow: hidden;
  }
  .bar {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: var(--accent-grad);
  }
  .prob {
    font-family: var(--mono);
    font-size: 0.88rem;
    color: var(--text-dim);
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
</style>
