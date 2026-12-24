<script lang="ts">
  import { onDestroy } from "svelte";

  import { cssColor, theme } from "./theme";
  import { showTip, hideTip } from "./tooltip";

  // Reusable canvas heatmap for weight and attention matrices. Values arrive already
  // reduced to a grid of about 64 x 64 at most, so drawing each cell as a filled
  // rectangle is cheap. The color scale is centered at 0: --negative, then the panel
  // color, then --positive. Row and column labels, when given, appear in the tooltip.
  // The arrow keys move a cursor over the cells and Enter edits one.
  interface Props {
    values: number[][] | number[]; // 1-D input renders as a single column (C=1)
    rowLabels?: string[];
    colLabels?: string[];
    editable?: boolean;
    onCellEdit?: (row: number, col: number, value: number) => void;
    maxCanvasPx?: number; // cap on the longer CSS dimension
    /** "signed": orange above 0, blue below. "weight": the green of the attention demo. */
    scale?: "signed" | "weight";
    /** Print the row and column labels around the matrix, if the cells are large enough. */
    printLabels?: boolean;
  }
  let {
    values,
    rowLabels,
    colLabels,
    editable = false,
    onCellEdit,
    maxCanvasPx = 560,
    scale = "signed",
    printLabels = false,
  }: Props = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();
  // The input's text lives in its own $state (not on the editor object): binding to
  // `editor.text` races the input's teardown when `editor` is nulled on commit,
  // firing an async `null.text` read.
  let editor = $state<{ row: number; col: number } | null>(null);
  let editorText = $state("");

  // Normalize to number[][] (a 1-D vector is a single-column matrix).
  const grid = $derived(
    values.length === 0
      ? ([] as number[][])
      : Array.isArray(values[0])
        ? (values as number[][])
        : (values as number[]).map((v) => [v]),
  );
  const rows = $derived(grid.length);
  const cols = $derived(rows > 0 ? grid[0].length : 0);
  // Uniform square cells, capped so the whole matrix fits within maxCanvasPx —
  // except single-column (1-D param) matrices, whose column widens to ≥24px so a
  // bias/norm vector reads as a strip instead of a 4px hairline.
  const cellH = $derived(
    rows > 0 && cols > 0
      ? Math.max(4, Math.min(36, Math.floor(maxCanvasPx / Math.max(rows, cols))))
      : 0,
  );
  const cellW = $derived(cols === 1 && rows > 1 ? Math.max(24, cellH) : cellH);
  const cssW = $derived(cols * cellW);
  const cssH = $derived(rows * cellH);
  const absMax = $derived.by(() => {
    let m = 0;
    for (const row of grid) for (const v of row) m = Math.max(m, Math.abs(v));
    return m > 0 ? m : 1;
  });

  const labelled = $derived(printLabels && cellH >= 14 && !!rowLabels && !!colLabels);
  const labelW = $derived(
    labelled
      ? Math.min(110, 12 + 7.4 * Math.max(...[...rowLabels!, ...colLabels!].map((l) => l.length)))
      : 0,
  );

  // Colors from styles/app.css, as RGB triples for interpolation, per theme.
  const colors = $derived.by(() => {
    void $theme;
    return {
      zero: cssColor("var(--surface-hover)", [51, 65, 85]),
      pos: cssColor(scale === "weight" ? "rgb(var(--heat))" : "var(--positive)", [255, 160, 15]),
      neg: cssColor("var(--negative)", [72, 160, 226]),
    };
  });

  function cellColor(v: number): string {
    const { zero: ZERO_RGB, pos: POS_RGB, neg: NEG_RGB } = colors;
    const t = Math.max(-1, Math.min(1, v / absMax));
    const to = t >= 0 ? POS_RGB : NEG_RGB;
    const a = Math.abs(t);
    const r = Math.round(ZERO_RGB[0] + (to[0] - ZERO_RGB[0]) * a);
    const g = Math.round(ZERO_RGB[1] + (to[1] - ZERO_RGB[1]) * a);
    const b = Math.round(ZERO_RGB[2] + (to[2] - ZERO_RGB[2]) * a);
    return `rgb(${r},${g},${b})`;
  }

  // The tooltip is a global singleton — clear it if this component unmounts mid-hover.
  onDestroy(hideTip);

  // Track devicePixelRatio reactively (a matchMedia "resolution" query fires when the
  // window moves to a different-DPI display) so the canvas re-renders crisply there.
  let dpr = $state(typeof devicePixelRatio === "number" ? devicePixelRatio : 1);
  $effect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia(`(resolution: ${dpr}dppx)`);
    const update = () => {
      dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 1;
    };
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  });

  // Redraw whenever the data or geometry changes; devicePixelRatio-aware so cells
  // stay crisp on retina displays.
  $effect(() => {
    const el = canvasEl;
    if (!el || rows === 0 || cols === 0) return;
    el.width = Math.max(1, Math.round(cssW * dpr));
    el.height = Math.max(1, Math.round(cssH * dpr));
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = el.getContext("2d");
    } catch {
      ctx = null; // some environments (jsdom) throw instead of returning null
    }
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const gap = Math.min(cellW, cellH) >= 8 ? 1 : 0; // hairline grid when cells are big enough
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = cellColor(grid[r][c]);
        ctx.fillRect(c * cellW, r * cellH, cellW - gap, cellH - gap);
      }
    }
  });

  function hitCell(e: MouseEvent): { row: number; col: number } | null {
    if (!canvasEl || cellW === 0 || cellH === 0) return null;
    const rect = canvasEl.getBoundingClientRect();
    const col = Math.floor((e.clientX - rect.left) / cellW);
    const row = Math.floor((e.clientY - rect.top) / cellH);
    if (row < 0 || row >= rows || col < 0 || col >= cols) return null;
    return { row, col };
  }

  function formatValue(v: number): string {
    return String(Number(v.toPrecision(6)));
  }

  function describe(row: number, col: number): string {
    const rl = rowLabels?.[row] ?? `row ${row}`;
    const cl = colLabels?.[col] ?? `column ${col}`;
    return `${rl} · ${cl} · ${formatValue(grid[row][col])}`;
  }

  function onMove(e: MouseEvent) {
    const hit = hitCell(e);
    if (!hit) {
      hideTip();
      return;
    }
    showTip(e, describe(hit.row, hit.col));
  }

  // --- keyboard cursor ------------------------------------------------------------
  let cursor = $state<{ row: number; col: number } | null>(null);
  const cursorText = $derived(
    cursor && cursor.row < rows && cursor.col < cols ? describe(cursor.row, cursor.col) : "",
  );

  function moveCursor(row: number, col: number): void {
    cursor = {
      row: Math.max(0, Math.min(rows - 1, row)),
      col: Math.max(0, Math.min(cols - 1, col)),
    };
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    showTip(
      {
        clientX: rect.left + (cursor.col + 0.5) * cellW,
        clientY: rect.top + (cursor.row + 0.5) * cellH,
      },
      describe(cursor.row, cursor.col),
    );
  }

  function openEditor(row: number, col: number): void {
    hideTip();
    editor = { row, col };
    editorText = formatValue(grid[row][col]);
    editorSeed = editorText;
  }

  function onClick(e: MouseEvent) {
    if (!editable) return;
    const hit = hitCell(e);
    if (!hit) return;
    openEditor(hit.row, hit.col);
  }

  /** What openEditor seeded the editor with — an unchanged value must not be written. */
  let editorSeed = "";

  function commitEdit() {
    if (!editor) return;
    // An emptied editor must CANCEL like Escape, never commit: Number("") and
    // Number(null) are both 0, so committing blindly silently writes 0. (The input
    // is type="number", so Svelte's bind coerces an emptied field to null at
    // runtime despite the string typing.)
    const text = String(editorText ?? "").trim();
    if (text === "") {
      editor = null;
      return;
    }
    // Opening a cell and clicking away without typing must be a no-op. It used to
    // commit the SEEDED display string, which formatValue() has already rounded to 6
    // significant digits — so merely looking at a weight silently rewrote it (lossily)
    // and flagged the whole model "hand-edited".
    if (text === editorSeed) {
      editor = null;
      return;
    }
    const v = Number(text);
    if (Number.isFinite(v)) onCellEdit?.(editor.row, editor.col, v);
    editor = null;
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && editor) {
      e.stopPropagation();
      editor = null; // close without committing
      return;
    }
    if (rows === 0 || cols === 0) return;
    const at = cursor ?? { row: 0, col: 0 };
    const step: Record<string, [number, number]> = {
      ArrowUp: [at.row - 1, at.col],
      ArrowDown: [at.row + 1, at.col],
      ArrowLeft: [at.row, at.col - 1],
      ArrowRight: [at.row, at.col + 1],
      Home: [at.row, 0],
      End: [at.row, cols - 1],
    };
    if (e.key in step) {
      e.preventDefault();
      if (cursor === null) moveCursor(0, 0);
      else moveCursor(...step[e.key]);
    } else if (e.key === "Enter" && editable && cursor) {
      e.preventDefault();
      openEditor(cursor.row, cursor.col);
    }
  }

  function closeEditor(): void {
    commitEdit();
    canvasEl?.focus();
  }

  function leave(): void {
    cursor = null;
    hideTip();
  }

  function onEditorKeydown(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      closeEditor();
    } else if (e.key === "Escape") {
      e.stopPropagation();
      editor = null;
      canvasEl?.focus();
    }
  }

  function autofocus(node: HTMLInputElement) {
    node.focus();
    node.select();
  }
