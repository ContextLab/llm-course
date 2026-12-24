<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import MatrixHeatmap from "../../lib/MatrixHeatmap.svelte";
  import { client, type ArchNode, type ArchWeightsData } from "../../lib/dataClient";
  import { explainNode, formatCount, paramCount, plainError } from "./archShared";
  import { hideTip } from "../../lib/tooltip";

  // The panel of one step: what it does, its weights, and a picture of them. The first
  // picture is an overview (each cell averages a block of the matrix); a click loads a
  // window of exact values from the model file on HuggingFace. Quick clicks cancel the
  // request before.
  interface Props {
    node: ArchNode;
    modelId: string;
    /** Names of the steps whose results this one takes in. */
    inputs?: string[];
    onClose?: () => void;
  }
  let { node, modelId, inputs = [], onClose }: Props = $props();

  interface Zoom {
    r0: number;
    c0: number;
    rows: number;
    cols: number;
  }

  let selPath = $state<string | null>(null);
  let zoom = $state<Zoom | null>(null);
  let weights = $state<ArchWeightsData | null>(null);
  let loading = $state(false);
  let error = $state("");
  let retryNonce = $state(0);

  // A different node ⇒ fresh param selection + overview zoom.
  $effect(() => {
    const n = node;
    const w = n.params.find((p) => p.name === "weight") ?? n.params[0] ?? null;
    selPath = w ? w.param_path : null;
    zoom = null;
  });

  const selParam = $derived(node.params.find((p) => p.param_path === selPath) ?? null);

  let ctl: AbortController | null = null;
  onDestroy(() => ctl?.abort());

  $effect(() => {
    const path = selPath;
    const z = zoom;
    const m = modelId;
    void retryNonce; // re-fetch on Retry
    ctl?.abort();
    if (!path) {
      weights = null;
      return;
    }
    const c = new AbortController();
    ctl = c;
    loading = true;
    error = "";
    // 1-D params (bias/norm, C == 1): the whole [N,1] tensor is ≤4096 cells, so the
    // default overview would come back exact with N rows and render as an N-px-tall
    // hairline. Ask for a ≤128-row downsampled overview instead; zooming pages
    // through exact 128-row windows (windowFor caps 1-D zooms at 128 rows).
    const oneD = (selParam?.shape[1] ?? 1) <= 1;
    const params = z
      ? { model_id: m, param: path, r0: z.r0, r1: z.r0 + z.rows, c0: z.c0, c1: z.c0 + z.cols }
      : oneD
        ? { model_id: m, param: path, max_cells: 128 }
        : { model_id: m, param: path };
    client
      .getArchWeights(params, c.signal)
      .then((w) => {
        if (ctl !== c) return;
        weights = w;
        loading = false;
      })
      .catch((e) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        if (ctl !== c) return;
        error = plainError(e);
        loading = false;
      });
  });

  function clamp(v: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, v));
  }

  // Largest exact window (≤4096 cells) for a given full shape; 1-D params (C=1)
  // window rows only so the strip stays readable.
  function windowFor(shape: number[]): { rows: number; cols: number } {
    const R = shape[0] ?? 1;
    const C = shape[1] ?? 1;
    if (C <= 1) return { rows: Math.min(R, 128), cols: 1 };
    const cols = Math.min(C, 64);
    const rows = Math.min(R, Math.floor(4096 / cols));
    return { rows, cols };
  }

  const canZoom = $derived.by(() => {
    if (!selParam) return false;
    const R = selParam.shape[0] ?? 1;
    const C = selParam.shape[1] ?? 1;
    const w = windowFor(selParam.shape);
    return w.rows < R || w.cols < C;
  });

  function zoomAt(fr: number, fc: number): void {
    if (!selParam || !canZoom) return;
    // The cursor is stationary at the instant of the zoom click, so no mousemove fires
    // to refresh the global tooltip — it kept showing the OVERVIEW's row/col range and
    // value over the new exact window until the mouse was nudged.
    hideTip();
    const R = selParam.shape[0] ?? 1;
    const C = selParam.shape[1] ?? 1;
    const { rows, cols } = windowFor(selParam.shape);
    zoom = {
      r0: clamp(Math.round(fr * R - rows / 2), 0, Math.max(0, R - rows)),
      c0: clamp(Math.round(fc * C - cols / 2), 0, Math.max(0, C - cols)),
      rows,
      cols,
    };
  }

  // Overview click → exact window centered there; zoomed click → re-center.
  function onStageClick(e: MouseEvent): void {
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    let fr = (e.clientY - rect.top) / rect.height;
    let fc = (e.clientX - rect.left) / rect.width;
    if (zoom && selParam) {
      const R = selParam.shape[0] ?? 1;
      const C = selParam.shape[1] ?? 1;
      fr = (zoom.r0 + fr * zoom.rows) / R;
      fc = (zoom.c0 + fc * zoom.cols) / C;
    }
    zoomAt(fr, fc);
  }

  function pan(dr: number, dc: number): void {
    if (!zoom || !selParam) return;
    const R = selParam.shape[0] ?? 1;
    const C = selParam.shape[1] ?? 1;
    zoom = {
      ...zoom,
      r0: clamp(zoom.r0 + dr * Math.ceil(zoom.rows / 2), 0, Math.max(0, R - zoom.rows)),
      c0: clamp(zoom.c0 + dc * Math.ceil(zoom.cols / 2), 0, Math.max(0, C - zoom.cols)),
    };
  }

  function fmt(v: number): string {
    return String(Number(v.toPrecision(4)));
  }

  // GLOBAL index labels for the hover tooltip: the served window starts at
  // (r0, c0) of the full matrix, so window-local cell indices are misleading. Each
  // display cell of a downsampled grid covers a range of true indices.
  function idxLabels(prefix: string, lo: number, hi: number, n: number): string[] {
    const span = (hi - lo) / Math.max(1, n);
    return Array.from({ length: n }, (_, i) => {
      const a = lo + Math.floor(i * span);
      const b = Math.min(hi - 1, lo + Math.ceil((i + 1) * span) - 1);
      return b > a ? `${prefix}s ${a}–${b}` : `${prefix} ${a}`;
    });
  }
  const rowLabels = $derived(
    weights ? idxLabels("row", weights.r0, weights.r1, weights.grid_shape[0]) : undefined,
  );
  const colLabels = $derived(
    weights ? idxLabels("column", weights.c0, weights.c1, weights.grid_shape[1]) : undefined,
  );

  // True for the ready-made overview of a whole matrix, false for a window of exact values.
  const fullOverview = $derived(weights !== null && weights.quantized === "uint8");

  // The panel opens on demand, so move the focus into it; closing gives it back.
  let panelEl: HTMLElement | undefined;
  let opener: Element | null = null;
  $effect(() => {
    void node;
    untrack(() => {
      if (!panelEl?.contains(document.activeElement)) opener = document.activeElement;
      panelEl?.focus({ preventScroll: true });
    });
  });
  onDestroy(() => (opener as HTMLElement | SVGElement | null)?.focus?.({ preventScroll: true }));
