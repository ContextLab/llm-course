<script lang="ts">
  /**
   * FR-623 — a PCA PROJECTION of the embedding matrix, labelled as one, everywhere.
   *
   * This is the opposite of the Geometry Lab's sphere. There, `d_model = 3` and the
   * picture IS the representation: nothing is discarded, and a distance on screen is a
   * distance in the model. Here `d_model` is 16 to 128 and you are looking at the top
   * components of the centred matrix — a shadow. Two tokens can sit on top of each other
   * in this view and be far apart in the model.
   *
   * So the explained variance is printed next to the picture rather than buried: it is
   * exactly the fraction of the geometry that survived the projection, and when it is
   * small the picture deserves less trust, not more.
   *
   * The coordinates arrive on the engine's `SpectrumResult`: `coords` is row-major
   * `(rows, components)`, and `explainedVarianceRatio` is the fraction of the centred
   * matrix's variance each retained component carries.
   */
  import { PCA_COMPONENTS, SPECIAL_TOKENS, type SpectrumResult } from "../../lib/lexEngine";
  import Explain from "../../lib/Explain.svelte";
  import { view } from "../../lib/stores";
  import type { Provenance } from "./provenance";

  interface Props {
    spectrumResult: SpectrumResult | null;
    words: readonly string[];
    /** What these weights are: untrained, trained, or either of those hand-edited. */
    provenance: Provenance;
  }
  let { spectrumResult, words, provenance }: Props = $props();

  let query = $state("");
  let hovered = $state<number | null>(null);

  const W = 320;
  const H = 240;
  const PAD = 14;

  const points = $derived.by(() => {
    const s = spectrumResult;
    if (!s || s.components < 2 || s.coords.length === 0) return null;
    const k = s.components;
    const n = Math.floor(s.coords.length / k);
    const at = (row: number, comp: number) => (comp < k ? s.coords[row * k + comp] : 0);
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    for (let r = 0; r < n; r++) {
      xs.push(at(r, 0));
      ys.push(at(r, 1));
      zs.push(at(r, 2));
    }
    const sx = scale(xs, PAD, W - PAD);
    const sy = scale(ys, H - PAD, PAD); // SVG y grows downward
    const zMin = Math.min(...zs);
    const zSpan = Math.max(...zs) - zMin || 1;
    return Array.from({ length: n }, (_, i) => ({
      i,
      x: sx(xs[i]),
      y: sy(ys[i]),
      // The third component is real information; encoding it as size keeps it visible
      // without pretending the flat picture is three-dimensional.
      r: 1.8 + 2.4 * ((zs[i] - zMin) / zSpan),
      word: words[i] ?? `row ${i}`,
      special: i < SPECIAL_TOKENS.length,
    }));
  });

  function scale(vals: number[], lo: number, hi: number): (v: number) => number {
    const min = Math.min(...vals);
    const span = Math.max(...vals) - min || 1;
    return (v: number) => lo + ((v - min) / span) * (hi - lo);
  }

  /** Rows whose word matches the search box — highlighted and labelled. */
  const matched = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q || !points) return new Set<number>();
    return new Set(points.filter((p) => p.word.toLowerCase().includes(q)).map((p) => p.i));
  });

  /** Labels drawn on the plot: the search matches, plus whatever is hovered. */
  const labelled = $derived.by(() => {
    if (!points) return [];
    const ids = new Set(matched);
    if (hovered != null) ids.add(hovered);
    // Beyond a handful the labels overlap into an unreadable mat; the count is reported
    // rather than the extras silently dropped.
    return points.filter((p) => ids.has(p.i)).slice(0, 24);
  });

  /**
   * Hover is handled on the SVG rather than on ~300 circles. Per-dot handlers would force
   * every dot to carry an ARIA role, filling the accessibility tree with three hundred
   * announced graphics for what is one picture — the plot's own label already describes
   * it, and the search box is the keyboard route to any particular word.
   *
   * The mapping is linear because the element's aspect ratio is pinned to the viewBox's
   * (see `.chart` in the styles), so there is no letterboxing to undo.
   */
  function onPointerMove(e: MouseEvent): void {
    const pts = points;
    if (!pts) return;
    const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    let best = -1;
    let bestD = 100; // squared viewBox units — ~10 units is a comfortable grab radius
    for (const p of pts) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = p.i;
      }
    }
    hovered = best < 0 ? null : best;
  }

  const explained = $derived<readonly number[]>(spectrumResult?.explainedVarianceRatio ?? []);
  const explainedTotal = $derived(explained.reduce((a, b) => a + b, 0));
  const pctOf = (x: number) => `${(x * 100).toFixed(1)}%`;
</script>