</script>

<div class="frame" style:padding-left={`${labelW}px`} style:padding-top={`${labelW}px`}>
{#if labelled}
  <div class="rows" aria-hidden="true" style:top={`${labelW}px`} style:width={`${labelW}px`}>
    {#each rowLabels! as l, i (i)}<span style:height={`${cellH}px`} style:line-height={`${cellH}px`}>{l}</span>{/each}
  </div>
  <div class="cols" aria-hidden="true" style:left={`${labelW}px`} style:height={`${labelW}px`}>
    {#each colLabels! as l, i (i)}<span style:width={`${cellW}px`} style:line-height={`${cellW}px`}>{l}</span>{/each}
  </div>
{/if}
<div class="heatmap" style:width={`${cssW}px`} style:height={`${cssH}px`}>
  <!-- The arrow keys belong to this widget, so screen readers must pass them through. -->
  <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
  <canvas
    bind:this={canvasEl}
    style:width={`${cssW}px`}
    style:height={`${cssH}px`}
    class:editable
    role="application"
    aria-label={`matrix with ${rows} rows and ${cols} columns. Arrow keys read the cells${
      editable ? ", Enter edits one" : ""
    }.`}
    tabindex="0"
    data-testid="matrix-heatmap"
    onmousemove={onMove}
    onmouseleave={hideTip}
    onclick={onClick}
    onkeydown={onKeydown}
    onblur={leave}
  ></canvas>
  <span class="sr-only" aria-live="polite">{cursorText}</span>
  {#if cursor && !editor}
    <span
      class="cursor"
      aria-hidden="true"
      style:left={`${cursor.col * cellW}px`}
      style:top={`${cursor.row * cellH}px`}
      style:width={`${cellW}px`}
      style:height={`${cellH}px`}
    ></span>
  {/if}
  {#if editor}
    <input
      class="cell-editor"
      type="number"
      step="any"
      aria-label="new value for this cell"
      data-testid="heatmap-cell-editor"
      style:left={`${Math.min(editor.col * cellW, Math.max(0, cssW - 76))}px`}
      style:top={`${editor.row * cellH}px`}
      bind:value={editorText}
      use:autofocus
      onkeydown={onEditorKeydown}
      onblur={commitEdit}
    />
  {/if}
</div>
</div>

<style>
  .frame {
    position: relative;
    display: inline-block;
  }
  .rows,
  .cols {
    position: absolute;
    left: 0;
    top: 0;
    display: flex;
    font-family: var(--mono);
    font-size: 0.75rem;
    color: var(--text-dim);
  }
  .rows {
    flex-direction: column;
    padding: 1px 8px 0 0;
    text-align: right;
  }
  .cols {
    padding: 0 0 8px 1px;
  }
  .rows span,
  .cols span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: pre;
  }
  .cols span {
    writing-mode: vertical-rl;
    transform: rotate(180deg);
    height: 100%;
  }
  .heatmap {
    position: relative;
    display: inline-block;
    border: 1px solid var(--border);
    border-radius: 8px;
    overflow: hidden;
    background: var(--bg-elev);
  }
  canvas {
    display: block;
  }
  .cursor {
    position: absolute;
    pointer-events: none;
    outline: 2px solid var(--text);
    outline-offset: -1px;
  }
  canvas.editable {
    cursor: pointer;
  }
  canvas:focus-visible {
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  .cell-editor {
    position: absolute;
    width: 76px;
    padding: 0.15rem 0.3rem;
    font-family: var(--mono);
    font-size: 0.74rem;
    color: var(--text);
    background: var(--bg-elev-2);
    border: 1px solid var(--accent);
    border-radius: 6px;
    box-shadow: var(--shadow);
  }
</style>
