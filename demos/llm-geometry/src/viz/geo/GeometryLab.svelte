<script lang="ts">
  import { onDestroy, onMount } from "svelte";

  import {
    client,
    debounced,
    ApiError,
    type GeoSpec,
    type GeoToken,
    type GeoTokenizeResult,
    type GeoTrace,
    type GeoVectorFieldData,
    type GeoVectorFieldParams,
  } from "../../lib/dataClient";
  import {
    geoPrompt,
    geoFieldMode,
    geoLayer,
    geoTemperature,
    geoTopM,
    geoAntisymmetrize,
    geoWeightsToken,
    geoModelNote,
    type GeoLayerSelection,
  } from "../../lib/explorerStores";
  import Progress from "../../lib/Progress.svelte";
  import SegmentedControl from "../../lib/SegmentedControl.svelte";
  import ExportBar from "../../controls/ExportBar.svelte";
  import GeoScene from "./GeoScene.svelte";
  import TokenStrip from "./TokenStrip.svelte";
  import WeightLab from "./WeightLab.svelte";
  import FinetunePanel from "./FinetunePanel.svelte";
  import TrainPanel from "./TrainPanel.svelte";
  import AttentionView from "./AttentionView.svelte";
  import { errorText, isAbort } from "../../lib/errorText";
  import Explain from "../../lib/Explain.svelte";
  import { view } from "../../lib/stores";
  import { SPECIALS, tokenText, verifyVocab } from "./vocab";

  // Geometry Lab (issue #1's "deeper" demo; spec User Story 2): a tiny transparent
  // GeoTransformer whose 3-D token embeddings live on a real sphere. First open
  // trains it once (job + epoch-labeled SSE progress); afterwards everything —
  // vector fields, weight edits, fine-tunes, attention — is live and real.
  type Phase = "boot" | "training" | "ready" | "error";

  let scene = $state<GeoScene | undefined>();
  let phase = $state<Phase>("boot");
  let bootError = $state("");
  let progress = $state(0);
  let progressMsg = $state("");
  let spec = $state<GeoSpec | null>(null);

  let field = $state<GeoVectorFieldData | null>(null);
  // Starts true: between "ready" and the first field landing the sphere would
  // otherwise sit unlabeled-empty for a beat (red-team static finding #4).
  let fieldLoading = $state(true);
  let fieldError = $state("");
  let trace = $state<GeoTrace | null>(null);
  let traceError = $state("");
  let tokenized = $state<GeoTokenizeResult | null>(null);

  let unsubTrain: (() => void) | null = null;
  let fieldCtl: AbortController | null = null;
  let traceCtl: AbortController | null = null;

  // ---- token labels: bundled deterministic vocab, verified live; plus everything the
  // API has told us (tokenize/trace) as an always-correct fallback.
  let vocabVerified = $state(false);
  /**
   * The ACTIVE model's own word list, when it has one (a scratch-trained or imported
   * model). Without it every hover label fell back to "token #N" while the header
   * still promised "hover a dot for its word" — and the words were right there in the
   * model bundle the whole time.
   */
  let modelWords = $state<string[] | null>(null);
  const learnedLabels = new Map<number, string>();
  function noteTokens(tokens: GeoToken[]) {
    for (const t of tokens) if (!t.unk) learnedLabels.set(t.id, t.text);
  }
  function label(id: number): string {
    if (id >= 0 && id < 3) return SPECIALS[id];
    if (modelWords) return modelWords[id - 3] ?? `token #${id}`;
    if (vocabVerified) return tokenText(id);
    return learnedLabels.get(id) ?? `token #${id}`;
  }

  onMount(() => {
    void boot();
  });
  onDestroy(() => {
    unsubTrain?.();
    fieldDeb.cancel();
    traceDeb.cancel();
    tokDeb.cancel();
    fieldCtl?.abort();
    traceCtl?.abort();
  });

  // ---- first-load gate: spec -> (train | attach) -> ready --------------------------

  async function boot() {
    phase = "boot";
    bootError = "";
    progress = 0;
    progressMsg = "loading the model…";
    try {
      const s = await client.getGeoSpec();
      spec = s;
      const cp = s.checkpoint;
      if (cp.status === "ready") {
        readyUp();
      } else if (cp.status === "training" && cp.job_id) {
        attach(cp.job_id); // someone else already kicked training off — ride along
      } else {
        const t = await client.geoTrain(); // idempotent, single-flight
        if (t.ready) readyUp();
        else if (t.job_id) attach(t.job_id);
        else throw new ApiError("ComputeError", "training was accepted but no job id came back");
      }
    } catch (e) {
      phase = "error";
      bootError = errorText(e);
    }
  }

  function attach(jobId: string) {
    phase = "training";
    progressMsg = "training the model…";
    unsubTrain?.();
    unsubTrain = client.subscribeProgress(jobId, {
      onProgress: (p, m) => {
        progress = p;
        progressMsg = m; // "epoch 7/30 · loss 4.12"
      },
      onDone: () => {
        void client.getGeoSpec().then((s) => (spec = s)).catch(() => {});
        readyUp();
      },
      onError: (_type, message) => {
        phase = "error";
        bootError = errorText(new Error(message));
      },
    });
  }

  function readyUp() {
    phase = "ready";
    revalidateVocab();
  }

  /**
   * The bundled vocab table is the CANONICAL model's. A model trained from scratch has
   * its own words, so the probe legitimately fails for it and `label()` falls back to
   * the ids the API actually reported — which is correct rather than confidently wrong.
   * Re-run whenever the active model changes.
   */
  function revalidateVocab(): void {
    const token = $geoWeightsToken ?? undefined;
    vocabVerified = false;
    modelWords = null;
    learnedLabels.clear();
    void verifyVocab((text) => client.geoTokenize(text, token)).then((ok) => {
      if (($geoWeightsToken ?? undefined) === token) vocabVerified = ok;
    });
    if (!token) return;
    // The probe above fails for a model with its own vocabulary (correctly — the
    // bundled table is the canonical model's), so fetch the real word list.
    void client
      .geoExportModel(token)
      .then((bundle) => {
        if (($geoWeightsToken ?? undefined) !== token) return;
        const parsed = JSON.parse(bundle.vocab) as { words?: unknown };
        if (Array.isArray(parsed.words)) modelWords = parsed.words as string[];
      })
      .catch(() => {
        // Labels fall back to the ids the API reported — wrong-looking, never wrong.
      });
  }

  // ---- debounced, abortable data fetches (FR-108 cancel-and-restart) ---------------

  const fieldDeb = debounced((params: GeoVectorFieldParams) => {
    fieldCtl?.abort();
    const ctl = new AbortController();
    fieldCtl = ctl;
    fieldLoading = true;
    client
      .getGeoVectorField(params, ctl.signal)
      .then((d) => {
        if (ctl !== fieldCtl) return;
        field = d;
        fieldError = "";
        fieldLoading = false;
      })
      .catch((e) => {
        if (ctl !== fieldCtl || isAbort(e)) return;
        if (healEvictedToken(e)) return; // token cleared -> effect refires on learned
        fieldError = errorText(e);
        fieldLoading = false;
      });
  }, 400);

  const traceDeb = debounced((prompt: string, token: string | undefined) => {
    traceCtl?.abort();
    const ctl = new AbortController();
    traceCtl = ctl;
    client
      .getGeoTrace(prompt, token, ctl.signal)
      .then((d) => {
        if (ctl !== traceCtl) return;
        trace = d;
        traceError = "";
        noteTokens(d.tokens);
      })
      .catch((e) => {
        if (ctl !== traceCtl || isAbort(e)) return;
        if (healEvictedToken(e)) return;
        trace = null;
        traceError = errorText(e);
      });
  }, 400);

  const tokDeb = debounced((text: string) => {
    client
      .geoTokenize(text, $geoWeightsToken ?? undefined)
      .then((r) => {
        tokenized = r;
        noteTokens(r.tokens);
      })
      .catch((e) => {
        // The strip is a preview, so a 400 on a half-typed prompt stays quiet — but a
        // token the server does not have is not a preview problem: tokenizing it used to
        // answer 200 with the SHIPPED word list, and now that it refuses, the answer is
        // to drop the dead token and say why, not to leave the last model's chips on
        // screen labelled as this one's.
        healEvictedToken(e);
      });
  }, 400);

  // Effective layer: force mode is per-layer by definition (the contract 400s on
  // "full"), so the UI never sends that combination.
  const effLayer = $derived<GeoLayerSelection>(
    $geoFieldMode === "force" && $geoLayer === "full" ? 0 : $geoLayer,
  );

  $effect(() => {
    if (phase !== "ready") return;
    const params: GeoVectorFieldParams = {
      mode: $geoFieldMode,
      layer: effLayer,
      prompt: $geoPrompt,
      weights_token: $geoWeightsToken ?? undefined,
      temperature: $geoFieldMode === "next_next" ? $geoTemperature : undefined,
      top_m: $geoFieldMode === "next_next" ? $geoTopM : undefined,
      antisymmetrize: $geoFieldMode === "force" ? $geoAntisymmetrize : undefined,
    };
    fieldDeb(params);
  });

  $effect(() => {
    if (phase !== "ready") return;
    // An empty prompt is a guaranteed 400 ("prompt is empty after tokenization"); the
    // UI already hid the message, but the request still went out and logged an error.
    if (!$geoPrompt.trim()) {
      traceDeb.cancel();
      traceCtl?.abort();
      trace = null;
      traceError = "";
      return;
    }
    traceDeb($geoPrompt, $geoWeightsToken ?? undefined);
  });

  let vocabForToken: string | null | undefined;
  $effect(() => {
    if (phase !== "ready") return;
    const token = $geoWeightsToken;
    if (token !== vocabForToken) {
      vocabForToken = token;
      // A model arriving clears the "your model is gone" note — but only a real one:
      // `healEvictedToken` sets the token to null, and that transition is the note's
      // own cause, so clearing on it would erase the message before it was read.
      if (token) lostModelNote = "";
      revalidateVocab();
    }
  });

  $effect(() => {
    if (phase !== "ready") return;
    tokDeb($geoPrompt);
  });

  function setMode(mode: "next_next" | "force") {
    if (mode === "force" && $geoLayer === "full") geoLayer.set(0); // "full" is next_next-only
    geoFieldMode.set(mode);
  }

  const maxResidual = $derived.by(() => {
    const sf = field?.sequence_forces;
    if (!sf || sf.length === 0) return null;
    return Math.max(...sf.map((f) => f.normal_residual));
  });

  // A sessionStorage-restored weights_token can outlive the artifact it names (LRU
  // eviction on the backend, an LRU-dropped or refused payload in the static build).
  // Rather than wedging the view in a retry loop against a dead token, drop it — the
  // field/trace effects re-fire against the learned weights.
  //
  // But SAY SO. Switching the whole tab back to the shipped model in silence is how a
  // trained model disappeared with no explanation: the view still rendered, the numbers
  // were still real, and they were another model's. The server's own sentence is shown
  // verbatim, because it is the only thing that knows which kind of gone this is —
  // evicted, or written by a build whose model identity no longer names it.
  let lostModelNote = $state("");
  function healEvictedToken(e: unknown): boolean {
    if (e instanceof ApiError && e.type === "NotFoundError" && $geoWeightsToken) {
      lostModelNote = errorText(e);
      geoModelNote.set(null); // the note would otherwise describe a model that is gone
      geoWeightsToken.set(null);
      return true;
    }
    return false;
  }

  const LAYERS: GeoLayerSelection[] = ["full", 0, 1, 2, 3];