</script>

<div class="inspector" data-testid="arch-inspector" role="region" aria-label={`Step: ${node.label}`} tabindex="-1" bind:this={panelEl}>
  <header>
    <h3>{node.label}{#if node.layer !== null}<span class="where">, layer {node.layer}</span>{/if}</h3>
    <button class="close" onclick={() => onClose?.()}>Close</button>
  </header>

  <p>{explainNode(node)}</p>
  {#if inputs.length > 0}
    <p data-testid="arch-inputs"><b>Takes in the results of:</b> {inputs.join("; ")}.</p>
  {/if}

  {#if node.params.length === 0}
    <p class="small">
      This step has no weights to show. Play the recording below the diagram to see it take its turn.
    </p>
  {:else}
    <div class="params" role="group" aria-label="Weights of this step">
      {#each node.params as p (p.param_path)}
        <button
          class="param"
          class:active={selPath === p.param_path}
          aria-pressed={selPath === p.param_path}
          onclick={() => {
            selPath = p.param_path;
            zoom = null;
          }}
        >
          <b>{p.name}</b>
          <span>{p.shape[1] === 1 ? `${p.shape[0]} numbers` : p.shape.join(" × ")}</span>
        </button>
      {/each}
    </div>
    <p class="small">
      {formatCount(paramCount(node))} learned weights.
      {#if node.params.some((p) => p.tied_to)}
        They are the same numbers as in the token embedding: the model stores them once and uses them twice.
      {/if}
    </p>

    {#if error}
      <div class="err" role="alert" data-testid="arch-error">
        <span>{error}</span>
        <button class="mini" onclick={() => (retryNonce += 1)}>Try again</button>
      </div>
    {:else if weights}
      <p class="small" data-testid="arch-viewmeta">
        {#if fullOverview && weights.downsampled}
          <b>Overview.</b> Each cell is the average of a block of weights.
        {:else if fullOverview}
          <b>All values</b>, rounded to 256 levels.
        {:else if zoom}
          <b>Exact values</b>, rows {weights.r0} to {weights.r1 - 1}{#if (weights.shape[1] ?? 1) > 1}, columns {weights.c0} to {weights.c1 - 1}{/if}.
        {:else}
          <b>Exact values.</b>
        {/if}
      </p>
      <div
        class="stage"
        class:busy={loading}
        class:zoomable={canZoom}
        role="presentation"
        onclick={onStageClick}
      >
        <MatrixHeatmap values={weights.values} {rowLabels} {colLabels} maxCanvasPx={280} />
      </div>
      <p class="small scale"><i class="neg"></i>negative <i class="zero"></i>zero <i class="pos"></i>positive</p>
      <div class="zoomrow">
        {#if zoom}
          <button class="mini" onclick={() => pan(-1, 0)}>Up</button>
          <button class="mini" onclick={() => pan(1, 0)}>Down</button>
          {#if (selParam?.shape[1] ?? 1) > 1}
            <button class="mini" onclick={() => pan(0, -1)}>Left</button>
            <button class="mini" onclick={() => pan(0, 1)}>Right</button>
          {/if}
          <button class="mini" onclick={() => (zoom = null)}>Back to the overview</button>
        {:else if canZoom}
          <button class="mini" onclick={() => zoomAt(0.5, 0.5)}>Show exact values</button>
          <span class="small">Or click a place in the picture. Point at a cell to read it.</span>
        {:else}
          <span class="small">Point at a cell to read it.</span>
        {/if}
      </div>
      <p class="small">
        Smallest {fmt(weights.stats.min)}, largest {fmt(weights.stats.max)}, mean {fmt(weights.stats.mean)},
        standard deviation {fmt(weights.stats.std)}{zoom ? " (in this window)" : ""}.
      </p>
    {:else if loading}
      <p class="small" role="status">Loading the weights</p>
    {/if}
  {/if}
</div>

<style>
  .inspector {
    position: absolute; top: 0; right: 0; bottom: 0; z-index: 3; width: min(360px, 100%);
    overflow-y: auto; padding: var(--spacing-md); display: flex; flex-direction: column; gap: 0.7rem;
    background: var(--bg-elev); border: 1px solid var(--divider-color); border-radius: var(--radius);
    box-shadow: var(--shadow-lg);
  }
  /* On a phone the panel takes the lower part, so the step and its lines stay in view. */
  @media (max-width: 760px) {
    .inspector { top: auto; left: 0; width: auto; max-height: 55%; }
  }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.6rem; }
  h3 { font-size: 1.15rem; }
  .where { font-weight: 400; color: var(--text-dim); }
  p { margin: 0; }
  b { color: var(--text); }
  .small { font-size: 0.9rem; color: var(--text-dim); }
  .close, .mini {
    padding: 0.25rem 0.7rem; font-size: 0.875rem; background: var(--bg-elev-2); color: var(--text);
    border: 1px solid var(--divider-color); flex-shrink: 0;
  }
  .params { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .param {
    display: flex; gap: 0.5rem; padding: 0.3rem 0.7rem; font-size: 0.875rem; font-weight: 400;
    color: var(--text-dim); background: var(--bg); border: 1px solid var(--divider-color);
  }
  .param.active { border-color: var(--link); box-shadow: inset 0 0 0 1px var(--link); }
  /* The panel scrolls. Without this, a short panel squeezes the picture to nothing instead. */
  .inspector > * { flex-shrink: 0; }
  .stage { width: fit-content; max-width: 100%; overflow: auto; background: none; }
  .stage.busy { opacity: 0.5; }
  .stage.zoomable { cursor: zoom-in; }
  .zoomrow { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .err { display: flex; flex-direction: column; align-items: flex-start; gap: 0.5rem; color: var(--bad); }
  .scale { display: flex; align-items: center; gap: 0.35rem; }
  .scale i { width: 0.9rem; height: 0.9rem; border-radius: 3px; margin-left: 0.5rem; }
  .scale i:first-child { margin-left: 0; }
  .neg { background: var(--negative); }
  .zero { background: var(--surface-hover); }
  .pos { background: var(--positive); }
</style>
