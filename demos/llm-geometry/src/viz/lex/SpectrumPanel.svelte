<script lang="ts">
  /**
   * US-4 / FR-620..622 — the honest centrepiece.
   *
   * Effective rank is NEVER shown on its own here. Two things are drawn with it, always:
   *
   *   1. the `min(|V|−1, d)` ceiling — centring the matrix costs one dimension, so this
   *      is the largest rank the spectrum could possibly have;
   *   2. an UNTRAINED random-init model at the same shape — because effective rank climbs
   *      with |V| for random matrices too, and a staircase that looks like learning is
   *      often just that mechanical bound being approached.
   *
   * If the trained curve sits on the random one, that is the finding, and this panel is
   * built so you cannot miss it rather than so you cannot see it.
   *
   * Tied models report ONE spectrum, labelled tied — the source project logs the
   * embedding and the readout as separate spectra when tied, which is the same matrix
   * counted twice. Untied models genuinely have two, and both are drawn.
   */
  import { SPECTRUM_DISPLAY_K, type SpectrumResult } from "../../lib/lexEngine";
  import Explain from "../../lib/Explain.svelte";
  import type { Provenance } from "./provenance";

  /** The engine's own result type — `ceiling` is `min(V−1, d)`, computed there, not here. */
  type SpectrumView = SpectrumResult;

  interface Props {
    embedding: SpectrumView | null;
    readout: SpectrumView | null;
    baseline: SpectrumView | null;
    tied: boolean;
    /** What these weights are: untrained, trained, or either of those hand-edited. */
    provenance: Provenance;
    dModel: number;
    budgetSize?: number;
    vocabRows: number;
  }
  let { embedding, readout, baseline, tied, provenance, dModel, vocabRows }: Props =
    $props();

  const W = 320;
  const H = 110;

  /**
   * How many bars to draw. SPECTRUM_DISPLAY_K is the intended count, but the ceiling must
   * always be inside the drawn range or the line FR-622 requires would point off the
   * chart — so the range is widened to include it when necessary, never narrowed.
   * `ceiling = min(V−1, d) ≤ d = sigma.length`, so this can never exceed the data.
   */
  function barCount(s: SpectrumView): number {
    return Math.min(s.singularValues.length, Math.max(SPECTRUM_DISPLAY_K, Math.ceil(s.ceiling)));
  }

  /** Bars as a fraction of each matrix's OWN leading singular value: this compares the
   *  shape of two spectra, not their scale, which is what makes the overlay meaningful. */
  function normalized(s: SpectrumView, n: number): number[] {
    const top = s.singularValues[0] || 1;
    return Array.from({ length: n }, (_, i) => (s.singularValues[i] ?? 0) / top);
  }

  function baselinePath(s: SpectrumView, n: number): string {
    const vals = normalized(s, n);
    const step = W / n;
    // A stepped outline, so it reads as a reference curve rather than a second set of bars.
    return vals
      .map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(2)},${(H - v * H).toFixed(2)} L${((i + 1) * step).toFixed(2)},${(H - v * H).toFixed(2)}`)
      .join(" ");
  }

  const fmt2 = (x: number) => x.toFixed(2);

  /** Everything FR-622 insists on is present, or the rank numbers stay hidden. */
  const complete = $derived(embedding !== null && baseline !== null);
</script>

<div class="panel-body" data-testid="lex-spectrum">
  <h3>5. How many directions do the embeddings use?</h3>
  <p class="panel-note">
    Each token is a vector of {dModel} numbers. Do the tokens spread out over all {dModel}
    directions, or do they mostly differ along a few? The bars sort the directions by how much the
    tokens spread along each one. The outline is a model with random weights.
    <b>What to notice:</b> after training, how far do the bars move away from the outline?
  </p>
  {#snippet chart(s: SpectrumView, base: SpectrumView, label: string, testid: string)}
    {@const n = barCount(s)}
    {@const vals = normalized(s, n)}
    {@const step = W / n}
    <div class="chart-block" data-testid={testid}>
      <span class="chart-label">{label}</span>
      <div class="chart-wrap">
        <svg
          class="chart"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${label}: spread along the ${n} largest directions. Effective rank ${fmt2(s.effectiveRank)}, compared with ${fmt2(base.effectiveRank)} for random weights and at most ${s.ceiling}`}
        >
          {#each vals as v, i (i)}
            <rect
              class="bar"
              x={(i * step + step * 0.1).toFixed(2)}
              width={(step * 0.8).toFixed(2)}
              y={(H - v * H).toFixed(2)}
              height={(v * H).toFixed(2)}
            />
          {/each}
          <path class="baseline-path" d={baselinePath(base, n)} />
          <line class="ceiling" x1={((s.ceiling / n) * W).toFixed(2)} x2={((s.ceiling / n) * W).toFixed(2)} y1="0" y2={H} stroke-dasharray="5 4" />
          <line class="effrank" x1={((s.effectiveRank / n) * W).toFixed(2)} x2={((s.effectiveRank / n) * W).toFixed(2)} y1="0" y2={H} />
          <line class="effrank base" x1={((base.effectiveRank / n) * W).toFixed(2)} x2={((base.effectiveRank / n) * W).toFixed(2)} y1="0" y2={H} stroke-dasharray="2 3" />
        </svg>
      </div>
      <p class="axis">
        Directions 1 to {n}, largest first. Heights are relative to the first
        one.{#if n < s.singularValues.length}&nbsp;The {s.singularValues.length - n} smallest are not drawn.{/if}
      </p>
      <div class="stats">
        <div class="stat wide">
          <span class="k">Effective rank</span>
          <span class="v" data-testid={`${testid}-effrank`}>{fmt2(s.effectiveRank)}</span>
          <span class="d">
            About how many directions the tokens really use. Random weights of the same size score
            <b>{fmt2(base.effectiveRank)}</b>, and the most possible is <b>{s.ceiling}</b>.
          </span>
        </div>
        <div class="stat">
          <span class="k">Spread in the top 2 directions</span>
          <span class="v">{(s.fracVarTop2 * 100).toFixed(1)}%</span>
          <span class="d">top 10: {(s.fracVarTop10 * 100).toFixed(1)}%</span>
        </div>
        <div class="stat">
          <span class="k">Directions for 90% of the spread</span>
          <span class="v">{s.nDimsFor90pct}</span>
        </div>
        <div class="stat">
          <span class="k">Stable rank</span>
          <span class="v">{fmt2(s.stableRank)}</span>
        </div>
        <div class="stat">
          <span class="k">Participation ratio</span>
          <span class="v">{fmt2(s.participationRatio)}</span>
        </div>
      </div>
      {#if !(s.singularValues[0] > 0) || !Number.isFinite(s.effectiveRank)}
        <p class="degenerate" data-testid={`${testid}-degenerate`}>
          <b>All tokens are at the same point</b>, so there is no spread to measure.
        </p>
      {/if}
    </div>
  {/snippet}
  {#if !complete}
    <p class="waiting" data-testid="lex-spectrum-waiting">Building the model…</p>
  {:else if embedding && baseline}
    <div class="legend" data-testid="lex-spectrum-legend">
      <span class="key"><i class="sw bar"></i>this model</span>
      <span class="key"><i class="sw base"></i>random weights</span>
      <span class="key"><i class="sw eff"></i>effective rank</span>
      <span class="key"><i class="sw ceil"></i>most possible</span>
    </div>
    {#if tied}
      {@render chart(embedding, baseline, "Embeddings (also used to predict)", "lex-spectrum-embedding")}
    {:else}
      {@render chart(embedding, baseline, "Embeddings", "lex-spectrum-embedding")}
      {#if readout}
        {@render chart(readout, baseline, "Output matrix", "lex-spectrum-readout")}
      {/if}
    {/if}
    {#if provenance === "unrecorded" || provenance === "edited-unrecorded"}
      <p class="untrained" data-testid="lex-spectrum-unrecorded">
        These weights came from a file that does not record whether they were
        trained{provenance === "edited-unrecorded" ? ", and they were hand-edited since" : ""}. So a
        difference from random weights may or may not be the result of training.
      </p>
    {:else if provenance === "untrained"}
      <p class="untrained" data-testid="lex-spectrum-untrained">
        This model has not been trained, so the bars match the outline. Train it and look again.
      </p>
    {:else if provenance === "edited-untrained"}
      <p class="untrained" data-testid="lex-spectrum-edited-untrained">
        This model has not been trained, but its weights were hand-edited. Any difference from the
        outline comes from your edit.
      </p>
    {:else if provenance === "edited-trained"}
      <p class="untrained" data-testid="lex-spectrum-edited">
        These weights were hand-edited, so this is no longer the model as it was trained.
      </p>
    {/if}
  {/if}
  <Explain title="What effective rank means" hint="and why it needs a comparison" testid="lex-explain-spectrum">
    <p>
      The page subtracts the average embedding from every token and finds the directions along which
      the tokens differ most. This is a principal component analysis (PCA). A bar's height is a
      <b>singular value</b>: how much the tokens spread along that direction.
    </p>
    <p>
      The <b>effective rank</b> sums up all the bars in one number. If p₁, p₂, … are the shares of
      the total variance (each bar squared, divided by the sum of the squares), then
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="eq" role="group" aria-label="effective rank" tabindex="0">
      effective rank = exp(−Σ pᵢ ln pᵢ)
    </div>
    <p>
      It is 1 if all the spread is along one direction, and equals the number of directions if the
      spread is even. The <b>stable rank</b> (total variance divided by the largest) and the
      <b>participation ratio</b> (1 / Σ pᵢ²) answer the same question with more weight on the
      largest directions.
    </p>
    <p>
      The number alone can mislead. A longer word list gives a higher effective rank even with random
      weights, because more random points fill more directions. That is why the random model is always
      shown. The most possible is the smaller of d and one less than the number of tokens,
      here min({dModel}, {vocabRows - 1}).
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
  .waiting {
    margin: 0;
    font-size: 0.88rem;
    font-family: var(--mono);
    color: var(--text-dim);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    font-size: 0.82rem;
    color: var(--text-dim);
  }
  .key {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .sw {
    width: 14px;
    height: 3px;
    border-radius: 2px;
    display: inline-block;
  }
  .sw.bar {
    background: var(--accent);
  }
  .sw.base {
    background: var(--text-dim);
  }
  .sw.ceil {
    background: repeating-linear-gradient(90deg, var(--warn) 0 4px, transparent 4px 7px);
  }
  .sw.eff {
    background: var(--good);
  }
  .chart-block {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }
  .chart-label {
    font-size: 0.88rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--text-dim);
    font-weight: 600;
  }
  .chart-wrap {
    min-width: 0;
    overflow-x: auto;
  }
  .chart {
    width: 100%;
    min-width: 240px;
    height: 110px;
    display: block;
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 10px;
  }
  .bar {
    fill: var(--accent);
    opacity: 0.8;
  }
  .baseline-path {
    fill: none;
    stroke: var(--text-dim);
    stroke-width: 1.4;
    vector-effect: non-scaling-stroke;
    opacity: 0.9;
  }
  .ceiling {
    stroke: var(--warn);
    stroke-width: 1.4;
    vector-effect: non-scaling-stroke;
  }
  .effrank {
    stroke: var(--good);
    stroke-width: 1.6;
    vector-effect: non-scaling-stroke;
  }
  .effrank.base {
    stroke: var(--text-dim);
    stroke-width: 1.4;
  }
  .axis {
    margin: 0;
    font-size: 0.82rem;
    color: var(--text-dim);
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr));
    gap: 0.4rem;
  }
  .stat {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 0.4rem 0.55rem;
    min-width: 0;
  }
  .stat.wide {
    grid-column: 1 / -1;
  }
  .stat .k {
    font-size: 0.82rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--text-dim);
    font-weight: 600;
  }
  .stat .v {
    font-family: var(--mono);
    font-size: 1rem;
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }
  .stat.wide .v {
    color: var(--good);
  }
  .stat .d {
    font-size: 0.82rem;
    color: var(--text-dim);
    line-height: 1.45;
  }
  .stat .d b {
    color: var(--text);
    font-family: var(--mono);
  }
  .degenerate {
    margin: 0.15rem 0 0;
    font-size: 0.88rem;
    line-height: 1.5;
    color: var(--bad);
    background: color-mix(in srgb, var(--bad) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--bad) 30%, transparent);
    border-radius: 9px;
    padding: 0.4rem 0.55rem;
  }
  .degenerate b {
    color: var(--bad);
  }
  .untrained {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--warn-text);
    background: color-mix(in srgb, var(--warn) 8%, transparent);
    border: 1px solid color-mix(in srgb, var(--warn) 30%, transparent);
    border-radius: 9px;
    padding: 0.45rem 0.6rem;
  }
</style>
