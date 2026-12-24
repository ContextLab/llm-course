<script lang="ts">
  import { onDestroy } from "svelte";

  import { client, ApiError, type GeoFinetuneResult } from "../../lib/dataClient";
  import { geoModelNote, geoWeightsToken } from "../../lib/explorerStores";
  import { errorText } from "../../lib/errorText";
  import SegmentedControl from "../../lib/SegmentedControl.svelte";
  import Progress from "../../lib/Progress.svelte";
  import { registerWork, releaseWork } from "../../lib/stores";

  // Fine-tune the tiny model on the student's own data (FR-106): pasted text, an
  // uploaded .txt/.md, or an HF dataset id. Real SGD runs as a job (SSE phase
  // "finetune"); the finished checkpoint is a NEW content-hash weights_token (the
  // canonical `learned` checkpoint is never mutated) which becomes the active token,
  // so the sphere immediately re-renders under the fine-tuned weights.
  type Source = "paste" | "file" | "hf";

  let source = $state<Source>("paste");
  let text = $state("");
  let file = $state<File | null>(null);
  let hfDataset = $state("");
  let steps = $state(100);
  let busy = $state(false);
  let progress = $state(0);
  let progressMsg = $state("");
  let error = $state("");
  let result = $state<{ before: number; after: number } | null>(null);
  /** How much of the fine-tuning stream the ACTIVE model's vocabulary knew. A loss drop
   * is only "on your text" to the extent your text was in the vocabulary, so this is
   * shown beside the loss rather than left for the user to assume. */
  let unk = $state<{ nTokens: number; nUnk: number; rate: number } | null>(null);
  /** What the finished run was actually trained on — "your text" was printed even for
   * a Hugging Face dataset, which is not the user's text at all. */
  let sourceLabel = $state("your text");
  let unsubscribe: (() => void) | null = null;

  /** Same as the scratch panel: an in-flight fine-tune dies with this component. */
  const WORK_ID = "geo-finetune";
  $effect(() => {
    if (busy) registerWork(WORK_ID, "a fine-tuning run on the Geometry tab");
    else releaseWork(WORK_ID);
  });

  onDestroy(() => {
    unsubscribe?.();
    releaseWork(WORK_ID);
  });

  function onFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    file = input.files?.[0] ?? null;
  }

  function submitOnce(): Promise<GeoFinetuneResult> {
    const base = $geoWeightsToken ?? "learned";
    if (source === "file") {
      if (!file) throw new ApiError("InvalidParamError", "Choose a .txt or .md file first.");
      return client.geoFinetuneFile(file, file.name, { steps, base });
    }
    if (source === "hf") {
      if (!hfDataset.trim()) throw new ApiError("InvalidParamError", "Enter the name of a dataset, such as roneneldan/TinyStories.");
      return client.geoFinetune({ hf_dataset: hfDataset.trim(), steps, base });
    }
    if (!text.trim()) throw new ApiError("InvalidParamError", "Paste some text to fine-tune on first.");
    return client.geoFinetune({ text, steps, base });
  }

  async function run() {
    unsubscribe?.();
    unsubscribe = null;
    busy = true;
    error = "";
    result = null;
    unk = null;
    progress = 0;
    progressMsg = "starting…";
    try {
      const first = await submitOnce();
      if (first.ready) {
        finish(first);
        return;
      }
      if (!first.job_id) throw new ApiError("ComputeError", "Training did not start. Try again.");
      unsubscribe = client.subscribeProgress(first.job_id, {
        onProgress: (p, m) => {
          progress = p;
          progressMsg = m;
        },
        onDone: (data) => {
          // The done event carries the minted token + losses directly — never
          // re-submit (a mid-run weight edit would change `base`, miss the cache,
          // and report a false failure for a SUCCESSFUL fine-tune).
          const d = data as unknown as GeoFinetuneResult | undefined;
          if (d && typeof d.weights_token === "string") {
            finish({ ...d, ready: true });
          } else {
            fail(
              new ApiError(
                "ComputeError",
                "Training finished without a result. Try again.",
              ),
            );
          }
        },
        onError: (_type, message) => fail(new ApiError(_type, message)),
      });
    } catch (e) {
      fail(e);
    }
  }

  function finish(r: GeoFinetuneResult) {
    busy = false;
    if (r.weights_token) {
      sourceLabel = source === "hf" ? hfDataset.trim() : source === "file" ? (file?.name ?? "your file") : "your text";
      geoModelNote.set(`fine-tuned on ${sourceLabel}`);
      geoWeightsToken.set(r.weights_token); // the geometry re-fetches under the new weights
    }
    if (r.loss_before != null && r.loss_after != null) {
      result = { before: r.loss_before, after: r.loss_after };
    }
    unk =
      r.n_tokens != null && r.n_unk != null && r.unk_rate != null
        ? { nTokens: r.n_tokens, nUnk: r.n_unk, rate: r.unk_rate }
        : null;
  }

  function fail(e: unknown) {
    busy = false;
    error = errorText(e);
  }
