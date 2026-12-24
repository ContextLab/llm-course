<script lang="ts">
  /**
   * US-2 (train from scratch, live), US-3 (compare budgets by retraining at matched |V|)
   * and US-5 (train on your own text).
   *
   * BOTH modes go to `lexEngine/trainWorker.ts` (FR-617), so the loss curve, the samples
   * and the geometry keep animating while the model really learns, and Stop means stop.
   * The worker owns the whole pipeline — resolve the budget, encode the corpus, train —
   * and hands back the weights, the config AND the vocabulary words, so a model can never
   * be paired with a vocabulary it was not trained on (feature 004's issue #6).
   *
   * FINE-TUNING (FR-619) is the same request with two fields added: `initialWeights`, the
   * active model's own weights, and `vocabWords`, its own budget. The explicit word list
   * WINS over the budget controls, which is precisely issue #6's fix — continuing training
   * on new text must not silently rebuild the vocabulary underneath the weights, because
   * every embedding row would then mean a different word.
   *
   * The recipe is `specs/006-lexicon-lab-tiny/architecture.md`, shared with the PyTorch
   * backend: AdamW with weight decay on 2-D weight matrices only, a one-cycle schedule
   * with `lr` as the PEAK, gradient clipping at global norm 1.0.
   */
  import { onDestroy } from "svelte";

  import {
    DEFAULT_BATCH,
    DEFAULT_LR,
    DEFAULT_SAMPLE_EVERY,
    DEFAULT_SEED,
    DEFAULT_STEPS,
    DEFAULT_WEIGHT_DECAY,
    GRAD_CLIP_NORM,
    LexModel,
    LexVocab,
    MAX_STEPS,
    ONECYCLE_DIV_FACTOR,
    ONECYCLE_FINAL_DIV_FACTOR,
    ONECYCLE_PCT_START,
    VAL_FRACTION,
    type BudgetSource,
    type LexConfig,
    type LexTrainRequest,
    type LexTrainResponse,
    type TrainPoint,
  } from "../../lib/lexEngine";
  import { fetchDatasetText } from "../../lib/staticClient/hfDatasets";
  import { errorText } from "../../lib/errorText";
  import Explain from "../../lib/Explain.svelte";
  import SegmentedControl from "../../lib/SegmentedControl.svelte";
  import Progress from "../../lib/Progress.svelte";
  import { registerWork, releaseWork } from "../../lib/stores";

  interface Props {
    cfg: LexConfig;
    budgetSource: BudgetSource;
    budgetName: string;
    corpusText: string;
    corpusLabel: string;
    /**
     * An EXPLICIT word list for a from-scratch run, or null to let the worker resolve the
     * budget from `corpusText` as it always has.
     *
     * Feature 007 needs this: under the vacancy transform's mapped condition the budget is
     * not a function of the text at all — it is the ORIGINAL budget pushed through the same
     * transform, in the same order, so every word keeps the embedding row its pre-image had.
     * Letting the worker rebuild a Dolch list from a vacated corpus would hand the model a
     * vocabulary of English words the text no longer contains, and the invariance theorem
     * this tab demonstrates would be false for a reason nothing on screen explained.
     */
    vocabWords: readonly string[] | null;
    /**
     * The active BASE model a fine-tune departs from, and the vocabulary its ids mean
     * something in — or null while the page is on its random initialization.
     *
     * Named `base`, not `trained`: it may also be a model read back from a `.llmlex.json`
     * file, whose own `metrics` block may say it was never trained at all. Fine-tuning it
     * is legitimate either way; calling it "the trained model" in the code that reads it
     * would be the same misnaming this tab's `provenance` state exists to prevent.
     */
    baseModel: LexModel | null;
    baseVocab: LexVocab | null;
    baseNote: string;
    onTrained: (model: LexModel, vocab: LexVocab, note: string) => void;
    onAdoptCorpus: (text: string, label: string) => void;
  }
  let {
    cfg,
    budgetSource,
    budgetName,
    corpusText,
    corpusLabel,
    vocabWords,
    baseModel,
    baseVocab,
    baseNote,
    onTrained,
    onAdoptCorpus,
  }: Props = $props();

  type Mode = "scratch" | "finetune";
  type Source = "shipped" | "paste" | "file" | "hf";

  let mode = $state<Mode>("scratch");
  let source = $state<Source>("shipped");
  let pasted = $state("");
  let file = $state<File | null>(null);
  let hfDataset = $state("");

  let steps = $state<number>(DEFAULT_STEPS);
  let lr = $state<number>(DEFAULT_LR);
  let batchSize = $state<number>(DEFAULT_BATCH);
  let sampleEvery = $state<number>(DEFAULT_SAMPLE_EVERY);
  let seed = $state<number>(DEFAULT_SEED);

  let busy = $state(false);
  let error = $state("");
  let loading = $state("");
  let fraction = $state(0);
  let point = $state<TrainPoint | null>(null);
  /** The engine's step count, which it validates and truncates — not the slider's. */
  let totalSteps = $state(0);
  let elapsedMs = $state(0);
  let history = $state<TrainPoint[]>([]);
  let samples = $state<{ step: number; text: string }[]>([]);
  let done = $state<{
    initialTrainLoss: number;
    finalTrainLoss: number;
    valLoss: number;
    nTokens: number;
    elapsedMs: number;
  } | null>(null);

  let worker: Worker | null = null;
  let startedAt = 0;

  /**
   * A run in flight is work a tab switch would destroy, so the shell is told about it
   * (`lib/stores.ts`). `App.svelte` renders one tab at a time, so leaving this one runs
   * the `onDestroy` below and terminates the worker: a run at step 114 of 400 used to
   * disappear with the button back at idle and nothing said (red-team D, F2). The worker
   * cannot be kept — it holds the model being trained and the tab it reports into is
   * gone — so the honest fix is to ask first, and the shell can only ask if it knows.
   *
   * Registered from an effect on `busy` rather than from `resetRun`/`stop`/the message
   * handler, because `busy` is the single fact all of those already agree on; wiring four
   * call sites is how one of them ends up leaking a registration.
   */
  const WORK_ID = "lex-train";
  $effect(() => {
    if (busy) registerWork(WORK_ID, "a training run on the Lexicon tab");
    else releaseWork(WORK_ID);
  });

  onDestroy(() => {
    worker?.terminate();
    worker = null;
    // The confirmed-navigation path lands here: leave the registry empty, or the next
    // navigation would be held back by work that no longer exists.
    releaseWork(WORK_ID);
  });


  /**
   * A uniform model over the embedding rows scores exactly `ln(rows)` nats. That is the
   * line below which the model has learned something rather than nothing, and it is
   * derived from the vocabulary on screen rather than quoted.
   */
  const uniformLoss = $derived(cfg.vocabRows > 1 ? Math.log(cfg.vocabRows) : null);
  const canFinetune = $derived(baseModel !== null && baseVocab !== null);
  const ready = $derived(cfg.vocabRows > 4 && corpusText.length > 0);


  function onFileChange(e: Event): void {
    const input = e.currentTarget as HTMLInputElement;
    file = input.files?.[0] ?? null;
  }

  /**
   * Resolve whichever source is selected into text and hand it to the tab, so the BUDGET
   * is rebuilt from it (US-5). The coverage counters move before a single step runs —
   * which is the whole point of measuring a budget against the corpus it will be used on.
   */
  async function adoptSelectedCorpus(): Promise<void> {
    error = "";
    loading = "";
    try {
      if (source === "paste") {
        if (!pasted.trim()) throw new Error("Paste some text first.");
        onAdoptCorpus(pasted, "your pasted text");
      } else if (source === "file") {
        if (!file) throw new Error("Choose a .txt or .md file first.");
        if (!/\.(txt|md)$/i.test(file.name)) {
          throw new Error(`Choose a .txt or .md file. ${file.name} is neither.`);
        }
        onAdoptCorpus(await file.text(), file.name);
      } else if (source === "hf") {
        if (!hfDataset.trim()) {
          throw new Error("Enter the name of a dataset, such as roneneldan/TinyStories.");
        }
        loading = `Reading ${hfDataset.trim()} from Hugging Face…`;
        const res = await fetchDatasetText(hfDataset.trim(), {
          onProgress: (_f, m) => (loading = m),
        });
        onAdoptCorpus(res.text, `${res.rows} rows of ${res.dataset}`);
      }
    } catch (e) {
      error = errorText(e);
    } finally {
      loading = "";
    }
  }

  function resetRun(): void {
    error = "";
    done = null;
    history = [];
    samples = [];
    point = null;
    fraction = 0;
    totalSteps = steps;
    elapsedMs = 0;
    startedAt = Date.now();
    busy = true;
  }

  // ---- the worker, for both modes -----------------------------------------------------

  /**
   * Drive one training run in a worker. `noteFor` turns the finished payload into the
   * provenance line the tab displays — the only thing the two modes disagree about.
   */
  function runInWorker(req: LexTrainRequest, noteFor: (msg: { budgetSource: string; budgetName: string; vocabWords: string[] }) => string): void {
    resetRun();
    worker?.terminate();
    const w = new Worker(new URL("../../lib/lexEngine/trainWorker.ts", import.meta.url), {
      type: "module",
    });
    worker = w;
    w.onmessage = (event: MessageEvent<LexTrainResponse>) => {
      const msg = event.data;
      elapsedMs = Date.now() - startedAt;
      if (msg.type === "progress") {
        fraction = msg.fraction;
        point = msg.point;
        totalSteps = msg.totalSteps;
        history = [...history, msg.point];
      } else if (msg.type === "sample") {
        samples = [{ step: msg.step, text: msg.text }, ...samples].slice(0, 6);
      } else if (msg.type === "error") {
        busy = false;
        error = errorText(new Error(msg.message));
        w.terminate();
        if (worker === w) worker = null;
      } else {
        busy = false;
        fraction = 1;
        history = msg.history;
        done = {
          initialTrainLoss: msg.initialTrainLoss,
          finalTrainLoss: msg.finalTrainLoss,
          valLoss: msg.valLoss,
          nTokens: msg.nTokens,
          elapsedMs,
        };
        // The final sample lands on the last step, which the periodic sampler has ALREADY
        // emitted whenever `steps % sampleEvery === 0` — true of the defaults (400 / 50).
        // Keying the list by step then produced two entries with the same key and Svelte
        // threw `each_key_duplicate` on the live site. The final sample supersedes the
        // periodic one for that step rather than joining it.
        samples = [
          { step: steps, text: msg.sample.text },
          ...samples.filter((s) => s.step !== steps),
        ].slice(0, 6);
        // The vocabulary comes back FROM the worker — the one it actually encoded and
        // trained against — so the model and its word list are written together.
        onTrained(
          new LexModel(msg.config, msg.weights),
          new LexVocab(msg.vocabWords, msg.budgetSource as BudgetSource, msg.budgetName),
          noteFor(msg),
        );
        w.terminate();
        if (worker === w) worker = null;
      }
    };
    w.onerror = (e) => {
      busy = false;
      error = "Training could not start. Reload the page and try again.";
      w.terminate();
      if (worker === w) worker = null;
    };
    w.postMessage(req);
  }

  const modelDims = $derived({
    dModel: cfg.dModel,
    nLayers: cfg.nLayers,
    nHeads: cfg.nHeads,
    ctx: cfg.ctx,
    tied: cfg.tied,
    dropout: cfg.dropout,
  });

  function runScratch(): void {
    runInWorker(
      {
        text: corpusText,
        budgetSource,
        budget: budgetName,
        // Only when the tab hands one down: otherwise the worker resolves the budget from
        // the text, which is what every pre-007 run did and must keep doing.
        vocabWords: vocabWords ? [...vocabWords] : undefined,
        model: modelDims,
        steps,
        lr,
        batchSize,
        seed,
        sampleEvery,
      },
      (msg) => `trained for ${steps} steps on ${corpusLabel}, with ${msg.vocabWords.length} words`,
    );
  }

  /**
   * FR-619. The request carries the ACTIVE model's weights and the ACTIVE model's word
   * list; `trainWorker` prefers an explicit `vocabWords` over the budget controls, so a
   * fine-tune keeps its own vocabulary even when the new text would have produced a
   * different one. That is feature 004's issue #6, and it is fixed here by construction
   * rather than by remembering to pass the right thing: the model's dimensions come off
   * `model.cfg`, not off the sliders.
   */
  function runFinetune(): void {
    const model = baseModel;
    const vocab = baseVocab;
    if (!model || !vocab) return;
    const { vocabRows: _rows, ...dims } = model.cfg;
    runInWorker(
      {
        text: corpusText,
        budgetSource: vocab.source,
        budget: vocab.budgetName,
        vocabWords: [...vocab.words],
        initialWeights: model.weights,
        model: dims,
        steps,
        lr,
        batchSize,
        seed,
        sampleEvery,
      },
      (msg) =>
        `trained for ${steps} more steps on ${corpusLabel}, with the same ${msg.vocabWords.length} words`,
    );
  }

  function run(): void {
    if (mode === "finetune") runFinetune();
    else runScratch();
  }

  function stop(): void {
    worker?.terminate();
    worker = null;
    busy = false;
  }

  // ---- the loss curve ----------------------------------------------------------------
  // A plain SVG polyline: the y-axis is nats, the dashed rule is ln(rows), and the curve
  // is the actual per-step training loss, not a smoothing of it.
  const W = 320;
  const H = 96;
  const curve = $derived.by(() => {
    if (history.length < 2) return null;
    const losses = history.map((h) => h.loss);
    const hi = Math.max(...losses, uniformLoss ?? 0);
    const lo = Math.min(...losses, 0);
    const span = hi - lo || 1;
    const maxStep = Math.max(totalSteps, history[history.length - 1].step, 1);
    const pts = history
      .map(
        (h) =>
          `${((h.step / maxStep) * W).toFixed(1)},${(H - ((h.loss - lo) / span) * H).toFixed(1)}`,
      )
      .join(" ");
    const uniformY =
      uniformLoss != null && uniformLoss <= hi ? H - ((uniformLoss - lo) / span) * H : null;
    return { pts, uniformY };
  });

  const fmtSecs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