<div class="panel-body" data-testid="lex-cloud">
  <h3>6. A map of the words</h3>
  <p class="panel-note">
    Each dot is a token, placed by its embedding. Look up a word and see which words are near it.
    <b>What to notice:</b> before training the dots have no order. Train the model and look for words
    that moved together.
  </p>
  {#if !points}
    <p class="waiting">Building the model…</p>
  {:else}
    <label class="find">
      <span class="ctl-label">Find a word</span>
      <input type="text" data-testid="lex-cloud-find" bind:value={query} placeholder="Try: little" />
    </label>
    {#if query.trim()}
      <p class="hint" role="status">
        {matched.size === 0
          ? "No word on the model's list contains that."
          : `${matched.size} ${matched.size === 1 ? "match" : "matches"}${matched.size > 24 ? ", 24 with labels" : ""}.`}
      </p>
    {/if}
    <div class="chart-wrap">
      <!-- Hovering only adds labels; the search box above gives the same labels by keyboard. -->
      <svg
        class="chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Map of ${points.length} tokens. It shows ${pctOf(explainedTotal)} of the spread of the embeddings.`}
        data-testid="lex-cloud-svg"
        onmousemove={onPointerMove}
        onmouseleave={() => (hovered = null)}
      >
        {#each points as p (p.i)}
          <circle
            class="dot"
            class:special={p.special}
            class:match={matched.has(p.i)}
            class:hovered={hovered === p.i}
            cx={p.x.toFixed(2)}
            cy={p.y.toFixed(2)}
            r={p.r.toFixed(2)}
          />
        {/each}
        {#each labelled as p (p.i)}
          <text class="label" text-anchor={p.x > W * 0.75 ? "end" : "start"} x={(p.x + (p.x > W * 0.75 ? -5 : 5)).toFixed(2)} y={Math.max(9, p.y - 4).toFixed(2)}>{p.word}</text>
        {/each}
      </svg>
    </div>
    <p class="caption" data-testid="lex-cloud-explained">
      Left to right and bottom to top are the two directions along which the tokens differ most
      ({explained.slice(0, 2).map(pctOf).join(" and ")} of the spread). {#if explained.length > 2}The size of a dot is the third
      ({pctOf(explained[2])}).{/if} Orange dots are the special tokens.
      {#if provenance === "unrecorded" || provenance === "edited-unrecorded"}
        <span class="untrained">
          These weights came from a file that does not record whether they were trained.
        </span>
      {:else if provenance === "untrained"}
        <span class="untrained">Nothing has been trained yet, so this is a cloud of random points.</span>
      {:else if provenance === "edited-untrained"}
        <span class="untrained">Nothing has been trained yet. These are random points with your edit applied.</span>
      {:else if provenance === "edited-trained"}
        <span class="untrained">The weights were hand-edited, so this is no longer the model as it was trained.</span>
      {/if}
    </p>
  {/if}
  <Explain title="How far to trust this map" hint="most of the space is not in it" testid="lex-explain-cloud">
    <p>
      The embeddings have more than three directions, and a map can only show a few. This one leaves
      out {pctOf(1 - explainedTotal)} of the spread. Two dots that are close on the map can be far
      apart in the model. Two dots that are far apart on the map really are far apart.
    </p>
    <p>
      On the <button class="linklike" onclick={() => view.set("geometry")}>Geometry tab</button>
      the model has only three numbers per token, so nothing is left out there.
    </p>
  </Explain>
</div>

<style>
  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
    display: flex;
    align-items: baseline;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .hint {
    font-size: 0.88rem;
    color: var(--text-dim);
    line-height: 1.4;
  }
  .waiting {
    margin: 0;
    font-size: 0.88rem;
    font-family: var(--mono);
    color: var(--text-dim);
  }
  .find {
    display: flex;
    flex-direction: column;
    gap: 0.22rem;
  }
  .find input {
    font-family: var(--mono);
    font-size: 0.92rem;
  }
  .ctl-label {
    font-size: 0.88rem;
    letter-spacing: 0.06em;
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
    /* Pinned to the viewBox so screen coordinates map linearly onto plot coordinates —
       `onPointerMove` relies on there being no letterboxing to undo. */
    aspect-ratio: 320 / 240;
    display: block;
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 10px;
  }
  .dot {
    fill: var(--accent);
    opacity: 0.55;
    transition: opacity 0.15s ease;
  }
  .dot.hovered {
    opacity: 1;
    stroke: var(--text);
    stroke-width: 0.8;
  }
  .dot.special {
    fill: var(--warn);
    opacity: 0.9;
  }
  .dot.match {
    fill: var(--good);
    opacity: 1;
  }
  .label {
    font-family: var(--mono);
    font-size: 7px;
    fill: var(--text);
    paint-order: stroke;
    stroke: var(--bg-elev);
    stroke-width: 2.5px;
    stroke-linejoin: round;
  }
  .caption {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--text-dim);
  }
  .untrained {
    color: var(--warn-text);
  }
  .linklike {
    background: none;
    border: none;
    padding: 0;
    font: inherit;
    color: var(--accent);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
