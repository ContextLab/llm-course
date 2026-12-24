<script lang="ts">
  import { onDestroy } from "svelte";

  import {
    client,
    ApiError,
    debounced,
    type CorpusStatsResult,
    type GeoTrainScratchResult,
  } from "../../lib/dataClient";
  import { corpusStats } from "../../lib/geoEngine/scratch";
  import { geoModelNote, geoWeightsToken } from "../../lib/explorerStores";
  import { errorText } from "../../lib/errorText";
  import SegmentedControl from "../../lib/SegmentedControl.svelte";
  import Progress from "../../lib/Progress.svelte";
  import { registerWork, releaseWork } from "../../lib/stores";

  // Train a BRAND NEW model on your own corpus (feature 004, FR-420), and save/load
  // models as files (FR-422).
  //
  // This is deliberately separate from the fine-tune panel: fine-tuning keeps the ACTIVE
  // model's vocabulary, so fine-tuning the shipped checkpoint on text Alice in Wonderland
  // does not cover mostly becomes <unk>. Training from scratch rebuilds the vocabulary
  // from YOUR text, which is the only way the model can actually learn a different domain
  // — and the reason a saved model has to carry its vocabulary with it (and why every
  // model DERIVED from it by a fine-tune or an edit carries that vocabulary too).
  //
  // The result banner reports `learned`: a run on structureless text ends at the uniform
  // baseline ln(1003) ≈ 6.91 and genuinely cannot do better, but announcing it as a
  // trained model with no further comment was a lie of omission.
  type Source = "paste" | "file" | "hf";

  let source = $state<Source>("paste");
  let text = $state("");
  let file = $state<File | null>(null);
  let hfDataset = $state("");
  let epochs = $state(12);
  let busy = $state(false);
  let progress = $state(0);
  let progressMsg = $state("");
  let error = $state("");
  let result = $state<GeoTrainScratchResult | null>(null);
  let stats = $state<CorpusStatsResult | null>(null);
  let unsubscribe: (() => void) | null = null;

  // Save / load
  let ioError = $state("");
  let ioNote = $state("");
  let fileInput: HTMLInputElement | undefined = $state();

  /**
   * From-scratch training is work a tab switch would destroy: leaving the tab unmounts
   * this panel, `unsubscribe` drops the progress stream, and the run's result never
   * reaches anyone — silently, until the shell learned to ask (red-team D, F2, reported
   * against the Lexicon Lab and true here for the same structural reason).
   */
  const WORK_ID = "geo-train";
  $effect(() => {
    if (busy) registerWork(WORK_ID, "a training run on the Geometry tab");
    else releaseWork(WORK_ID);
  });

  onDestroy(() => {
    unsubscribe?.();
    statsDeb.cancel();
    releaseWork(WORK_ID);
  });

  // Live corpus stats, so the vocabulary requirement is visible BEFORE a long run
  // that would be refused.
  //
  // Computed LOCALLY, not via GET /api/geo/corpus_stats: a real corpus is hundreds of
  // kilobytes and would not survive a query string (measured — the request simply
  // fails and the counter silently vanished). The rule is pure text processing and
  // geoScratch.test.ts proves the TS implementation reproduces the Python tokenizer's
  // vocabulary exactly, so there is nothing to gain from the round-trip.
  const statsDeb = debounced((t: string) => {
    stats = t.trim() ? corpusStats(t) : null;
  }, 250);

  $effect(() => {
    if (source === "paste") statsDeb(text);
    else stats = null;
  });

  const enoughText = $derived(
    stats === null || stats.n_distinct >= stats.vocab_words_required,
  );

  function onFileChange(e: Event): void {
    const input = e.currentTarget as HTMLInputElement;
    file = input.files?.[0] ?? null;
  }

  async function submitOnce(): Promise<GeoTrainScratchResult> {
    if (source === "file") {
      if (!file) throw new ApiError("InvalidParamError", "Choose a .txt or .md file first.");
      if (!/\.(txt|md)$/i.test(file.name)) {
        throw new ApiError("InvalidParamError", `Choose a .txt or .md file. ${file.name} is neither.`);
      }
      return client.geoTrainScratch({ text: await file.text(), epochs });
    }
    if (source === "hf") {
      if (!hfDataset.trim()) {
        throw new ApiError(
          "InvalidParamError",
          "Enter the name of a dataset, such as roneneldan/TinyStories.",
        );
      }
      return client.geoTrainScratch({ hf_dataset: hfDataset.trim(), epochs });
    }
    if (!text.trim()) throw new ApiError("InvalidParamError", "Paste some text to train on first.");
    return client.geoTrainScratch({ text, epochs });
  }

  async function run(): Promise<void> {
    unsubscribe?.();
    unsubscribe = null;
    busy = true;
    error = "";
    result = null;
    progress = 0;
    progressMsg = "starting…";
    try {
      const first = await submitOnce();
      if (first.ready) {
        finish(first);
        return;
      }
      if (!first.job_id) {
        throw new ApiError("ComputeError", "Training did not start. Try again.");
      }
      unsubscribe = client.subscribeProgress(first.job_id, {
        onProgress: (p, m) => {
          progress = p;
          progressMsg = m;
        },
        onDone: (data) => {
          const d = data as unknown as GeoTrainScratchResult | undefined;
          if (d && typeof d.weights_token === "string") finish({ ...d, ready: true });
          else fail(new ApiError("ComputeError", "Training finished without a result. Try again."));
        },
        onError: (type, message) => fail(new ApiError(type, message)),
      });
    } catch (e) {
      fail(e);
    }
  }

  function finish(r: GeoTrainScratchResult): void {
    busy = false;
    result = r;
    // The new model becomes active, so the sphere re-renders under its own geometry
    // AND its own vocabulary.
    if (r.weights_token) {
      geoModelNote.set(
        source === "hf"
          ? `trained from scratch on ${hfDataset.trim()}`
          : "trained from scratch on your text",
      );
      geoWeightsToken.set(r.weights_token);
    }
  }

  function fail(e: unknown): void {
    busy = false;
    error = errorText(e);
  }

  // --- save / load ------------------------------------------------------------------

  async function saveModel(): Promise<void> {
    ioError = "";
    ioNote = "";
    try {
      const bundle = await client.geoExportModel($geoWeightsToken ?? "learned");
      const blob = new Blob([JSON.stringify(bundle)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `geotransformer-${bundle.weights_token.slice(0, 8)}.llmgeo.json`;
      a.click();
      URL.revokeObjectURL(url);
      ioNote = `Saved ${a.download}`;
    } catch (e) {
      ioError = errorText(e);
    }
  }

  async function loadModel(e: Event): Promise<void> {
    ioError = "";
    ioNote = "";
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = ""; // allow re-picking the same file
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      const loaded = await client.geoImportModel(parsed);
      geoModelNote.set(`loaded from ${f.name}`);
      geoWeightsToken.set(loaded.weights_token);
      ioNote = `Loaded ${f.name}. The views above now show it.`;
    } catch (err) {
      if (err instanceof SyntaxError) ioError = `${f.name} is not a model file saved from this tab.`;
      else ioError = errorText(err);
    }
  }
</script>

<div class="panel-body" data-testid="geo-train">
  <h4>Train a new model from scratch</h4>
  <p class="panel-note">
    This starts over with random weights and a new vocabulary: the 1,000 most common words and
    punctuation marks in your text. So the text has to contain at least 1,000 different ones. A
    long story or a book works. For example, save the plain text of
    <a href="https://www.gutenberg.org/ebooks/12" target="_blank" rel="noopener">Through the Looking-Glass</a>
    from Project Gutenberg and upload it here.
  </p>

  <SegmentedControl
    testid="geo-train-source"
    label="Where the text comes from"
    value={source}
    onSelect={(v) => (source = v as Source)}
    options={[
      { value: "paste", label: "Paste text" },
      { value: "file", label: "Upload a file" },
      { value: "hf", label: "Hugging Face" },
    ]}
  />

  {#if source === "paste"}
    <textarea
      data-testid="geo-train-text"
      aria-label="Text to train on"
      bind:value={text}
      placeholder="Paste a long text"
    ></textarea>
    {#if stats}
      <p class="stats" class:short={!enoughText} data-testid="geo-train-stats">
        {stats.n_tokens.toLocaleString()} tokens, {stats.n_distinct.toLocaleString()} different ones.
        {#if !enoughText}
          Training needs {stats.vocab_words_required.toLocaleString()}, so add more text ({(stats.vocab_words_required - stats.n_distinct).toLocaleString()} to go).
        {:else}
          That is enough.
        {/if}
      </p>
    {/if}
  {:else if source === "file"}
    <input type="file" aria-label="Text file to train on" accept=".txt,.md,text/plain,text/markdown" onchange={onFileChange} data-testid="geo-train-file" />
    <span class="hint">Plain text (.txt or .md). The file stays on your computer.</span>
  {:else}
    <input
      type="text"
      aria-label="Hugging Face dataset name"
      bind:value={hfDataset}
      placeholder="roneneldan/TinyStories"
      data-testid="geo-train-hf"
    />
    <span class="hint">The name of a public text dataset. The page reads a small sample of its rows.</span>
  {/if}

  <label class="epochs">
    <span>Passes through the text (epochs): <b>{epochs}</b></span>
    <input type="range" min="1" max="30" step="1" bind:value={epochs} data-testid="geo-train-epochs" />
  </label>

  <button
    class="go"
    data-testid="geo-train-run"
    disabled={busy || (source === "paste" && !enoughText)}
    onclick={() => void run()}
  >{busy ? "Training…" : "Train from scratch"}</button>

  {#if busy}
    <Progress {progress} message={progressMsg} />
  {/if}

  {#if error}
    <div class="err" data-testid="geo-train-error" role="alert">{error}</div>
  {/if}

  {#if result?.weights_token}
    <div class="ok" data-testid="geo-train-result" role="status">
      Trained a new model on {result.n_tokens?.toLocaleString()} tokens, {result.epochs}
      {result.epochs === 1 ? "epoch" : "epochs"}. Final loss: {result.final_loss?.toFixed(2)}. Random
      guessing scores 6.91, and lower is better. The views above now show this model and its words.
    </div>
    {#if result.learned === false && result.uniform_baseline != null}
      <!-- Not a failure of the trainer: text with no structure in it has nothing to learn,
           and the message above reads as success, so say what the run actually did. -->
      <div class="not-learned" data-testid="geo-train-not-learned">
        <b>This model has not learned anything yet.</b>
        Its loss, {result.final_loss?.toFixed(2)}, is about the same as guessing at random
        ({result.uniform_baseline.toFixed(2)}). Either it needs more epochs, or the text has no
        pattern to learn.
      </div>
    {/if}
  {/if}

  <div class="divider"></div>
  <div class="io">
    <span class="hint">A model you make is lost when you close this tab. Save it to a file to keep it.</span>
    <div class="io-row">
      <button data-testid="geo-save-model" onclick={() => void saveModel()}>Save model</button>
      <button data-testid="geo-load-model" onclick={() => fileInput?.click()}>Load model</button>
      <input
        bind:this={fileInput}
        type="file"
        accept=".json,application/json"
        class="hidden-file"
        tabindex="-1"
        aria-label="Model file to load"
        data-testid="geo-load-model-input"
        onchange={(e) => void loadModel(e)}
      />
    </div>
    {#if ioError}<div class="err" data-testid="geo-io-error" role="alert">{ioError}</div>{/if}
    {#if ioNote}<div class="ok" data-testid="geo-io-note" role="status">{ioNote}</div>{/if}
  </div>
</div>

<style>
  .panel-body { display: flex; flex-direction: column; gap: 0.55rem; }
  h4 { margin: 0; font-size: 0.95rem; }
  .hint { font-size: 0.88rem; color: var(--text-dim); line-height: 1.4; }
  .panel-note { margin: 0.1rem 0 0; font-size: 0.88rem; line-height: 1.55; color: var(--text-dim); }
  textarea { min-height: 84px; resize: vertical; font-size: 0.92rem; }
  .stats { margin: 0; font-size: 0.88rem; font-family: var(--mono); color: var(--good); }
  .stats.short { color: var(--warn-text); }
  .epochs { display: flex; flex-direction: column; gap: 0.22rem; font-size: 0.88rem; color: var(--text-dim); }
  .epochs b { color: var(--text); font-variant-numeric: tabular-nums; }
  .go { align-self: flex-start; }
  .go:disabled { opacity: 0.45; cursor: default; }
  .err {
    background: color-mix(in srgb, var(--bad) 10%, transparent); color: var(--bad);
    border: 1px solid color-mix(in srgb, var(--bad) 30%, transparent); border-radius: 9px;
    padding: 0.45rem 0.6rem; font-size: 0.92rem; line-height: 1.45;
  }
  .ok {
    background: color-mix(in srgb, var(--good) 8%, transparent); color: var(--good);
    border: 1px solid color-mix(in srgb, var(--good) 28%, transparent); border-radius: 9px;
    padding: 0.45rem 0.6rem; font-size: 0.92rem; line-height: 1.45;
  }
  .not-learned {
    background: color-mix(in srgb, var(--warn) 10%, transparent); color: var(--warn-text);
    border: 1px solid color-mix(in srgb, var(--warn) 32%, transparent); border-radius: 9px;
    padding: 0.45rem 0.6rem; font-size: 0.88rem; line-height: 1.5;
  }
  .not-learned b { color: var(--warn-text); }
  .divider { height: 1px; background: var(--border); margin: 0.15rem 0; }
  .io { display: flex; flex-direction: column; gap: 0.4rem; }
  .io-row { display: flex; gap: 0.4rem; flex-wrap: wrap; }
  .io-row button {
    background: var(--bg-elev); color: var(--text-dim); border: 1px solid var(--border);
    border-radius: 8px; padding: 0.28rem 0.7rem; font-size: 0.88rem; font-family: var(--mono);
  }
  .io-row button:hover { color: var(--text); border-color: var(--accent); }
  .hidden-file { display: none; }
</style>
