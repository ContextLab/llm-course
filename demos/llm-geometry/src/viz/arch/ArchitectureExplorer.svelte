<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { get } from "svelte/store";
  import PipelineDiagram from "../../lib/PipelineDiagram.svelte";
  import {
    archModelId,
    archPrompt,
    archSystemPrompt,
    archSelectedNode,
  } from "../../lib/explorerStores";
  import {
    ApiError,
    client,
    debounced,
    type ArchGraph,
    type ArchTrace,
  } from "../../lib/dataClient";
  import ArchModelPicker from "./ArchModelPicker.svelte";
  import ArchChat from "./ArchChat.svelte";
  import Explain from "../../lib/Explain.svelte";
  import { view } from "../../lib/stores";
  import ArchInspector from "./ArchInspector.svelte";
  import ArchTracePanel from "./ArchTracePanel.svelte";
  import VacancyScorePanel from "./VacancyScorePanel.svelte";
  import { MODEL_FACTS, evictArchGraph, fetchArchGraph, formatCount, inputsOf, plainError } from "./archShared";
  import { isStaticMiss, staticExtras } from "../../lib/staticUx";
  import type { TraceIndexEntry } from "../../lib/staticClient/arch";

  // The Architecture tab: a real language model as a diagram of its steps (the step
  // inspector opens over its right edge), the recorded forward pass of an example prompt
  // below it, then a chat with the model and the word-replacement experiment.

  // --- architecture graph (cached per model id in archShared) ---------------------
  let graph = $state<ArchGraph | null>(null);
  let graphForModel = $state("");
  let graphLoading = $state(false);
  let graphError = $state("");
  let pickerError = $state("");
  let lastGood = ""; // revert target when a picked model is rejected server-side
  // Id currently being restored after a server-side rejection. The revert re-runs
  // loadGraph for the previous model; that load's success must NOT clear pickerError
  // (it would wipe the rejection one tick after it was shown — F1). Only a load of
  // the id the user most recently picked clears the error.
  let revertingTo: string | null = null;
  let graphSeq = 0;

  function loadGraph(id: string, force = false): void {
    const my = ++graphSeq;
    graphLoading = true;
    graphError = "";
    if (force) evictArchGraph(id);
    fetchArchGraph(id)
      .then((g) => {
        if (my !== graphSeq) return;
        if (graphForModel !== id) {
          archSelectedNode.set(null); // stale node ids
          traceCtl?.abort(); // the old model's tensors are meaningless now
          trace = null;
        }
        graph = g;
        graphForModel = id;
        lastGood = id;
        graphLoading = false;
        if (id === revertingTo) {
          revertingTo = null; // revert finished — keep the rejection visible
        } else {
          revertingTo = null;
          pickerError = ""; // a user-picked model really loaded — clear the rejection
        }
      })
      .catch((e) => {
        if (my !== graphSeq) return;
        graphLoading = false;
        const msg = plainError(e);
        const gated =
          e instanceof ApiError &&
          (e.type === "ModelTooLargeError" || e.type === "UnsupportedModelError");
        if (gated && lastGood && lastGood !== id) {
          // Rejected at graph time (e.g. over the parameter ceiling): surface the
          // plain-language error at the picker and keep the previous model (FR-107).
          pickerError = msg;
          revertingTo = lastGood;
          archModelId.set(lastGood);
        } else {
          graphError = msg;
        }
      });
  }

  // Gate only on the (non-reactive) last-requested id: reading graphLoading/
  // graphError here made the effect re-run when loadGraph wrote them (double-fetch
  // on mount, saved only by the module-level graph cache).
  let requestedFor = "";
  $effect(() => {
    const id = $archModelId;
    if (id !== requestedFor) {
      requestedFor = id;
      loadGraph(id);
    }
  });

  // --- example prompts with a recorded trace --------------------------------------
  // The steps of a forward pass were recorded for a few example prompts, because the
  // models that run in the browser do not give access to their inner layers. The menu
  // applies one. The chat works with any prompt.
  let tracePresets = $state<TraceIndexEntry[]>([]);
  let traceStaticNote = $state("");

  function applyTraceExample(n: number): void {
    const t = tracePresets.find((x) => x.n === n);
    if (!t) return;
    archPrompt.set(t.prompt);
    archSystemPrompt.set(t.system_prompt ?? "");
  }

  onMount(() => {
    const sc = staticExtras();
    if (!sc) return;
    const initialPrompt = get(archPrompt);
    const initialModel = get(archModelId);
    void (async () => {
      // If the published files lack the default model, start on one that exists.
      try {
        const { models } = await sc.listModels();
        if (
          models.length > 0 &&
          !models.some((m) => m.model_id === get(archModelId)) &&
          get(archModelId) === initialModel
        ) {
          archModelId.set(models[0].model_id);
        }
      } catch {
        // catalog unreachable — the graph loader will surface the real error
      }
    })();
  });

  // Keep the example list in sync with the active model; on first load, land an
  // untouched default prompt on example 1 so the tab opens with a trace.
  const DEFAULT_ARCH_PROMPT = "What is the capital of France?"; // explorerStores initial value
  let presetsFor = "";
  $effect(() => {
    const sc = staticExtras();
    const m = $archModelId;
    if (!sc || m === presetsFor) return;
    presetsFor = m;
    sc.staticArchTracePresets(m)
      .then((list) => {
        if (presetsFor !== m) return;
        tracePresets = list;
        const p = get(archPrompt);
        const covered = list.some(
          (t) => t.prompt === p && (t.system_prompt ?? "") === get(archSystemPrompt),
        );
        if (!covered && p === DEFAULT_ARCH_PROMPT && list.length > 0) {
          applyTraceExample(list[0].n);
        }
      })
      .catch(() => {
        if (presetsFor === m) tracePresets = [];
      });
  });

  // --- forward-pass trace (debounce 400 ms + abort stale requests) --------
  let trace = $state<ArchTrace | null>(null);
  let traceLoading = $state(false);
  let traceError = $state("");
  let traceCtl: AbortController | null = null;
  let traceArgs: { m: string; p: string; sp: string } | null = null;

  function runTrace(m: string, p: string, sp: string): void {
    traceCtl?.abort();
    const c = new AbortController();
    traceCtl = c;
    traceArgs = { m, p, sp };
    traceLoading = true;
    traceError = "";
    client
      .getArchTrace({ model_id: m, prompt: p, system_prompt: sp.trim() ? sp : undefined }, c.signal)
      .then((t) => {
        if (traceCtl !== c) return;
        trace = t;
        traceLoading = false;
        traceStaticNote = "";
      })
      .catch((e) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        if (traceCtl !== c) return;
        traceLoading = false;
        if (isStaticMiss(e)) {
          // Not one of the examples. That is not an error: say so, and keep the previous
          // trace on screen. The tokens of that trace name the prompt it belongs to.
          traceStaticNote =
            "These steps were recorded for the example prompts only, so your own prompt has none. " +
            (trace ? "Below are the steps of the last example you picked. " : "") +
            "Pick an example above to see its steps, or use your own prompt in the chat below.";
          traceError = "";
        } else {
          traceError = plainError(e);
        }
      });
  }

  const fireTrace = debounced((m: string, p: string, sp: string) => runTrace(m, p, sp), 400);

  // Fire on (model, prompt, system prompt) changes only — keyed so a landing trace
  // (also reactive state) can never re-trigger its own request.
  let lastFireKey = "";
  $effect(() => {
    const m = $archModelId;
    const p = $archPrompt;
    const sp = $archSystemPrompt;
    const ready = graph !== null && graphForModel === m; // graph first: gates size + reuses the download
    if (!ready) {
      fireTrace.cancel();
      return;
    }
    if (!p.trim()) {
      fireTrace.cancel();
      traceCtl?.abort();
      trace = null;
      traceLoading = false;
      traceError = "";
      traceStaticNote = "";
      lastFireKey = "";
      return;
    }
    const key = JSON.stringify([m, p, sp]);
    if (key === lastFireKey) return;
    lastFireKey = key;
    traceLoading = true; // instant feedback while the debounce window runs
    fireTrace(m, p, sp);
  });

  onDestroy(() => {
    fireTrace.cancel();
    traceCtl?.abort();
  });

  /**
   * True while a different model is loading and the old one is still on screen, so that
   * the old numbers are never read as the new model's.
   */
  const staleModel = $derived(
    graphLoading && graphForModel !== "" && graphForModel !== $archModelId,
  );

  // --- diagram highlight (playback) + node inspector ------------------------------
  let highlightId = $state<string | null>(null);
  const diagramSelected = $derived(highlightId ?? $archSelectedNode);
  const selectedNode = $derived(
    graph?.nodes.find((n) => n.id === $archSelectedNode) ?? null,
  );

  function onKeydown(e: KeyboardEvent): void {
    if (e.key === "Escape" && $archSelectedNode !== null) archSelectedNode.set(null);
  }

