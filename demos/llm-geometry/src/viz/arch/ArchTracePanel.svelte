<script lang="ts">
  import { onDestroy } from "svelte";
  import MatrixHeatmap from "../../lib/MatrixHeatmap.svelte";
  import Notice from "../../lib/Notice.svelte";
  import Explain from "../../lib/Explain.svelte";
  import { rove } from "../../lib/rove";
  import type { ArchGraph, ArchNode, ArchTrace } from "../../lib/dataClient";
  import { reducedMotion } from "../../lib/motion";
  import { showTip, hideTip } from "../../lib/tooltip";

  // The recorded forward pass of the example prompt: its tokens, a player that walks
  // through the steps in the order they ran (and points at each in the diagram), and the
  // numbers of one layer: attention of every head, vector lengths, next-token guesses.
  interface Props {
    trace: ArchTrace | null;
    graph: ArchGraph | null;
    loading?: boolean;
    error?: string;
    /** Shown when the prompt is not one of the examples; the last trace stays below. */
    staticNote?: string;
    /** Whether the example prompts could be loaded. */
    hasPresets?: boolean;
    onHighlight?: (nodeId: string | null) => void;
    onRetry?: () => void;
  }
  let {
    trace,
    graph,
    loading = false,
    error = "",
    staticNote = "",
    hasPresets = false,
    onHighlight,
    onRetry,
  }: Props = $props();

  onDestroy(() => {
    hideTip();
    cancelAnimationFrame(raf);
    onHighlight?.(null);
  });

  const order = $derived(trace?.node_activations ?? []);
  const nodeById = $derived.by(() => {
    const m = new Map<string, ArchNode>();
    for (const n of graph?.nodes ?? []) m.set(n.id, n);
    return m;
  });

  // --- playback (play/pause + scrub + speed over the traced execution order) ------
  let idx = $state(0);
  let playing = $state(false);
  let speed = $state(1);
  let engaged = $state(false); // no highlight until the user plays or scrubs
  let layerSel = $state(0);
  let headSel = $state(0);
  // The playhead used to overwrite layerSel unconditionally, so choosing a layer while
  // the trace played was impossible — it snapped back on the next op. Auto-follow is now
  // an explicit mode that touching the layer control turns off.
  let followLayer = $state(true);
  let raf = 0;
  let lastTs = 0;
  let acc = 0;

  // A new trace (fresh tensors) resets the playhead.
  let lastTrace: ArchTrace | null = null;
  $effect(() => {
    const t = trace;
    if (t !== lastTrace) {
      lastTrace = t;
      idx = 0;
      playing = false;
      engaged = false;
      acc = 0;
      lastTs = 0;
      layerSel = Math.min(layerSel, Math.max(0, (t?.layers.length ?? 1) - 1));
    }
  });

  const NODES_PER_SEC = 14; // at 1× — a 30-layer trace plays in ~30 s; 4× ≈ 7 s
  $effect(() => {
    if (!playing) {
      cancelAnimationFrame(raf);
      lastTs = 0;
      return;
    }
    const step = (ts: number) => {
      if (lastTs) {
        acc += ((ts - lastTs) / 1000) * pace * speed;
        const n = Math.floor(acc);
        if (n > 0) {
          acc -= n;
          idx = Math.min(idx + n, order.length - 1);
          if (idx >= order.length - 1) {
            playing = false;
            return;
          }
        }
      }
      lastTs = ts;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  });

  const current = $derived(engaged ? order[idx] : undefined);
  const currentNode = $derived(current ? nodeById.get(current.node_id) : undefined);

  // Report the active node up (diagram highlight) + follow its layer when asked to.
  $effect(() => {
    onHighlight?.(current ? current.node_id : null);
    const l = currentNode?.layer;
    if (followLayer && current && l !== null && l !== undefined) layerSel = l;
  });

  /** Any manual layer change means "I want this layer" — stop following the playhead. */
  function pickLayer(v: number): void {
    followLayer = false;
    layerSel = v;
  }

  function togglePlay(): void {
    if (order.length === 0) return;
    engaged = true;
    if (!playing && idx >= order.length - 1) {
      idx = 0;
      acc = 0;
    }
    lastTs = 0;
    playing = !playing;
  }

  function scrub(v: number): void {
    engaged = true;
    playing = false;
    idx = v;
  }

  // --- per-layer detail ------------------------------------------------------------
  const layer = $derived(trace?.layers[Math.min(layerSel, (trace?.layers.length ?? 1) - 1)]);
  const heads = $derived(layer?.attention.length ?? 0);
  const attn = $derived(layer ? layer.attention[Math.min(headSel, heads - 1)] : undefined);
  const tokenTexts = $derived((trace?.tokens ?? []).map((t) => t.text));
  const attnLabels = $derived(layer && !layer.attention_downsampled ? tokenTexts : undefined);
  /**
   * Scale for the residual-norm bars, robust to the attention sink.
   *
   * Every modern instruct model parks an enormous-norm "sink" on the first token
   * (measured: 1725 against a body of 13–18), so scaling linearly against the raw max
   * flattened all the other 35 bars onto the floor and the panel showed nothing. The
   * scale is now the largest NON-outlier norm — outliers being anything past 8× the
   * median — and bars beyond it are drawn clipped and marked rather than silently
   * squashing everything else.
   */
  const normScale = $derived.by(() => {
    const vals = [...(layer?.hidden_norm ?? [])].filter((v) => Number.isFinite(v) && v > 0);
    if (vals.length === 0) return 1;
    const sorted = [...vals].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] || sorted[0];
    const cutoff = median * 8;
    const inliers = vals.filter((v) => v <= cutoff);
    const m = Math.max(...(inliers.length > 0 ? inliers : vals));
    return m > 0 ? m : 1;
  });
  /** Tokens whose norm exceeds the scale — reported rather than hidden. */
  const offScale = $derived(
    (layer?.hidden_norm ?? []).reduce((n, v) => (v > normScale ? n + 1 : n), 0),
  );
  const maxLogit = $derived(Math.max(...(trace?.logits_topk.probs ?? [1]), 1e-9));

  function displayTok(s: string): string {
    return s.replace(/\n/g, "↵");
  }

  // Long prompts are cut to their last 64 tokens before the recording.
  const truncated = $derived(trace?.truncated === true);

  // Reduced motion: the player jumps from step to step at a calm pace instead.
  const pace = reducedMotion() ? 2 : NODES_PER_SEC;