</script>

<section class="viz panel" data-testid="geo-view" data-ready={phase === "ready" ? 1 : 0}>
  <header>
    <h2>A transformer small enough to see</h2>
    <p class="sub">
      Most language models describe each word with hundreds of numbers, which nobody can picture.
      This one uses three, so each word is a point on a sphere you can look at. It is a real
      transformer with 4 layers, one attention head per layer and 3,651 weights, trained on
      <i>Alice's Adventures in Wonderland</i>. It is far too small to write well. It is here so
      that you can see what every part does.
    </p>
    <p class="sub">
      <b>What to do:</b> type a prompt, switch between the two kinds of arrows, and step through
      the layers. Then change a weight, or train the model on your own text, and see what moves.
      Everything on this tab is computed in your browser as you use it.
    </p>
    {#if $geoWeightsToken}
      <!-- A different model is driving the sphere: describing the original model's
           corpus and loss here would be plainly false, so those facts are withheld. -->
      <p class="facts" data-testid="geo-active-model">
        <b>Model in use:</b> {$geoModelNote ?? "one you made earlier in this tab"}
      </p>
    {:else if spec}
      <p class="facts" data-testid="geo-active-model">
        <b>Model in use:</b> the original, trained on <i>Alice's Adventures in Wonderland</i>.
        {#if spec.checkpoint.final_loss != null}
          Its loss at the end of training was {spec.checkpoint.final_loss.toFixed(2)}. Guessing at
          random among its 1,003 tokens would score 6.91, and lower is better.
        {/if}
      </p>
    {/if}
  </header>

  <!-- Outside the phase gate on purpose: they can be read while the model loads. -->
  <div class="explainers">
    <Explain
      title="How this model works"
      hint="the whole model in seven lines"
      testid="geo-explain-model"
    >
      <p>
        The model reads up to 50 tokens and predicts the next one. A token here is a word or a
        punctuation mark. The list of tokens it knows, its <b>vocabulary</b>, has 1,000 words and
        marks plus three special ones: <code>&lt;unk&gt;</code> for an unknown word,
        <code>&lt;eos&gt;</code> for the end of a text and <code>&lt;pad&gt;</code> for filling
        empty space. Each token has an embedding of length 1, which is why the points sit on a
        sphere. <code>z_i</code> is the running total (the residual stream) at position i:
      </p>
      <!-- A scroll container must be focusable or keyboard-only users cannot reach the
           overflow (WCAG 2.1.1). The linter only knows the element is non-interactive. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="eq" role="group" aria-label="equations of the model" tabindex="0">
        z_i = E[token i] + p_i <span class="note">token embedding + position embedding</span><br />
        <span class="note">then, in each of the 4 layers:</span><br />
        q_i = W_Q z_i, &nbsp; k_i = W_K z_i, &nbsp; v_i = W_V z_i <span class="note">query, key, value</span><br />
        A_ij = softmax over j ≤ i of (q_i · k_j) <span class="note">attention weights</span><br />
        z_i ← z_i + W_O {"Σ_{j≤i}"} A_ij v_j <span class="note">attention, then residual add</span><br />
        z_i ← z_i + W_outᵀ gelu(W_inᵀ z_i + b_in) + b_out <span class="note">feed-forward, then residual add</span><br />
        scores = E z_i <span class="note">one score per token; softmax gives probabilities</span>
      </div>
      <p>This differs from the transformer in the lecture in three ways:</p>
      <ul>
        <li>
          <b>The attention scores are not divided by √d.</b> With d = 3 the scores are small, so
          the division matters less.
        </li>
        <li>
          <b>There is no layer norm.</b> It would remove most of the information in a vector that
          has only three numbers. During training the token embeddings are rescaled to length 1
          instead.
        </li>
        <li>
          <b>The last step reuses the embedding matrix E.</b> This is called weight tying, and
          many larger models do it too, GPT-2 among them.
        </li>
      </ul>
      <p>
        Weight tying has a useful effect: the output step can be applied after any layer. That
        shows what the model would predict if it stopped there, which is known as the
        <b>logit lens</b>. The layer buttons use it.
      </p>
    </Explain>

    <Explain
      title="What the arrows mean"
      hint="next word, and attention force"
      testid="geo-explain-fields"
    >
      <p>
        <b>Next word</b> asks the same question about every token: if this token came next, what
        would the model expect after it? The page adds the token to the end of your prompt, runs
        the model, and draws an arrow from the token toward the prediction. Stronger-colored arrows are
        more probable. At temperature 0 there is one arrow per token, toward the most probable
        one. Above 0 you can draw several.
      </p>
      <p><b>Attention force</b> shows one layer's attention as pushes. It draws two things:</p>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="eq" role="group" aria-label="equations of the arrows" tabindex="0">
        <b class="k-thin">thin arrows</b>: W_V x, the value vector of each token's embedding x<br />
        <b class="k-force">orange arrows</b>: F_i = {"Σ_{j≤i}"} A_ij v_j, the push on token i of your prompt
      </div>
      <p>
        <code>F_i</code> is what the attention head computes at position i, before
        <code>W_O</code>. Reading it as a force on a particle comes from the paper
        <a href="https://arxiv.org/abs/2607.13295" target="_blank" rel="noopener">On Transformer Dynamics</a>.
      </p>
      <p>
        The <span class="path-key">blue path</span> joins the tokens of your prompt in order and
        ends at a larger dot.
      </p>
      <p><b>Three cautions when you read the picture:</b></p>
      <ul>
        <li>
          <b>Arrow lengths are relative.</b> Each picture is rescaled to fit, and thin and orange
          arrows are scaled separately. Compare arrows of one kind within one picture, not across
          pictures.
        </li>
        <li>
          <b>Orange arrows are flattened onto the sphere.</b> A push can also point in or out of
          the surface. That part is removed before drawing, and the page tells you how much was
          removed.
        </li>
        <li>
          <b>An arrow starts at the token's embedding.</b> By the time the model makes a
          prediction, the running total has moved away from there.
        </li>
      </ul>
      <p>
        <b>Swirl only</b> replaces <code>W_V</code> by <code>(W_V − W_Vᵀ)/2</code> in the thin
        arrows. What is left is a pure rotation, so those arrows run exactly along the surface. The
        orange arrows do not change.
      </p>
    </Explain>

    <Explain
      title="What each matrix changes"
      hint="where to look after you edit a weight"
      testid="geo-explain-controls"
    >
      <ul>
        <li><b>W_V</b> and the <b>embedding</b> change the attention force most: the thin arrows are W_V times the embeddings.</li>
        <li><b>W_Q</b> and <b>W_K</b> change who attends to whom. Look at the attention map and the orange arrows. The next-word arrows may barely move at temperature 0, because they change only when a different token becomes the most probable.</li>
        <li><b>W_O</b> sets how the result of attention is added to the running total. Look at the predictions.</li>
      </ul>
      <p>
        Editing makes a new model and keeps the original. More detail, including how the model was
        trained, is in the <button class="linklike" onclick={() => view.set("info")}>Info tab</button>.
      </p>
    </Explain>
  </div>

  {#if phase === "boot" || phase === "training"}
    <div class="gate" data-testid="geo-progress">
      <div class="gate-title">{phase === "boot" ? "Loading the model" : "Training the model"}</div>
      <Progress {progress} message={progressMsg} />
    </div>
  {:else if phase === "error"}
    <div class="gate error-gate" data-testid="geo-error" role="alert">
      <div class="gate-title">The model did not load</div>
      <p class="gate-msg">{bootError}</p>
      <button onclick={() => void boot()}>Try again</button>
    </div>
  {:else}
    <div class="prompt-row">
      <label class="prompt">
        <span class="ctl-label">Prompt</span>
        <input
          type="text"
          value={$geoPrompt}
          data-testid="geo-prompt"
          placeholder="Try words from Alice, such as: the queen said to alice"
          oninput={(e) => geoPrompt.set(e.currentTarget.value)}
        />
      </label>
      <TokenStrip result={tokenized} />
      {#if traceError && $geoPrompt.trim().length > 0}
        <div class="inline-error" data-testid="geo-error" role="alert">{traceError}</div>
      {/if}
    </div>

    <div class="controls-row">
      <!-- Radio groups, not tablists: these choose one of N settings and own no panels. -->
      <div class="ctl">
        <span class="ctl-label">Arrows show</span>
        <SegmentedControl
          testid="geo-mode"
          label="Arrows show"
          value={$geoFieldMode}
          onSelect={(v) => setMode(v as "next_next" | "force")}
          options={[
            { value: "next_next", label: "Next word", title: "If this token came next, what would follow it?" },
            { value: "force", label: "Attention force", title: "How one layer's attention pushes on each token" },
          ]}
        />
      </div>
      <div class="ctl">
        <span class="ctl-label">{$geoFieldMode === "force" ? "Layer" : "Stop after layer"}</span>
        <SegmentedControl
          testid="geo-layer"
          label="Layer"
          value={String(effLayer)}
          onSelect={(v) => {
            // Back through LAYERS rather than Number(v): the store's type is the literal
            // union "full" | 0 | 1 | 2 | 3, so a widened `number` must not reach it.
            const picked = LAYERS.find((l) => String(l) === v);
            if (picked !== undefined) geoLayer.set(picked);
          }}
          options={LAYERS.map((l) => ({
            value: String(l),
            label: l === "full" ? "Whole model" : String(l),
            disabled: $geoFieldMode === "force" && l === "full",
            title: $geoFieldMode === "force" && l === "full" ? "Attention force belongs to one layer, so pick 0 to 3" : undefined,
          }))}
        />
      </div>
      {#if $geoFieldMode === "next_next"}
        <label class="ctl slider">
          <span class="ctl-label">Temperature: <b>{$geoTemperature.toFixed(2)}</b></span>
          <input type="range" min="0" max="2" step="0.05" value={$geoTemperature} oninput={(e) => geoTemperature.set(Number(e.currentTarget.value))} />
        </label>
        <label class="ctl slider" class:inert={$geoTemperature === 0}>
          <span class="ctl-label">
            Arrows per token: <b>{$geoTemperature === 0 ? 1 : $geoTopM}</b>
            {#if $geoTemperature === 0}<span class="why">(raise the temperature first)</span>{/if}
          </span>
          <input
            type="range"
            min="1"
            max="5"
            step="1"
            value={$geoTopM}
            disabled={$geoTemperature === 0}
            oninput={(e) => geoTopM.set(Number(e.currentTarget.value))}
          />
        </label>
      {:else}
        <label class="ctl check">
          <input
            type="checkbox"
            data-testid="geo-antisymmetrize"
            checked={$geoAntisymmetrize}
            onchange={(e) => geoAntisymmetrize.set(e.currentTarget.checked)}
          />
          <span>Swirl only (W_V − W_Vᵀ)/2</span>
        </label>
      {/if}
      <span class="computing" role="status">{fieldLoading ? "Computing arrows…" : ""}</span>
    </div>

    {#if lostModelNote}
      <div class="inline-error lost-model" data-testid="geo-model-lost" role="status">
        <strong>The model you were using is not available, so this tab is showing the original again.</strong>
        {lostModelNote}
        <button class="retry" onclick={() => (lostModelNote = "")}>Dismiss</button>
      </div>
    {/if}

    {#if fieldError}
      <div class="inline-error" data-testid="geo-error" role="alert">
        {fieldError}
        <button class="retry" onclick={() => fieldDeb({ mode: $geoFieldMode, layer: effLayer, prompt: $geoPrompt, weights_token: $geoWeightsToken ?? undefined })}>Try again</button>
      </div>
    {/if}

    <GeoScene
      bind:this={scene}
      {field}
      traceEmbeddings={trace?.embeddings ?? null}
      traceTokens={trace?.tokens ?? null}
      {label}
    />
    <div class="caption-row">
      <div class="caption">
        {#if $geoFieldMode === "next_next"}
          <p>
            Each dot is a token, and its arrow points toward what the model would expect after it.
            {#if $geoTemperature > 0 && $geoTopM > 1}The {$geoTopM} most probable tokens are drawn, and a stronger color means more probable.{:else}A stronger color means more probable.{/if}
            {#if effLayer !== "full"}These are the predictions if the model stopped after layer {effLayer}.{/if}
          </p>
          <p><b>What to notice:</b> do the arrows scatter, or do most of them point at the same few tokens? Hover over a dot to see its word.</p>
        {:else}
          <p>
            Thin arrows are the value vectors of layer {effLayer}{$geoAntisymmetrize ? " (swirl only)" : ""}, one per token.
            <span class="force-key">Orange arrows</span> are the total push of attention on each token of your prompt.
            The <span class="path-key">blue path</span> joins the prompt's tokens in order.
          </p>
          {#if field?.tangent_exact}
            <p data-testid="geo-tangent-badge">With "Swirl only" on, the thin arrows lie exactly along the surface.</p>
          {/if}
          {#if maxResidual != null}
            <p data-testid="geo-residual-badge">
              Part of each orange push points in or out of the sphere and is not drawn. The largest part left out here is {maxResidual.toFixed(3)}.
            </p>
          {/if}
        {/if}
      </div>
      <ExportBar name="geometry-sphere" webglCanvas={() => scene?.canvasEl()} />
    </div>

    <div class="card"><AttentionView {trace} /></div>
    <h3 class="section">Change the model</h3>
    <div class="grid">
      <div class="card"><WeightLab {label} checkpointId={spec?.checkpoint.checkpoint_id ?? null} /></div>
      <div class="card"><FinetunePanel /></div>
      <div class="card"><TrainPanel /></div>
    </div>
  {/if}
</section>

<style>
  .viz {
    padding: 1.2rem 1.4rem;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }
  header h2 {
    margin: 0;
    font-size: 1.35rem;
  }
  .sub {
    margin: 0.2rem 0 0;
    color: var(--text-dim);
    font-size: 0.92rem;
    max-width: 800px;
  }
  .facts {
    margin: 0;
    max-width: 800px;
    color: var(--text);
  }
  .section {
    margin: 0.6rem 0 0;
    font-size: 1.35rem;
  }
  .gate {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    padding: 2.2rem 1.6rem;
    border: 1px dashed var(--border);
    border-radius: 12px;
    background: radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--accent) 6%, transparent), transparent 70%);
  }
  .gate-title {
    font-size: 0.95rem;
    font-weight: 600;
  }
  .error-gate {
    border-color: color-mix(in srgb, var(--bad) 40%, transparent);
  }
  .gate-msg {
    margin: 0;
    color: var(--bad);
    font-size: 0.92rem;
  }
  .error-gate button {
    align-self: flex-start;
    padding: 0.45rem 1.1rem;
  }
  .controls-row {
    display: flex;
    align-items: flex-end;
    gap: 1rem;
    flex-wrap: wrap;
  }
  .ctl {
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
  }
  .ctl-label {
    font-size: 0.88rem;
    color: var(--text-dim);
    font-weight: 600;
  }
  .ctl-label b {
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }
  /* `.seg` moved to lib/SegmentedControl.svelte along with the markup it styles. */
  .slider {
    min-width: 150px;
  }
  .check {
    flex-direction: row;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.92rem;
    color: var(--text);
    padding-bottom: 0.35rem;
  }
  .check input {
    accent-color: var(--accent);
  }
  .computing {
    font-family: var(--mono);
    font-size: 0.88rem;
    color: var(--accent);
    padding-bottom: 0.4rem;
    animation: pulse 1.2s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      opacity: 0.45;
    }
  }
  .prompt-row {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .prompt {
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
  }
  .prompt input {
    font-family: var(--mono);
    font-size: 0.92rem;
  }
  .inline-error {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    background: color-mix(in srgb, var(--bad) 12%, transparent);
    color: var(--bad);
    border: 1px solid color-mix(in srgb, var(--bad) 30%, transparent);
    border-radius: 10px;
    padding: 0.5rem 0.75rem;
    font-size: 0.92rem;
  }
  /* Not an error — a state change the user did not ask for and must be told about. */
  .lost-model {
    align-items: flex-start;
    flex-wrap: wrap;
    background: color-mix(in srgb, var(--warn) 12%, transparent);
    border-color: color-mix(in srgb, var(--warn) 32%, transparent);
    color: var(--warn-text);
    line-height: 1.45;
  }
  .lost-model strong {
    font-weight: 600;
  }
  .inline-error .retry {
    background: transparent;
    border: 1px solid color-mix(in srgb, var(--bad) 50%, transparent);
    color: var(--bad);
    border-radius: 8px;
    padding: 0.2rem 0.6rem;
    font-size: 0.88rem;
  }
  .ctl.inert { opacity: 0.55; }
  .why { color: var(--warn-text); }
  .caption-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }
  .caption-row .caption { flex: 1; min-width: 260px; }
  .caption {
    margin: 0;
    color: var(--text-dim);
    font-size: 0.88rem;
  }
  .force-key {
    color: var(--warn-text);
  }
  .path-key {
    color: var(--path);
  }
  .grid {
    display: grid;
    /* auto-fit: with three cards a fixed 2-column grid left the third one alone in a
       row beside an empty column. */
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    gap: 0.9rem;
    align-items: start;
  }
  @media (max-width: 860px) {
    .grid {
      grid-template-columns: 1fr;
    }
  }
  .card {
    background: var(--bg-elev-2);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 0.9rem 1rem;
  }
  .explainers {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  /* A key that names a colour is printed in it (the scene's exact values). */
  .explainers :global(.eq b.k-force) { color: var(--warn-text); }
  .explainers :global(.eq b.k-thin) { color: var(--accent-2); }
  /* Reads as a link, stays a button: switching tabs is an action, not navigation. */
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
