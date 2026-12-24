<script lang="ts">
  /**
   * US-7 — step the forward pass.
   *
   * Everything on this panel comes from `traceForward`, which re-presents the SAME
   * `LexModel.forward` the rest of the tab runs. There is no illustrative pattern here and
   * no code path that could produce one: with no corpus there is no model and the panel
   * says so, and when the model is untrained its trace is labelled as an untrained
   * model's rather than dressed up as a finding.
   *
   * Two lessons are inherited from the Architecture tab's trace panel, which learned both
   * the hard way:
   *
   *   * the playhead must not overwrite a layer the user chose. "follow playhead" is an
   *     explicit mode that unticks itself the moment you pick a layer yourself;
   *   * a chart that clips must SAY it clips. The residual-norm scale is the largest
   *     non-outlier norm, and bars past it are drawn striped and counted — a red-team
   *     finding was that scaling to a single huge value flattened every other bar to the
   *     floor and the panel silently showed nothing.
   */
  import { onDestroy } from "svelte";

  import { LexModel, LexVocab } from "../../lib/lexEngine";
  import { traceForward, type LexTrace, type TraceStage } from "../../lib/lexEngine/trace";
  import { errorText } from "../../lib/errorText";
  import Explain from "../../lib/Explain.svelte";
  import SegmentedControl from "../../lib/SegmentedControl.svelte";
  import MatrixHeatmap from "../../lib/MatrixHeatmap.svelte";
  import { hideTip, showTip } from "../../lib/tooltip";
  import type { Provenance } from "./provenance";

  interface Props {
    model: LexModel | null;
    vocab: LexVocab | null;
    /** What these weights are: untrained, trained, or either of those hand-edited. */
    provenance: Provenance;
  }
  let { model, vocab, provenance }: Props = $props();


  /** In budget in every Dolch list and in any frequency budget of the shipped corpus. */
  const DEFAULT_PROMPT = "the little";

  let prompt = $state(DEFAULT_PROMPT);

  /**
   * Trace and error travel together in ONE derived. Svelte 5 forbids writing `$state`
   * from inside a `$derived`, and splitting them into a derived plus an effect would let
   * a stale error outlive the trace it described for a frame.
   */
  const traced = $derived.by<{ trace: LexTrace | null; error: string }>(() => {
    if (!model || !vocab) return { trace: null, error: "" };
    try {
      return { trace: traceForward(model, vocab, { prompt }), error: "" };
    } catch (e) {
      return { trace: null, error: errorText(e) };
    }
  });
  const trace = $derived(traced.trace);
  const error = $derived(traced.error);

  // ---- playback ----------------------------------------------------------------------

  let idx = $state(0);
  let playing = $state(false);
  let speed = $state(1);
  let layerSel = $state(0);
  let headSel = $state(0);
  /** See the header comment: the playhead follows until the user picks a layer. */
  let followLayer = $state(true);
  let raf = 0;
  let lastTs = 0;
  let acc = 0;

  onDestroy(() => {
    hideTip();
    cancelAnimationFrame(raf);
  });

  const stages = $derived(trace?.stages ?? []);

  // A new trace (a new prompt, or a model that just finished training) rewinds.
  let lastTrace: LexTrace | null = null;
  $effect(() => {
    const t = trace;
    if (t !== lastTrace) {
      lastTrace = t;
      idx = 0;
      playing = false;
      acc = 0;
      lastTs = 0;
      layerSel = Math.min(layerSel, Math.max(0, (t?.nLayers ?? 1) - 1));
      headSel = Math.min(headSel, Math.max(0, (t?.nHeads ?? 1) - 1));
    }
  });

  /** One stage per second at 1×: a 2-layer trace is 6 stages, so ~6 s end to end. */
  const STAGES_PER_SEC = 1;
  $effect(() => {
    if (!playing) {
      cancelAnimationFrame(raf);
      lastTs = 0;
      return;
    }
    const tick = (ts: number) => {
      if (lastTs) {
        acc += ((ts - lastTs) / 1000) * STAGES_PER_SEC * speed;
        const n = Math.floor(acc);
        if (n > 0) {
          acc -= n;
          idx = Math.min(idx + n, stages.length - 1);
          if (idx >= stages.length - 1) {
            playing = false;
            return;
          }
        }
      }
      lastTs = ts;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  const stage = $derived<TraceStage | null>(stages[Math.min(idx, stages.length - 1)] ?? null);

  /** Follow the playhead's layer — until the user says otherwise. */
  $effect(() => {
    const l = stage?.layer;
    if (followLayer && l !== null && l !== undefined) layerSel = l;
  });

  function pickLayer(v: number): void {
    followLayer = false;
    layerSel = v;
  }

  function togglePlay(): void {
    if (stages.length === 0) return;
    if (!playing && idx >= stages.length - 1) {
      idx = 0;
      acc = 0;
    }
    lastTs = 0;
    playing = !playing;
  }

  function stepBy(n: number): void {
    playing = false;
    idx = Math.max(0, Math.min(stages.length - 1, idx + n));
  }

  function scrub(v: number): void {
    playing = false;
    idx = v;
  }


  const SPEEDS = [0.5, 1, 2, 4];

  // ---- per-layer detail ---------------------------------------------------------------

  /** The attention stage of the SELECTED layer — not necessarily the playhead's. */
  const attnStage = $derived(
    stages.find((s) => s.kind === "attention" && s.layer === layerSel) ?? null,
  );
  const heads = $derived(attnStage?.attention?.length ?? 0);
  const headIdx = $derived(Math.min(headSel, Math.max(0, heads - 1)));
  const attn = $derived(attnStage?.attention?.[headIdx] ?? null);
  const tokenLabels = $derived((trace?.tokens ?? []).map((t) => t.word));

  /**
   * Bar scale: the largest NON-outlier norm (outliers being past 8× the median), so one
   * huge position cannot flatten the rest. Anything above it is drawn striped and counted.
   */
  const normScale = $derived.by(() => {
    const vals = (stage?.residualNorm ?? []).filter((v) => Number.isFinite(v) && v > 0);
    if (vals.length === 0) return 1;
    const sorted = [...vals].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] || sorted[0];
    const inliers = vals.filter((v) => v <= median * 8);
    const m = Math.max(...(inliers.length > 0 ? inliers : vals));
    return m > 0 ? m : 1;
  });
  const offScale = $derived(
    (stage?.residualNorm ?? []).reduce((n, v) => (v > normScale ? n + 1 : n), 0),
  );
  /** The trace engine labels stages for its own tests; these are the reader's names. */
  const STAGE_TEXT = {
    embed: ["Embedding", "Each token becomes the sum of its token embedding and its position embedding."],
    attention: ["Attention", "Each token gathers information from itself and the tokens before it, and adds it to its vector."],
    mlp: ["Feed-forward network", "Each token's vector is processed on its own, and the result is added to it."],
    readout: ["Prediction", "The last vector is normalized and compared with every token's embedding to score the next token."],
  } as const;
  function stageName(s: TraceStage): string {
    const name = STAGE_TEXT[s.kind][0];
    return s.layer === null ? name : `Layer ${s.layer}: ${name.toLowerCase()}`;
  }
  const maxProb = $derived(Math.max(...(stage?.lens.probs ?? [1]), 1e-9));
</script>

<div class="panel-body" data-testid="lex-forward">
  <h3>7. Watch it read a prompt</h3>
  <p class="panel-note">
    Step through the model as it reads your words. At every step you see who attends to whom, how
    long each token's vector is, and what the model would predict if it stopped there.
  </p>
  {#if !model || !vocab}
    <p class="empty" data-testid="lex-forward-empty">There is no model to trace yet, because the text has not loaded.</p>
  {:else}
    {#if provenance === "unrecorded" || provenance === "edited-unrecorded"}
      <p class="untrained" data-testid="lex-forward-unrecorded">
        These weights came from a file that does not record whether they were
        trained{provenance === "edited-unrecorded" ? ", and they were hand-edited since" : ""}.
      </p>
    {:else if provenance === "untrained"}
      <p class="untrained" data-testid="lex-forward-untrained">
        Nothing has been trained yet. These are the results of random weights, so they mean nothing.
        Train the model above and compare.
      </p>
    {:else if provenance === "edited-untrained"}
      <p class="untrained" data-testid="lex-forward-untrained">
        Nothing has been trained yet, and the weights were hand-edited. These are the results of
        random weights with your edit applied.
      </p>
    {:else if provenance === "edited-trained"}
      <p class="untrained" data-testid="lex-forward-edited">
        These weights have been hand-edited, so this is not the model as it was trained.
      </p>
    {/if}
    <label class="prompt">
      <span class="ctl-label">Prompt</span>
      <input type="text" data-testid="lex-forward-prompt" bind:value={prompt} placeholder="Try: the little" />
    </label>
    {#if error}
      <div class="err" data-testid="lex-forward-error" role="alert">{error}</div>
    {/if}
    {#if trace}
      <div class="strip" data-testid="lex-forward-strip">
        {#if trace.truncated}
          <span class="chip trunc">{trace.droppedTokens} earlier {trace.droppedTokens === 1 ? "token" : "tokens"} cut</span>
        {/if}
        {#each trace.tokens as t (t.position)}
          <span class="chip tok" class:oov={!t.inBudget && !t.special} class:special={t.special}>
            <span class="tword">{t.word}</span>
            {#if !t.inBudget && !t.special}<span class="tid">&lt;unk&gt;</span>{/if}
          </span>
        {/each}
      </div>
      {#if trace.unkCount > 0}
        <p class="oov-note" data-testid="lex-forward-oov">
          Not on the model's word list, so read as <code>&lt;unk&gt;</code>:
          <b>{trace.unkWords.slice(0, 12).join(", ")}</b>{trace.unkWords.length > 12 ? `, and ${trace.unkWords.length - 12} more` : ""}.
        </p>
      {/if}
      <div class="player">
        <button class="tbtn" data-testid="lex-forward-prev" onclick={() => stepBy(-1)} disabled={idx === 0}>Back</button>
        <button class="tbtn play" data-testid="lex-forward-play" onclick={togglePlay}>{playing ? "Pause" : "Play"}</button>
        <button class="tbtn" data-testid="lex-forward-next" onclick={() => stepBy(1)} disabled={idx >= stages.length - 1}>Next</button>
        <input class="scrub" type="range" min="0" max={Math.max(0, stages.length - 1)} value={idx} aria-label="Step"
          oninput={(e) => scrub(Number(e.currentTarget.value))} />
        <SegmentedControl testid="lex-forward-speed" label="Speed" value={String(speed)}
          onSelect={(v) => (speed = Number(v))} options={SPEEDS.map((s) => ({ value: String(s), label: `${s}×` }))} />
      </div>
      {#if stage}
        <div class="playhead" data-testid="lex-forward-playhead">
          <span class="ph-step">Step {idx + 1} of {stages.length}</span>
          <span class="ph-label">{stageName(stage)}</span>
          <span class="ph-detail">{STAGE_TEXT[stage.kind][1]}</span>
        </div>
        <div class="detail-grid">
          <div class="cell">
            <div class="cell-head">
              <h4>Attention in layer {layerSel}</h4>
              <label class="follow">
                <input type="checkbox" data-testid="lex-forward-follow" checked={followLayer} onchange={(e) => (followLayer = e.currentTarget.checked)} />
                <span class="dlabel">Change layer while stepping</span>
              </label>
            </div>
            {#if trace.nLayers > 1}
              <SegmentedControl testid="lex-forward-layer" label="Attention layer" value={String(layerSel)}
                onSelect={(v) => pickLayer(Number(v))}
                options={Array.from({ length: trace.nLayers }, (_, l) => ({ value: String(l), label: `Layer ${l}` }))} />
            {/if}
            <p class="hint">Each row is a token, and shows how it shares its attention among itself and the tokens before it. Click a head to enlarge it.</p>
            {#if attnStage?.attention}
              <div class="heads" data-testid="lex-forward-heads">
                {#each attnStage.attention as m, h (h)}
                  <button class="headtile" class:sel={h === headIdx} data-testid={`lex-forward-head-${h}`} aria-pressed={h === headIdx} onclick={() => (headSel = h)}>
                    <span class="thumb" inert><MatrixHeatmap values={m} maxCanvasPx={64} scale="weight" /></span>
                    <span class="headnum">Head {h}</span>
                  </button>
                {/each}
              </div>
              {#if attn}
                <div class="hmwrap">
                  <MatrixHeatmap values={attn} rowLabels={tokenLabels} colLabels={tokenLabels} maxCanvasPx={252} scale="weight" printLabels />
                </div>
              {/if}
            {/if}
          </div>
          <div class="cell">
            <h4>Length of each token's vector</h4>
            <div class="bars">
              {#each stage.residualNorm as v, i (i)}
                <div
                  class="bar"
                  class:over={v > normScale}
                  role="img"
                  aria-label={`${tokenLabels[i] ?? `#${i}`}: ${v.toFixed(2)}${v > normScale ? " (higher than the chart)" : ""}`}
                  style:height={`${Math.max(4, Math.min(100, (v / normScale) * 100))}%`}
                  onmousemove={(e) => showTip(e, `${tokenLabels[i] ?? `#${i}`}: ${v.toFixed(3)}`)}
                  onmouseleave={hideTip}
                ></div>
              {/each}
            </div>
            {#if offScale > 0}
              <p class="hint" data-testid="lex-forward-offscale">
                {offScale === 1 ? "The striped bar is" : `The ${offScale} striped bars are`} higher than the chart.
              </p>
            {/if}
            <h4 data-testid="lex-forward-lens-label">{stage.lens.exact ? "The model's prediction" : "What it would predict if it stopped here (approximate)"}</h4>
            <div class="logits" data-testid="lex-forward-lens">
              {#each stage.lens.ids as id, i (id)}
                <div class="lrow">
                  <code class="ltok">{stage.lens.words[i]}</code>
                  <div class="lbarwrap"><div class="lbar" style:width={`${(stage.lens.probs[i] / maxProb) * 100}%`}></div></div>
                  <span class="lpct">{(stage.lens.probs[i] * 100).toFixed(1)}%</span>
                </div>
              {/each}
            </div>
          </div>
        </div>
      {/if}
    {/if}
    <Explain title="What the steps are" hint="and why early predictions are approximate" testid="lex-explain-forward">
      <p>
        The steps are the embedding, then attention and the feed-forward network in each layer, then
        the prediction. After every step the result is added to the token's vector. This running
        total is the <b>residual stream</b>.
      </p>
      <p>
        To see a prediction halfway, the page sends that vector straight to the last step. This is
        called the <b>logit lens</b>. It is an approximation, because the last layer norm was trained
        for vectors that have been through all layers.
      </p>
    </Explain>
  {/if}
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
  .empty {
    margin: 0;
    color: var(--text-dim);
    font-size: 0.92rem;
    line-height: 1.55;
  }
  .untrained {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--warn-text);
    background: color-mix(in srgb, var(--warn) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--warn) 30%, transparent);
    border-radius: 9px;
    padding: 0.45rem 0.6rem;
  }
  .prompt {
    display: flex;
    flex-direction: column;
    gap: 0.24rem;
    min-width: 0;
  }
  .prompt input {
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
  .err {
    background: color-mix(in srgb, var(--bad) 10%, transparent);
    color: var(--bad);
    border: 1px solid color-mix(in srgb, var(--bad) 30%, transparent);
    border-radius: 9px;
    padding: 0.45rem 0.6rem;
    font-size: 0.92rem;
  }
  .strip {
    display: flex;
    flex-wrap: wrap;
    gap: 0.28rem;
    align-items: center;
  }
  .chip {
    font-family: var(--mono);
    font-size: 0.88rem;
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 0.14rem 0.42rem;
    background: var(--bg-elev-2);
    color: var(--text);
  }
  .chip.tok {
    display: inline-flex;
    align-items: baseline;
    gap: 0.3rem;
    cursor: default;
  }
  .chip.special {
    color: var(--accent-2);
    border-color: color-mix(in srgb, var(--accent-2) 35%, transparent);
    background: color-mix(in srgb, var(--accent-2) 12%, transparent);
  }
  /* Out of budget is never silent: the chip changes colour and the id column says unk. */
  .chip.oov {
    color: var(--warn-text);
    border-color: color-mix(in srgb, var(--warn) 45%, transparent);
    background: color-mix(in srgb, var(--warn) 12%, transparent);
  }
  .chip.trunc {
    color: var(--warn-text);
    border-color: color-mix(in srgb, var(--warn) 35%, transparent);
    background: color-mix(in srgb, var(--warn) 12%, transparent);
  }
  .tword {
    white-space: pre;
  }
  .tid {
    font-size: 0.82rem;
    color: var(--text-dim);
  }
  .oov-note {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--warn-text);
  }
  .oov-note code {
    font-family: var(--mono);
  }
  .player {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .tbtn {
    width: 36px;
    height: 30px;
    padding: 0;
    font-size: 0.88rem;
    flex-shrink: 0;
  }
  .tbtn.play {
    width: 42px;
  }
  .tbtn:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .scrub {
    flex: 1;
    min-width: 6rem;
  }
  .playhead {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    flex-wrap: wrap;
    font-size: 0.88rem;
    min-height: 1.2em;
  }
  .ph-step {
    font-family: var(--mono);
    color: var(--accent);
  }
  .ph-label {
    font-weight: 600;
  }
  .ph-detail {
    font-family: var(--mono);
    font-size: 0.82rem;
    color: var(--text-dim);
    overflow-wrap: anywhere;
  }
  .detail-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(15rem, 21rem);
    gap: 1.1rem;
    align-items: start;
  }
  @media (max-width: 900px) {
    .detail-grid {
      grid-template-columns: 1fr;
    }
  }
  .cell {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
  }
  .cell-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .follow {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    cursor: pointer;
  }
  .follow input {
    width: auto;
    margin: 0;
    accent-color: var(--accent);
  }
  .dlabel {
    font-size: 0.88rem;
    color: var(--text-dim);
  }
  /* Fixed-width tiles that wrap, NOT `1fr` columns: this model has 1, 2 or 4 heads, and
     stretching two of them across the full width made each tile a wide empty box with a
     64px map adrift inside it. Every head is on screen either way — nothing scrolls. */
  .heads {
    display: grid;
    grid-template-columns: repeat(auto-fit, 70px);
    justify-content: start;
    gap: 0.3rem;
  }
  .headtile {
    position: relative;
    display: flex;
    justify-content: center;
    padding: 2px;
    background: var(--bg-elev-2);
    border: 1px solid var(--border);
    border-radius: 6px;
    line-height: 0;
    cursor: pointer;
  }
  .headtile:hover {
    border-color: var(--accent);
  }
  .headtile.sel {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .headnum {
    position: absolute;
    bottom: 2px;
    right: 3px;
    font-family: var(--mono);
    font-size: 0.82rem;
    line-height: 1;
    color: var(--text);
    background: color-mix(in srgb, var(--bg) 80%, transparent);
    border-radius: 3px;
    padding: 0 2px;
  }
  /* 390px: a long prompt's heatmap scrolls inside itself, never sideways off the page. */
  .hmwrap {
    max-width: 100%;
    overflow-x: auto;
  }
  .bars {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: 68px;
    background: var(--bg-elev-2);
    border-radius: 8px;
    padding: 4px;
  }
  .bar {
    flex: 1;
    min-width: 2px;
    border-radius: 2px 2px 0 0;
    background: linear-gradient(180deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 35%, transparent) 100%);
    transition: height 0.25s ease;
  }
  .bar:hover {
    background: var(--accent-2);
  }
  /* Striped = "taller than shown", so a clipped bar cannot read as a tie with the top. */
  .bar.over {
    background: repeating-linear-gradient(
      -45deg,
      var(--accent-2) 0 3px,
      color-mix(in srgb, var(--accent-2) 35%, transparent) 3px 6px
    );
  }
  .logits {
    display: flex;
    flex-direction: column;
    gap: 0.18rem;
  }
  .lrow {
    display: grid;
    grid-template-columns: minmax(48px, auto) minmax(0, 1fr) 46px;
    align-items: center;
    gap: 0.5rem;
  }
  .ltok {
    font-family: var(--mono);
    font-size: 0.88rem;
    color: var(--text);
    white-space: pre;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .lbarwrap {
    height: 9px;
    border-radius: 999px;
    background: var(--bg-elev-2);
    overflow: hidden;
  }
  .lbar {
    height: 100%;
    border-radius: 999px;
    background: var(--accent-grad);
    transition: width 0.3s ease;
  }
  .lpct {
    font-family: var(--mono);
    font-size: 0.82rem;
    color: var(--text-dim);
    text-align: right;
  }
</style>