</script>

<div class="panel-body" data-testid="lex-train">
  <h3>3. Train it</h3>
  <p class="panel-note">
    Training shows the model short stretches of the text and adjusts every weight a little so that
    the next token becomes more probable. It runs in your browser, on your computer.
  </p>
  <div class="ctl">
    <span class="ctl-label">Start from</span>
    <SegmentedControl
      testid="lex-train-mode"
      label="Start from"
      value={mode}
      onSelect={(v) => (mode = v as Mode)}
      options={[
        { value: "scratch", label: "Random weights" },
        { value: "finetune", label: "The model I trained", disabled: !canFinetune, title: canFinetune ? undefined : "Train or load a model first" },
      ]}
    />
    {#if mode === "finetune" && canFinetune && baseVocab}
      <p class="hint" data-testid="lex-finetune-vocab">
        This continues training the model you have. It keeps its {baseVocab.budgetSize} words, and
        reads any other word in the text as <code>&lt;unk&gt;</code>.
      </p>
    {/if}
  </div>
  <div class="ctl">
    <span class="ctl-label">Training text</span>
    <SegmentedControl
      testid="lex-train-source"
      label="Training text"
      value={source}
      onSelect={(v) => (source = v as Source)}
      options={[
        { value: "shipped", label: "Current text" },
        { value: "paste", label: "Paste text" },
        { value: "file", label: "Upload a file" },
        { value: "hf", label: "Hugging Face" },
      ]}
    />
    <p class="hint" data-testid="lex-train-active-corpus">Training on: <b>{corpusLabel || "nothing yet"}</b></p>
  </div>
  {#if source === "paste"}
    <textarea data-testid="lex-train-text" aria-label="Text to train on" bind:value={pasted}
      placeholder="Paste a poem, a chapter or anything else"></textarea>
  {:else if source === "file"}
    <input type="file" aria-label="Text file to train on" accept=".txt,.md,text/plain,text/markdown" data-testid="lex-train-file" onchange={onFileChange} />
    <p class="hint">Plain text (.txt or .md). The file stays on your computer.</p>
  {:else if source === "hf"}
    <input type="text" aria-label="Hugging Face dataset name" bind:value={hfDataset} placeholder="roneneldan/TinyStories" data-testid="lex-train-hf" />
    <p class="hint">The name of a public text dataset. The page reads up to 2,000 of its rows.</p>
  {/if}
  {#if source !== "shipped"}
    <button class="secondary" data-testid="lex-train-adopt" disabled={busy} onclick={() => void adoptSelectedCorpus()}>Use this text</button>
    {#if loading}<p class="loading" role="status">{loading}</p>{/if}
  {/if}
  <div class="hypers">
    <label class="slider">
      <span class="ctl-label">Training steps: <b>{steps}</b></span>
      <input type="range" min="20" max={MAX_STEPS} step="20" data-testid="lex-steps" bind:value={steps} />
    </label>
    <label class="slider">
      <span class="ctl-label">Learning rate: <b>{lr}</b></span>
      <input type="range" min="-4" max="-2" step="0.1" data-testid="lex-lr" value={Math.log10(lr)}
        oninput={(e) => (lr = Number((10 ** Number(e.currentTarget.value)).toPrecision(2)))} />
    </label>
    <label class="slider">
      <span class="ctl-label">Stretches of text per step: <b>{batchSize}</b></span>
      <input type="range" min="4" max="64" step="4" data-testid="lex-batch" bind:value={batchSize} />
    </label>
    <label class="slider">
      <span class="ctl-label">Write a sample every <b>{sampleEvery}</b> steps</span>
      <input type="range" min="10" max="200" step="10" data-testid="lex-sample-every" bind:value={sampleEvery} />
    </label>
    <label class="slider">
      <span class="ctl-label">Random seed: <b>{seed}</b></span>
      <input type="range" min="0" max="99" step="1" data-testid="lex-seed" bind:value={seed} />
    </label>
  </div>
  <div class="actions">
    <button class="go" data-testid="lex-train-run" disabled={busy || !ready} onclick={run}>
      {busy ? "Training…" : mode === "finetune" ? "Train it further" : "Train"}
    </button>
    {#if busy}
      <button class="secondary" data-testid="lex-train-stop" onclick={stop}>Stop</button>
      <span class="hint">Stopping discards this run.</span>
    {/if}
  </div>
  {#if busy || history.length > 0}
    <div class="live" data-testid="lex-train-live">
      <Progress
        progress={fraction}
        message={point ? `Step ${point.step} of ${totalSteps}, loss ${point.loss.toFixed(2)}, ${fmtSecs(elapsedMs)}` : "Starting…"}
      />
      <div class="chart-wrap">
        <svg
          class="chart"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={point ? `Training loss: ${point.loss.toFixed(2)} at step ${point.step} of ${totalSteps}` : "Training loss: not started"}
          data-testid="lex-loss-chart"
        >
          {#if curve}
            {#if curve.uniformY != null}
              <line x1="0" x2={W} y1={curve.uniformY} y2={curve.uniformY} class="uniform" stroke-dasharray="4 4" />
            {/if}
            <polyline points={curve.pts} class="loss-line" />
          {/if}
        </svg>
      </div>
      <p class="chart-key">
        The loss during training, from left to right. The loss says how surprised the model is by the
        next token, so lower is better.
        {#if uniformLoss != null}
          The dashed line, {uniformLoss.toFixed(2)}, is what guessing at random scores.
        {/if}
      </p>
    </div>
  {/if}
  {#if samples.length > 0}
    <div class="samples" data-testid="lex-train-samples">
      <span class="ctl-label">What it writes as it learns</span>
      {#each samples as s (s.step)}
        <p class="sample"><span class="at">Step {s.step}</span>{s.text}</p>
      {/each}
    </div>
  {/if}
  {#if error}
    <div class="err" data-testid="lex-train-error" role="alert">{error}</div>
  {/if}
  {#if done}
    <div class="ok" data-testid="lex-train-done" role="status">
      Done in {fmtSecs(done.elapsedMs)}. The loss went from {done.initialTrainLoss.toFixed(2)} to
      {done.finalTrainLoss.toFixed(2)}. On the {(VAL_FRACTION * 100).toFixed(0)}% of the text that was
      kept out of training, it is {done.valLoss.toFixed(2)}. Everything below now uses this model.
    </div>
  {/if}
  {#if baseNote}
    <p class="hint" data-testid="lex-active-model"><b>Model in use:</b> {baseNote}</p>
  {/if}
  <Explain title="How the training works" hint="loss, optimizer, learning rate" testid="lex-explain-training">
    <p>
      The text becomes one long list of tokens, with <code>&lt;eos&gt;</code> after every line, so
      the model can learn where lines end. The last {(VAL_FRACTION * 100).toFixed(0)}% is kept out of
      training to test the model on text it has not seen. If the loss is much higher there, the model
      has memorized the training text instead of learning what it has in common with the rest. This is
      called overfitting.
    </p>
    <p>
      Each step takes a few random stretches of the text, computes the loss (the mean cross-entropy
      of the next token), and lets an optimizer called AdamW change the weights. AdamW also pulls the
      weights in the matrices slightly toward 0 (weight decay, {DEFAULT_WEIGHT_DECAY}). A step
      that would be too large is shortened (gradient clipping at {GRAD_CLIP_NORM}).
    </p>
    <p>
      The learning rate you pick is the highest one used. Training starts at 1/{ONECYCLE_DIV_FACTOR}
      of it, reaches it after {(ONECYCLE_PCT_START * 100).toFixed(0)}% of the steps, and then falls
      almost to 0.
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
  .hint {
    font-size: 0.88rem;
    color: var(--text-dim);
    line-height: 1.4;
  }
  .ctl {
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
  }
  .ctl-label {
    font-size: 0.88rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-dim);
    font-weight: 600;
  }
  .ctl-label b {
    color: var(--text);
    font-variant-numeric: tabular-nums;
    text-transform: none;
  }
  textarea {
    min-height: 84px;
    resize: vertical;
    font-size: 0.92rem;
  }
  .loading {
    margin: 0;
    font-family: var(--mono);
    font-size: 0.88rem;
    color: var(--accent);
  }
  .hypers {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
    gap: 0.4rem 0.8rem;
  }
  .slider {
    display: flex;
    flex-direction: column;
    gap: 0.22rem;
    min-width: 0;
  }
  .actions {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .go:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .secondary {
    align-self: flex-start;
    background: var(--bg-elev);
    color: var(--text-dim);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.3rem 0.75rem;
    font-size: 0.88rem;
    font-family: var(--mono);
    font-weight: 500;
  }
  .secondary:hover {
    color: var(--text);
    border-color: var(--accent);
  }
  .live {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .chart-wrap {
    min-width: 0;
  }
  .chart {
    width: 100%;
    height: 96px;
    display: block;
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 10px;
  }
  .loss-line {
    fill: none;
    stroke: var(--accent);
    stroke-width: 1.6;
    vector-effect: non-scaling-stroke;
  }
  .uniform {
    stroke: var(--text-dim);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
    opacity: 0.7;
  }
  .chart-key {
    margin: 0;
    font-size: 0.82rem;
    color: var(--text-dim);
    line-height: 1.5;
  }
  .samples {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .sample {
    margin: 0;
    font-family: var(--mono);
    font-size: 0.88rem;
    line-height: 1.5;
    color: var(--text);
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 0.4rem 0.55rem;
    overflow-wrap: anywhere;
  }
  .sample .at {
    color: var(--accent);
    margin-right: 0.5rem;
    font-size: 0.9em;
  }
  .err {
    background: color-mix(in srgb, var(--bad) 10%, transparent);
    color: var(--bad);
    border: 1px solid color-mix(in srgb, var(--bad) 30%, transparent);
    border-radius: 9px;
    padding: 0.45rem 0.6rem;
    font-size: 0.92rem;
    line-height: 1.45;
  }
  .ok {
    background: color-mix(in srgb, var(--good) 8%, transparent);
    color: var(--good);
    border: 1px solid color-mix(in srgb, var(--good) 28%, transparent);
    border-radius: 9px;
    padding: 0.45rem 0.6rem;
    font-size: 0.92rem;
    line-height: 1.45;
  }
</style>
