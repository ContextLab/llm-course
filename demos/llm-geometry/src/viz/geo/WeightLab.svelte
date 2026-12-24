<script lang="ts">
  import {
    client,
    type GeoMatrixName,
    type GeoPresetName,
    type GeoWeightsData,
  } from "../../lib/dataClient";
  import { geoModelNote, geoWeightsToken } from "../../lib/explorerStores";
  import MatrixHeatmap from "../../lib/MatrixHeatmap.svelte";
  import { errorText } from "../../lib/errorText";

  // Weight Lab (spec acceptance 2.3): inspect any of the tiny model's matrices, apply
  // presets or edit 3×3 cells directly; every edit round-trips through POST
  // /api/geo/weights and the returned content-hash weights_token (persisted in
  // sessionStorage via the geoWeightsToken store) so the vector field, trace and
  // attention all recompute against the edited model.
  interface Props {
    label: (id: number) => string; // token id -> text, for embedding row labels
    // The canonical learned checkpoint's content-hash id (from /api/geo/spec).
    // Weight tokens are content-hashes too, so a minted token EQUAL to this id means
    // the edit chain reproduced the learned weights bit-for-bit (e.g. preset
    // `learned`) — that state is shown and treated as "no edit" (G1).
    checkpointId?: string | null;
  }
  let { label, checkpointId = null }: Props = $props();

  const MATRICES: GeoMatrixName[] = ["embedding", "W_Q", "W_K", "W_V", "W_O"];
  const PRESETS: GeoPresetName[] = ["identity", "toeplitz_fuzzy", "random", "random_autocorr", "zero", "learned"];
  // The random presets come from numpy's generator, which the browser cannot reproduce
  // bit for bit, so the matrices for these seeds are shipped with the page
  // (src/lib/geoEngine/presetFixtures.json).
  const PRESET_NAMES: Record<GeoPresetName, string> = {
    identity: "identity (copies its input)",
    toeplitz_fuzzy: "blurred identity",
    random: "random numbers",
    random_autocorr: "random, smoothed",
    zero: "all zeros",
    learned: "original trained values",
  };
  const presets = $derived(PRESETS.filter((p) => !(isEmbedding && p === "zero")));
  $effect(() => {
    if (isEmbedding && preset === "zero") preset = "identity";
  });
  const FIXTURE_SEEDS = [0, 1, 2, 7];

  let matrix = $state<GeoMatrixName>("W_V");
  let layer = $state(0);
  let preset = $state<GeoPresetName>("identity");
  let seed = $state(0); // used only for the random presets
  let data = $state<GeoWeightsData | null>(null);
  let loading = $state(false);
  let posting = $state(false);
  let error = $state("");
  let runId = 0;

  const isEmbedding = $derived(matrix === "embedding");
  // Content-based "edited" state: a non-null token whose hash matches the learned
  // checkpoint is NOT an edit. Decision (G1): we normalize such tokens to null (the
  // canonical learned state) rather than keep them — sessionStorage, the badge, and
  // every geo fetch then agree on one representation of "learned".
  const editedActive = $derived($geoWeightsToken !== null && $geoWeightsToken !== checkpointId);
  $effect(() => {
    // Self-heal tokens persisted before this rule (or minted below on a slow path).
    if (checkpointId && $geoWeightsToken === checkpointId) {
      geoModelNote.set(null);
      geoWeightsToken.set(null);
    }
  });
  // Embedding (1003×3) renders transposed as a horizontally scrollable ribbon:
  // columns = tokens, rows = x/y/z. 12px cells keep the canvas under browser limits.
  const displayGrid = $derived.by(() => {
    if (!data) return [] as number[][];
    if (!isEmbedding) return data.values;
    const [x, y, z] = [0, 1, 2].map((d) => data!.values.map((row) => row[d]));
    return [x, y, z];
  });
  const cellMax = $derived(Math.max(1e-9, ...displayGrid.flat().map(Math.abs)));
  const dimLabels = ["x", "y", "z"];
  const tokenLabels = $derived(
    isEmbedding && data ? data.values.map((_, i) => `"${label(i)}" (token ${i})`) : undefined,
  );

  $effect(() => {
    // reload the displayed matrix whenever the picker or the active token changes
    void loadWeights(matrix, isEmbedding ? undefined : layer, $geoWeightsToken ?? undefined);
  });

  async function loadWeights(m: GeoMatrixName, l: number | undefined, token: string | undefined) {
    const my = ++runId;
    loading = true;
    error = "";
    try {
      const d = await client.getGeoWeights({ matrix: m, layer: l, weights_token: token });
      if (my !== runId) return;
      data = d;
    } catch (e) {
      if (my !== runId) return;
      error = errorText(e);
    } finally {
      if (my === runId) loading = false;
    }
  }

  async function post(edits: { layer: number; matrix: GeoMatrixName; preset?: GeoPresetName; values?: number[][]; seed?: number }[]) {
    posting = true;
    error = "";
    try {
      const res = await client.postGeoWeights({ base: $geoWeightsToken ?? "learned", edits });
      // Minted token == learned checkpoint hash ⇒ bit-identical weights ⇒ no-edit:
      // store the canonical null instead (G1). Otherwise persist it; every geo fetch
      // now uses it.
      const backToCanonical = res.weights_token === checkpointId;
      geoModelNote.set(backToCanonical ? null : "hand-edited weights");
      geoWeightsToken.set(backToCanonical ? null : res.weights_token);
    } catch (e) {
      error = errorText(e);
    } finally {
      posting = false;
    }
  }

  const seededPreset = $derived(preset === "random" || preset === "random_autocorr");

  function applyPreset() {
    const edit: { layer: number; matrix: GeoMatrixName; preset: GeoPresetName; seed?: number } = {
      layer: isEmbedding ? 0 : layer,
      matrix,
      preset,
    };
    if (seededPreset) edit.seed = seed;
    void post([edit]);
  }

  /** Few enough digits to fit the box. Editing one cell keeps the others at full precision. */
  const short = (v: number): number => Number(v.toPrecision(Math.abs(v) < 0.1 ? 2 : 3));

  function onCellEdit(row: number, col: number, value: number) {
    if (!data || isEmbedding) return;
    if (!Number.isFinite(value)) {
      error = "A weight has to be a number, such as 0.5.";
      return;
    }
    const values = data.values.map((r, ri) => r.map((v, ci) => (ri === row && ci === col ? value : v)));
    void post([{ layer, matrix, values }]);
  }

  function resetToLearned() {
    geoModelNote.set(null);
    geoWeightsToken.set(null); // canonical learned checkpoint everywhere
    error = "";
  }