</script>

<section class="panel breakdown" data-testid="arch-breakdown" aria-labelledby="bd-h">
  <h2 id="bd-h">Follow one text through the model</h2>
  <p>
    These are the numbers of the example prompt, recorded while the model ran on it. Press Play to
    walk through the steps in the order they were computed.
  </p>

  {#if staticNote}
    <Notice message={staticNote} testid="arch-static-note" />
  {/if}

  {#if error}
    <div class="err" role="alert" data-testid="arch-error">
      <span>{error}</span>
      {#if onRetry}<button class="ghost" onclick={() => onRetry?.()}>Try again</button>{/if}
    </div>
  {:else if !trace}
    {#if loading}
      <p role="status">Loading the recording of this prompt (up to 5 MB)</p>
    {:else}
      <p class="empty">
        {#if !hasPresets}
          The example prompts could not be loaded, so there is nothing to show. Reload the page to
          try again.
        {:else}
          Pick an example prompt above to see its steps.
        {/if}
      </p>
    {/if}
  {:else}
    <div>
      <h3>The text as tokens</h3>
      <div class="strip" data-testid="arch-trace-strip" role="group" aria-label="Tokens. Arrow keys move through them." use:rove>
        {#if truncated}
          <span class="cut" data-testid="arch-truncated-chip">Only the last 64 tokens are used</span>
        {/if}
        {#each trace.tokens as t, i (i)}
          <span
            class="tokchip"
            data-rove
            role="note"
            tabindex="-1"
            aria-label={`Token ${i}: ${displayTok(t.text)}. Its number in the vocabulary is ${t.id}.`}
            onmousemove={(e) => showTip(e, `token ${i}, number ${t.id} in the vocabulary`)}
            onmouseleave={hideTip}
          >{displayTok(t.text)}</span>
        {/each}
      </div>
      {#if trace.chat_template_used}
        <p class="small">
          The prompt is longer than what you picked. This model was trained on conversations, so the
          prompt was wrapped in markers that say who is speaking. If there is no system prompt,
          some models add one of their own.
        </p>
      {/if}
    </div>

    <div>
      <div class="player">
        <button data-testid="arch-play" onclick={togglePlay}>{playing ? "Pause" : "Play"}</button>
        <input
          class="scrub"
          type="range"
          min="0"
          max={Math.max(0, order.length - 1)}
          value={idx}
          aria-label="Step"
          aria-valuetext={`step ${idx + 1} of ${order.length}: ${currentNode?.label ?? ""}`}
          oninput={(e) => scrub(Number(e.currentTarget.value))}
        />
        <select class="speedsel" bind:value={speed} aria-label="Speed">
          <option value={0.25}>Slow</option>
          <option value={1}>Normal</option>
          <option value={4}>Fast</option>
        </select>
      </div>
      <p class="playhead">
        {#if current}
          Step {idx + 1} of {order.length}: <b>{currentNode?.label ?? current.node_id}</b>{#if currentNode && currentNode.layer !== null}, layer {currentNode.layer}{/if}.
          The result has the shape {current.out_shape.join(" × ")}{current.out_shape.some((d) => String(d) === "T") ? ", where T is the number of tokens" : ""}.
        {:else}
          {order.length} steps. The diagram above follows along. Drag the slider to go to any step.
        {/if}
      </p>
    </div>

    {#if layer}
      <div class="detail-controls">
        <label class="lay">
          <span>Show layer <b>{layerSel}</b> of 0 to {trace.layers.length - 1}</span>
          <input
            type="range"
            min="0"
            max={trace.layers.length - 1}
            value={layerSel}
            oninput={(e) => pickLayer(Number(e.currentTarget.value))}
          />
        </label>
        <label class="follow">
          <input
            type="checkbox"
            data-testid="arch-follow-layer"
            checked={followLayer}
            onchange={(e) => (followLayer = e.currentTarget.checked)}
          />
          Change layer while playing
        </label>
      </div>
      <div class="detail-grid">
        <div class="cell">
          <h3>Attention in layer {layerSel}</h3>
          <p class="small">
            Each square is one head. Each <b>row</b> is a token, and the colors along it show how
            much it takes from each earlier token (the columns). Click a head to enlarge it.
            {#if layer.attention_downsampled}The squares are averaged to 64 × 64.{/if}
          </p>
          <div class="heads" data-testid="arch-head-grid">
            {#each layer.attention as m, h (h)}
              <button
                class="headtile"
                class:sel={h === Math.min(headSel, heads - 1)}
                data-testid={`arch-head-tile-${h}`}
                aria-label={`Head ${h}`}
                aria-pressed={h === Math.min(headSel, heads - 1)}
                onclick={() => (headSel = h)}
              >
                <span class="mini-map" aria-hidden="true" inert><MatrixHeatmap values={m} maxCanvasPx={64} scale="weight" /></span>
                <span>{h}</span>
              </button>
            {/each}
          </div>
          {#if attn}
            <p class="small">Head {Math.min(headSel, heads - 1)}. Point at a cell to read its weight.</p>
            <MatrixHeatmap values={attn} rowLabels={attnLabels?.map((t, i) => `row ${i} “${displayTok(t)}”`)} colLabels={attnLabels?.map((t, i) => `takes from ${i} “${displayTok(t)}”`)} maxCanvasPx={300} scale="weight" />
          {/if}
        </div>
        <div class="cell">
          <h3>Length of each token's vector after layer {layerSel}</h3>
          <div class="bars" role="group" aria-label="Vector lengths. Arrow keys move through the tokens." use:rove>
            {#each layer.hidden_norm as v, i (i)}
              <span
                class="bar"
                class:over={v > normScale}
                data-rove
                role="note"
                tabindex="-1"
                aria-label={`Token ${i} “${displayTok(tokenTexts[i] ?? "")}”: length ${v.toFixed(1)}${v > normScale ? ", too long for this chart" : ""}`}
                style:height={`${Math.max(4, Math.min(100, (v / normScale) * 100))}%`}
                onmousemove={(e) =>
                  showTip(
                    e,
                    `token ${i} “${displayTok(tokenTexts[i] ?? "")}”: length ${v.toFixed(1)}` +
                      (v > normScale ? ", too long for this chart" : ""),
                  )}
                onmouseleave={hideTip}
              ></span>
            {/each}
          </div>
          {#if offScale > 0}
            <p class="small" data-testid="arch-norm-offscale">
              <b>{offScale} striped bar{offScale === 1 ? " is" : "s are"} cut off:</b> the vector is
              more than 8 times as long as a typical one. Many models build one such giant vector,
              mostly on the first token, and many heads put much of their attention on that same
              token. It is called an attention sink.
            </p>
          {/if}
          <h3 data-testid="arch-topk-label">Most likely next tokens</h3>
          <p class="small">The model's result after its last layer, before any temperature.</p>
          <div class="logits">
            {#each trace.logits_topk.ids as id, i (id)}
              <div class="lrow">
                <code class="ltok">{JSON.stringify(trace.logits_topk.texts[i])}</code>
                <div class="lbarwrap">
                  <div class="lbar" style:width={`${(trace.logits_topk.probs[i] / maxLogit) * 100}%`}></div>
                </div>
                <span class="lpct">{(trace.logits_topk.probs[i] * 100).toFixed(1)}%</span>
              </div>
            {/each}
          </div>
        </div>
      </div>
    {/if}
  {/if}
</section>

<style>
  .breakdown { padding: var(--spacing-lg); display: flex; flex-direction: column; gap: var(--spacing-md); }
  h2 { font-size: 1.5rem; }
  h3 { font-size: 1.05rem; margin-bottom: 0.4rem; }
  p { margin: 0; max-width: 800px; }
  b { color: var(--text); }
  .small { font-size: 0.9rem; color: var(--text-dim); }
  .strip { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-bottom: 0.5rem; }
  .tokchip, .cut {
    padding: 0.1rem 0.5rem; font-family: var(--mono); font-size: 0.875rem; color: var(--text);
    background: var(--bg); border: 1px solid var(--divider-color); border-radius: var(--radius-sm); white-space: pre;
  }
  .cut { border-style: dashed; color: var(--text-dim); white-space: normal; }
  .player { display: flex; align-items: center; gap: var(--spacing-md); }
  .scrub { flex: 1; min-width: 0; }
  .speedsel { width: auto; }
  .playhead { margin-top: 0.5rem; min-height: 1.6em; }
  .detail-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 2rem; padding-top: var(--spacing-md); border-top: 1px solid var(--border); }
  .lay { display: flex; align-items: center; gap: 0.8rem; flex: 1 1 22rem; }
  .lay span { white-space: nowrap; }
  .follow { display: flex; align-items: center; gap: 0.5rem; }
  .detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--spacing-xl); align-items: start; }
  .cell { min-width: 0; display: flex; flex-direction: column; gap: 0.7rem; }
  .cell h3 { margin: 0; }
  .cell h3:not(:first-child) { margin-top: 0.6rem; }
  .heads { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .headtile {
    display: flex; flex-direction: column; align-items: center; gap: 0.1rem; padding: 0.3rem;
    font-size: 0.8rem; color: var(--text-dim); background: var(--bg); border: 1px solid var(--divider-color);
  }
  .headtile.sel { border-color: var(--link); box-shadow: inset 0 0 0 1px var(--link); color: var(--text); }
  .mini-map { pointer-events: none; line-height: 0; }
  .bars {
    display: flex; align-items: flex-end; gap: 2px; height: 140px; padding: 0.4rem;
    background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-md);
  }
  .bar { flex: 1; min-width: 2px; background: var(--accent); border-radius: 2px 2px 0 0; }
  .bar.over {
    background: repeating-linear-gradient(135deg, var(--warn) 0 4px, transparent 4px 8px);
    outline: 1px solid var(--warn);
  }
  .logits { display: flex; flex-direction: column; gap: 0.3rem; }
  .lrow { display: grid; grid-template-columns: 8rem 1fr 3.6rem; align-items: center; gap: 0.6rem; }
  .ltok { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text); }
  .lbarwrap { height: 0.8rem; background: var(--bg); border-radius: 3px; }
  .lbar { height: 100%; min-width: 2px; background: var(--accent); border-radius: 3px; }
  .lpct { text-align: right; font-variant-numeric: tabular-nums; color: var(--text); font-size: 0.9rem; }
  .err { display: flex; align-items: center; flex-wrap: wrap; gap: var(--spacing-md); color: var(--bad); }
  .ghost { background: var(--bg-elev-2); color: var(--text); border: 1px solid var(--divider-color); }
  @media (max-width: 760px) {
    .breakdown { padding: var(--spacing-md); }
    .detail-grid { grid-template-columns: 1fr; }
    .lay { flex-wrap: wrap; }
    .lrow { grid-template-columns: 6rem 1fr 3.6rem; }
  }
</style>