</script>

<svelte:window onkeydown={onKeydown} />

<div class="arch" data-testid="arch-view">
  <section class="panel box" aria-labelledby="arch-h">
    <h2 id="arch-h">The steps of a real language model</h2>
    <p>
      The diagram shows every step that turns a text into a guess of its next token, from top to
      bottom. A <b>token</b> is a word or a piece of a word, and each token travels through the
      model as a vector (a list of numbers). Boxes have learned weights. Rounded boxes have none:
      they only combine or reshape the numbers. <b>Click a step</b> to see what it does and the
      weights it uses.
    </p>

    <div class="setup">
      <ArchModelPicker externalError={pickerError} />
      <div class="control">
        <label for="arch-example"><b>Example prompt</b></label>
        <select
          id="arch-example"
          data-testid="arch-trace-presets"
          disabled={tracePresets.length === 0}
          value={String(tracePresets.find((t) => t.prompt === $archPrompt && (t.system_prompt ?? "") === $archSystemPrompt)?.n ?? 0)}
          onchange={(e) => applyTraceExample(Number(e.currentTarget.value))}
        >
          <option value="0" disabled>Pick an example</option>
          {#each tracePresets as t (t.n)}
            <option value={String(t.n)}>{t.prompt}{t.system_prompt ? " (with a system prompt)" : ""}</option>
          {/each}
        </select>
        <p class="small">
          The numbers on this tab were recorded while the model ran on these prompts. Each
          recording is a download of up to 5 MB. Your own prompts work in the chat below.
        </p>
      </div>
    </div>

    {#if graph}
      <dl class="meta" class:stale={staleModel} data-testid="arch-meta">
        <div><dt>Layers</dt><dd>{graph.meta.n_layers}</dd></div>
        <div><dt>Numbers per token vector</dt><dd>{graph.meta.hidden}</dd></div>
        <div>
          <dt>Attention heads per layer</dt>
          <dd>{graph.meta.heads}</dd>
        </div>
        <div><dt>Tokens in the vocabulary</dt><dd>{graph.meta.vocab.toLocaleString("en-US")}</dd></div>
        <div><dt>Weights in total</dt><dd>{formatCount(graph.meta.total_params)}</dd></div>
        {#if staleModel}
          <div class="stale-note" role="status" data-testid="arch-stale-note">
            Still {MODEL_FACTS[graphForModel]?.name ?? graphForModel}. Loading {MODEL_FACTS[$archModelId]?.name ?? $archModelId}.
          </div>
        {/if}
      </dl>
    {/if}

    <div class="stage">
      {#if graphError}
        <div class="gerr" role="alert" data-testid="arch-error">
          <b>The diagram could not be loaded.</b>
          <span>{graphError}</span>
          <button onclick={() => loadGraph($archModelId, true)}>Try again</button>
        </div>
      {:else if graph}
        <div class="diag" class:dim={graphLoading} data-testid="arch-diagram">
          <PipelineDiagram
            nodes={graph.nodes}
            edges={graph.edges}
            selected={diagramSelected}
            focus={highlightId}
            onSelect={(id) => archSelectedNode.set(id)}
          />
        </div>
      {/if}
      {#if graphLoading}
        <div class="gload" class:overlay={graph !== null} role="status">
          Loading {MODEL_FACTS[$archModelId]?.name ?? $archModelId}
        </div>
      {/if}
      {#if selectedNode && graph && graphForModel}
        <ArchInspector
          node={selectedNode}
          modelId={graphForModel}
          inputs={inputsOf(graph, selectedNode)}
          onClose={() => archSelectedNode.set(null)}
        />
      {/if}
    </div>
    <p class="small">
      Drag or scroll to move. Click a layer's name to open or close it. All the layers of a model
      have the same steps, with different weights. Press Escape to close the panel of a step.
    </p>
    <ul class="legend" aria-label="Colors in the diagram">
      <li><i class="sw embed"></i>Between tokens and vectors</li>
      <li><i class="sw linear"></i>Learned matrix</li>
      <li><i class="sw norm"></i>Normalization</li>
      <li><i class="sw fn"></i>No learned weights</li>
    </ul>

    <Explain title="How to read the diagram" testid="arch-explain-diagram">
      <p>
        <b>Lines</b> show where the result of a step goes. A line that runs down the side skips
        some steps. The longest one in each half of a layer is the original vector on its way to a
        <b>residual add</b>, which adds the output of the block to it. Click a step to highlight
        the lines that lead into it.
      </p>
      <p>
        <b>Where it comes from.</b> The steps and lines were recorded while the model ran on a
        short sentence. The recording lost a few lines where a step takes several inputs (from the
        query, key, value and activation steps) and drew two in the wrong place (at the position
        steps). They were corrected from the published code of the models.
      </p>
      <p>
        <b>What is not drawn.</b> The softmax box stands for four things: comparing each query with
        each key, dividing by the square root of the vector length, hiding the later tokens, and
        the softmax. The model also multiplies the attention weights with the values before the
        output projection. In the MLP (the feed-forward network) of the newer models, the gate and
        the up projection are multiplied before the down projection. GPT-2 adds the position
        embedding to the token embedding before the first dropout.
      </p>
      <p>
        <b>The last step has no weights of its own.</b> All four models use the token embedding
        again to score the next token, so its weights are counted once.
      </p>
    </Explain>
  </section>

  <ArchTracePanel
    {trace}
    {graph}
    loading={traceLoading}
    error={traceError}
    staticNote={traceStaticNote}
    hasPresets={tracePresets.length > 0}
    onHighlight={(id) => (highlightId = id)}
    onRetry={() => traceArgs && runTrace(traceArgs.m, traceArgs.p, traceArgs.sp)}
  />

  <ArchChat />

  <VacancyScorePanel />

  <p class="small">
    The <button class="linklike" onclick={() => view.set("info")}>Info tab</button> has the equations
    and says what was computed in advance.
  </p>
</div>

<style>
  .arch { display: flex; flex-direction: column; gap: var(--spacing-lg); }
  .box { padding: var(--spacing-lg); display: flex; flex-direction: column; gap: var(--spacing-md); }
  h2 { font-size: 1.5rem; }
  p { margin: 0; max-width: 800px; }
  b { color: var(--text); }
  .small { font-size: 0.9rem; }
  .setup { display: grid; grid-template-columns: 1fr 1fr; gap: var(--spacing-lg); }
  .meta { display: flex; flex-wrap: wrap; gap: 0.5rem 1.8rem; }
  .meta div { display: flex; flex-direction: column; }
  .meta dt { font-size: 0.875rem; color: var(--text-dim); }
  .meta dd { font-size: 1.2rem; font-weight: 700; color: var(--text); }
  .meta.stale dd { opacity: 0.5; }
  .stale-note { flex-basis: 100%; color: var(--warn-text); }
  .stage { position: relative; min-height: 440px; }
  .diag.dim { opacity: 0.35; pointer-events: none; }
  .gload { display: grid; place-content: center; min-height: 440px; color: var(--text); }
  .gload.overlay { position: absolute; inset: 0; min-height: 0; }
  .gerr {
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 0.6rem; min-height: 440px; padding: 2rem; text-align: center;
    border: 1px solid var(--border); border-radius: var(--radius);
  }
  .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 1.2rem; list-style: none; font-size: 0.9rem; color: var(--text-dim); }
  .legend li { display: flex; align-items: center; gap: 0.45rem; }
  .sw { width: 1.1rem; height: 0.8rem; border-radius: 3px; border: 1.5px solid; }
  .sw.embed { background: color-mix(in srgb, var(--accent-2) 18%, transparent); border-color: var(--accent-2); }
  .sw.linear { background: color-mix(in srgb, var(--accent) 16%, transparent); border-color: var(--accent); }
  .sw.norm { background: color-mix(in srgb, var(--warn) 16%, transparent); border-color: var(--warn); }
  .sw.fn { background: var(--bg-elev-2); border-color: var(--divider-color); border-radius: 999px; }
  @media (max-width: 760px) {
    .setup { grid-template-columns: 1fr; }
    .box { padding: var(--spacing-md); }
  }
</style>