</script>

<div class="panel-body" data-testid="geo-weight-panel">
  <div class="head">
    <h4>Edit a weight matrix</h4>
    {#if editedActive}
      <span class="badge edited">{$geoModelNote ?? "a model you made"}</span>
      <button class="ghost" data-testid="geo-reset" onclick={resetToLearned}>Back to the original</button>
    {:else}
      <span class="badge learned">original model</span>
    {/if}
  </div>
  <p class="panel-note">
    Pick a matrix. Type a new value for one of its nine numbers, or fill the whole matrix at
    once. The sphere, the attention map and the predictions are recomputed right away. The original
    is kept.
  </p>

  <div class="picker">
    <label class="field">
      <span>Matrix</span>
      <select bind:value={matrix} data-testid="geo-matrix">
        {#each MATRICES as m (m)}<option value={m}>{m}</option>{/each}
      </select>
    </label>
    {#if !isEmbedding}
      <label class="field">
        <span>Layer</span>
        <select bind:value={layer} data-testid="geo-weight-layer">
          {#each [0, 1, 2, 3] as l (l)}<option value={l}>{l}</option>{/each}
        </select>
      </label>
    {/if}
    <label class="field">
      <span>Fill with</span>
      <select bind:value={preset} data-testid="geo-preset">
        {#each presets as p (p)}<option value={p}>{PRESET_NAMES[p]}</option>{/each}
      </select>
    </label>
    {#if seededPreset}
      <label class="field">
        <span>Random draw</span>
        <select bind:value={seed} data-testid="geo-seed">
          {#each FIXTURE_SEEDS as s (s)}<option value={s}>{s}</option>{/each}
        </select>
      </label>
    {/if}
    <button data-testid="geo-apply" onclick={applyPreset} disabled={posting}>
      {posting ? "Applying…" : "Apply"}
    </button>
  </div>

  {#if error}
    <div class="error" data-testid="geo-error" role="alert">{error}</div>
  {/if}

  {#if data}
    <p class="hint">
      {#if isEmbedding}
        The embedding: 1,003 columns, one per token, and three rows for x, y and z. Scroll sideways
        to see more. It is too large to edit number by number, so fill it instead.
      {:else}
        <b>{matrix}</b>, layer {layer}. Orange is positive and blue is negative.
      {/if}
    </p>
    {#if isEmbedding}
      <div class="ribbon">
        <MatrixHeatmap values={displayGrid} rowLabels={dimLabels} colLabels={tokenLabels} maxCanvasPx={12040} />
      </div>
    {:else}
      <div class="cells" data-testid="geo-cells">
        {#each displayGrid as row, r (r)}
          {#each row as v, c (c)}
            <input
              type="number"
              step="any"
              aria-label={`${matrix}, row ${r}, column ${c}`}
              style:--w={Math.min(1, Math.abs(v) / cellMax).toFixed(3)}
              class:neg={v < 0}
              value={short(v)}
              onchange={(e) => {
                const text = e.currentTarget.value.trim();
                // An emptied box means "never mind", not 0.
                if (text === "") e.currentTarget.value = String(short(v));
                else onCellEdit(r, c, Number(text));
              }}
            />
          {/each}
        {/each}
      </div>
    {/if}
  {:else if loading}
    <p class="hint">Loading the matrix…</p>
  {/if}
</div>

<style>
  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .panel-note {
    margin: 0.1rem 0 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--text-dim);
  }
  .head {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  h4 {
    margin: 0;
    font-size: 0.95rem;
  }
  .badge {
    font-size: 0.82rem;
    padding: 0.12rem 0.5rem;
    border-radius: 999px;
    font-family: var(--mono);
  }
  .badge.edited {
    color: var(--warn-text);
    background: color-mix(in srgb, var(--warn) 14%, transparent);
    border: 1px solid color-mix(in srgb, var(--warn) 40%, transparent);
  }
  .badge.learned {
    color: var(--good);
    background: color-mix(in srgb, var(--good) 10%, transparent);
  }
  .ghost {
    background: var(--bg-elev-2);
    color: var(--text-dim);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.22rem 0.55rem;
    font-size: 0.88rem;
    font-family: var(--mono);
  }
  .ghost:hover {
    color: var(--text);
    border-color: var(--accent);
    filter: none;
  }
  .picker {
    display: flex;
    align-items: flex-end;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: 0.88rem;
    color: var(--text-dim);
  }
  .field select {
    padding: 0.35rem 0.5rem;
    font-size: 0.92rem;
    width: auto;
  }
  .picker button {
    padding: 0.4rem 0.9rem;
    font-size: 0.92rem;
  }
  .hint {
    margin: 0;
    font-size: 0.88rem;
    color: var(--text-dim);
  }
  .cells {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 6rem));
    gap: 4px;
  }
  .cells input {
    appearance: textfield; /* no arrows: they would cover the digits */
    width: 100%;
    padding: 0.5rem 0.4rem;
    font-family: var(--mono);
    font-size: 0.85rem;
    text-align: right;
    color: var(--text);
    background: color-mix(in srgb, var(--positive) calc(var(--w) * 35%), var(--bg-elev));
  }
  .cells input.neg {
    background: color-mix(in srgb, var(--negative) calc(var(--w) * 35%), var(--bg-elev));
  }
  .cells input::-webkit-inner-spin-button {
    appearance: none;
  }
  .ribbon {
    max-width: 100%;
    overflow-x: auto;
    padding-bottom: 0.3rem;
  }
  .error {
    background: color-mix(in srgb, var(--bad) 12%, transparent);
    color: var(--bad);
    border: 1px solid color-mix(in srgb, var(--bad) 30%, transparent);
    border-radius: 10px;
    padding: 0.5rem 0.7rem;
    font-size: 0.92rem;
  }
</style>