</script>

<div class="panel-body" data-testid="geo-finetune">
  <h4>Fine-tune it on your text</h4>
  <p class="panel-note">
    Fine-tuning continues the training of the model in use, with new text. It keeps the same 1,000
    words, so any other word is read as <code>&lt;unk&gt;</code>. If 90% or more of your text is unknown, the
    page will not train on it, because the model could only learn to predict
    <code>&lt;unk&gt;</code>. To teach it new words, train a new model instead.
  </p>

  <SegmentedControl
    testid="geo-finetune-source"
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
      rows="4"
      aria-label="Text to fine-tune on"
      data-testid="geo-finetune-text"
      placeholder="Paste a paragraph or two"
      bind:value={text}
    ></textarea>
  {:else if source === "file"}
    <input class="file" type="file" aria-label="Text file to fine-tune on" accept=".txt,.md" onchange={onFileChange} />
    <span class="hint">{file ? `${file.name}, ${(file.size / 1024).toFixed(1)} KB. ` : ""}Plain text (.txt or .md). The file stays on your computer.</span>
  {:else}
    <input type="text" aria-label="Hugging Face dataset name" placeholder="roneneldan/TinyStories" bind:value={hfDataset} data-testid="geo-finetune-hf" />
    <span class="hint">The name of a public text dataset. The page reads a small sample of its rows.</span>
  {/if}

  <label class="steps">
    <span>Training steps: <b>{steps}</b></span>
    <input type="range" min="10" max="500" step="10" bind:value={steps} />
  </label>

  <div class="actions">
    <button onclick={run} disabled={busy}>{busy ? "Fine-tuning…" : "Fine-tune"}</button>
  </div>
  {#if result}
    <p class="loss" role="status" data-testid="geo-finetune-loss">
      Loss on {sourceLabel}: <b>{result.before.toFixed(2)}</b> before, <b>{result.after.toFixed(2)}</b> after.
      Lower is better. The views above now show the fine-tuned model.
    </p>
  {/if}

  {#if unk}
    <!-- The loss above is only "on your text" to the extent your text was in the
         model's vocabulary. Stated always, and flagged once it is large enough to
         change how the number should be read. -->
    <p class="unk" class:high={unk.rate > 0.25} data-testid="geo-finetune-unk">
      {unk.nUnk.toLocaleString()} of {unk.nTokens.toLocaleString()} tokens ({Math.round(unk.rate * 100)}%)
      were not in the model's vocabulary and were read as <code>&lt;unk&gt;</code>.
      {#if unk.rate > 0.25}So part of the change in loss is about predicting <code>&lt;unk&gt;</code>, not about your words.{/if}
    </p>
  {/if}

  {#if busy && progressMsg}
    <Progress {progress} message={progressMsg} />
  {/if}
  {#if error}
    <div class="error" data-testid="geo-error" role="alert">{error}</div>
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
  h4 {
    margin: 0;
    font-size: 0.95rem;
  }
  .hint {
    font-size: 0.88rem;
    color: var(--text-dim);
  }
  textarea {
    font-size: 0.92rem;
  }
  .file {
    color: var(--text-dim);
    font-size: 0.92rem;
  }
  .steps {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.92rem;
    color: var(--text-dim);
  }
  .steps b {
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    flex-wrap: wrap;
  }
  .actions button {
    padding: 0.45rem 1rem;
    font-size: 0.92rem;
  }
  .loss {
    font-family: var(--mono);
    font-size: 0.92rem;
    color: var(--good);
  }
  .unk {
    font-size: 0.88rem;
    line-height: 1.5;
    color: var(--text-dim);
  }
  .unk.high {
    color: var(--warn, var(--bad));
    background: color-mix(in srgb, var(--warn) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--warn) 30%, transparent);
    border-radius: 10px;
    padding: 0.4rem 0.55rem;
  }
  .unk code {
    font-family: var(--mono);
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
