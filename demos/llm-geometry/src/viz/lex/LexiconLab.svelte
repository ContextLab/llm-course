<script lang="ts">
  /**
   * Lexicon Lab (feature 006) — a tiny word-level transformer whose VOCABULARY BUDGET is
   * the control you move. Pick a budget, pick the model's dimensions, train it in the
   * browser on real public-domain nursery rhymes, and watch the loss, the text it
   * generates, and the geometry of its embedding matrix respond together.
   *
   * Everything numeric on this page comes from `src/lib/lexEngine` — the TypeScript
   * mirror of `code/backend/src/llm_geometry/lex/`, golden-tested against PyTorch. No
   * constant is retyped into the prose here; where a sentence quotes a number it reads it
   * from the engine (or from the corpus asset described below), so a changed constant
   * changes the sentence.
   *
   * ---------------------------------------------------------------------------------
   * ONE INTEGRATION DEPENDENCY, owned outside this file slice.
   *
   * The engine builds budgets and trains from raw corpus TEXT, and neither it nor
   * `dataClient` ships the shipped corpus to the browser yet. This tab therefore reads
   * it from the project's established build-time asset path:
   *
   *     ${BASE_URL}static-data/lex/corpus.json
   *     { "title", "year", "gutenberg_id", "sha256", "bytes",
   *       "body_sha256", "body_bytes", "text" }
   *
   * exported by the real backend from `lex/config.py` + `lex/corpus.py::load_corpus_text`
   * (body only — the Gutenberg header and licence footer trimmed), exactly as
   * `static-data/geo/*` already is. Until that export exists the tab says so loudly and
   * refuses to run: an invented corpus would make every number below a fiction.
   *
   * `sha256`/`bytes` describe the COMMITTED file (Gutenberg header and licence footer
   * included); `body_sha256`/`body_bytes` describe the trimmed body — the string this tab
   * actually tokenizes. `loadCorpus` RECOMPUTES that body digest here and refuses the
   * asset on a mismatch or an absence, so the digest on screen is one this browser
   * checked rather than one the export asserted.
   * ---------------------------------------------------------------------------------
   */
  import { onDestroy, onMount, untrack } from "svelte";

  import {
    DEFAULT_BUDGET,
    DEFAULT_BUDGET_SOURCE,
    DEFAULT_CTX,
    DEFAULT_DROPOUT,
    DEFAULT_D_MODEL,
    DEFAULT_N_HEADS,
    DEFAULT_N_LAYERS,
    DEFAULT_SEED,
    DEFAULT_TIED,
    LAYER_NORM_EPS,
    LexModel,
    LexVocab,
    MLP_RATIO,
    buildVocab,
    isDolchBudgetName,
    paramCount,
    randomBaselineSpectrum,
    spectrum,
    tokenize,
    type BudgetSource,
    type Coverage,
    type LexConfig,
    type SpectrumResult,
  } from "../../lib/lexEngine";
  import {
    buildVacancyMap,
    mapVocabWords,
    typeCounts,
    vacancyDomain,
    vacancyParams,
    vacateText,
    type MintStrategy,
    type VacancyMap,
    type VacancyParams,
  } from "../../lib/lexEngine/vacancy";
  import { sha256Hex, utf8Bytes } from "../../lib/geoEngine/hash";
  import Explain from "../../lib/Explain.svelte";
  import { view } from "../../lib/stores";
  import { baseLabelOf, isEdited, originOf, provenanceOf, type Provenance } from "./provenance";
  import BudgetPanel from "./BudgetPanel.svelte";
  import ForwardPassPanel from "./ForwardPassPanel.svelte";
  import LexWeightLab from "./LexWeightLab.svelte";
  import ModelFile from "./ModelFile.svelte";
  import ModelPanel from "./ModelPanel.svelte";
  import SamplePanel from "./SamplePanel.svelte";
  import SpectrumPanel from "./SpectrumPanel.svelte";
  import TokenCloud from "./TokenCloud.svelte";
  import TrainPanel from "./TrainPanel.svelte";
  import VacancyPanel from "./VacancyPanel.svelte";

  /** The build-time corpus export described in the header comment. */
  interface CorpusAsset {
    title: string;
    year: number;
    gutenberg_id: number;
    /** Digest and size of the committed file, header and licence footer included. */
    sha256: string;
    bytes: number;
    /** Digest and size of the trimmed body below — the text every number is measured on. */
    body_sha256: string;
    body_bytes: number;
    text: string;
  }
  /** The corpus every budget and every training run is measured against. */
  interface ActiveCorpus {
    text: string;
    label: string;
    /** Provenance is only claimable for the committed Project Gutenberg text. */
    shipped: CorpusAsset | null;
  }

  // ---- state ------------------------------------------------------------------------

  /**
   * Leaving the tab destroys this component. The shell hands in one object that outlives
   * it, so a trained model is still there when the reader comes back from another tab.
   */
  interface Saved {
    corpus: ActiveCorpus | null;
    base: { model: LexModel; vocab: LexVocab; note: string; provenance: Provenance } | null;
    edited: { model: LexModel; token: string; note: string } | null;
    budgetSource: BudgetSource;
    budgetName: string;
    dModel: number;
    nLayers: number;
    nHeads: number;
    ctx: number;
    tied: boolean;
    dropout: number;
    vacP: number;
    vacSeed: number;
    vacCondition: "consistent" | "inconsistent" | "reveal";
    vacRevealAfter: number;
    vacProsody: boolean;
    vacMint: MintStrategy;
  }
  let { session }: { session?: { saved?: unknown } } = $props();
  // Read once, at creation: this is the starting state, not something to follow.
  const kept: Partial<Saved> = untrack(() => (session?.saved as Saved | undefined) ?? {});

  let corpus = $state<ActiveCorpus | null>(kept.corpus ?? null);
  let corpusError = $state("");

  let budgetSource = $state<BudgetSource>(kept.budgetSource ?? DEFAULT_BUDGET_SOURCE);
  let budgetName = $state<string>(kept.budgetName ?? DEFAULT_BUDGET);

  let dModel = $state<number>(kept.dModel ?? DEFAULT_D_MODEL);
  let nLayers = $state<number>(kept.nLayers ?? DEFAULT_N_LAYERS);
  let nHeads = $state<number>(kept.nHeads ?? DEFAULT_N_HEADS);
  let ctx = $state<number>(kept.ctx ?? DEFAULT_CTX);
  let tied = $state<boolean>(kept.tied ?? DEFAULT_TIED);
  let dropout = $state<number>(kept.dropout ?? DEFAULT_DROPOUT);

  /**
   * The vacancy controls (feature 007). They live here because the transform changes the
   * CORPUS every panel below reads: the budget is measured against the vacated text, the
   * trainer is fed the vacated text, and the vocabulary is either mapped through the same
   * transform or rebuilt from it. `VacancyPanel` renders them and calls back — it owns no
   * state of its own beyond which window of the corpus it is showing.
   */
  type VacancyCondition = "consistent" | "inconsistent" | "reveal";
  let vacP = $state(kept.vacP ?? 0);
  let vacSeed = $state(kept.vacSeed ?? 0);
  let vacCondition = $state<VacancyCondition>(kept.vacCondition ?? "consistent");
  let vacRevealAfter = $state(kept.vacRevealAfter ?? 1);
  let vacProsody = $state(kept.vacProsody ?? true);
  let vacMint = $state<MintStrategy>(kept.vacMint ?? "nonce");

  /**
   * The base weight set: what a training run produced, or what a `.llmlex.json` file
   * brought in — or null while the page is still on its random initialization at the
   * CURRENT shape. Its vocabulary travels with it (FR-619): fine-tuning and generation both
   * use THIS vocabulary, never the one the controls happen to show. Any change of budget or
   * dimension retires it — those weights have the wrong shape, and describing their
   * geometry would describe a model that is no longer on screen.
   *
   * **`provenance` is part of it, not derived from its existence.** `base !== null` used to
   * be read as "something was trained", which made every loaded file a trained model: a
   * `.llmlex.json` recording `"provenance":"untrained","trained":false` cleared every
   * untrained warning on the page and the sampler offered to generate "from the model you
   * trained" (red-team F1). A file's own account of its weights travels with the weights.
   */
  let base = $state<{
    model: LexModel;
    vocab: LexVocab;
    note: string;
    provenance: Provenance;
  } | null>(kept.base ?? null);

  /**
   * A hand-edited weight set (US-6), or null. It never REPLACES `base` — it sits in
   * front of it, so `base` is always the way back, and every panel below reads the
   * active model rather than deciding for itself which weights are current.
   */
  let edited = $state<{ model: LexModel; token: string; note: string } | null>(kept.edited ?? null);

  onMount(() => {
    if (!corpus) void loadCorpus();
  });
  onDestroy(() => {
    if (!session) return;
    session.saved = {
      corpus, base, edited, budgetSource, budgetName, dModel, nLayers, nHeads, ctx, tied, dropout,
      vacP, vacSeed, vacCondition, vacRevealAfter, vacProsody, vacMint,
    };
  });

  async function loadCorpus(): Promise<void> {
    corpusError = "";
    const url = `${import.meta.env.BASE_URL}static-data/lex/corpus.json`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`The server answered with error ${res.status}.`);
      const asset = (await res.json()) as CorpusAsset;
      if (typeof asset?.text !== "string" || asset.text.length === 0) {
        throw new Error("The file is empty.");
      }
      // The digest is CHECKED here, in this browser, against the body that was just
      // loaded — not quoted from the export and displayed as if something had verified
      // it. A missing digest is treated as a wrong one: an export that declares nothing
      // cannot be checked, and an unverifiable corpus silently rewrites every coverage
      // counter, every loss and every spectrum below. (`sha256Hex` is the same pure-JS
      // implementation the model bundles are hashed with, so no secure context and no
      // async ceremony is needed.)
      if (typeof asset.body_sha256 !== "string" || !/^[0-9a-f]{64}$/.test(asset.body_sha256)) {
        throw new Error(
          "The file has no checksum, so the page cannot tell whether it is complete.",
        );
      }
      const actualDigest = sha256Hex(utf8Bytes(asset.text));
      if (actualDigest !== asset.body_sha256) {
        throw new Error(
          "The file is damaged or incomplete.",
        );
      }
      corpus = {
        text: asset.text,
        label: `${asset.title} (${asset.year})`,
        shipped: asset,
      };
    } catch (e) {
      corpus = null;
      corpusError = e instanceof TypeError ? "Check your internet connection." : e instanceof Error ? e.message : String(e);
    }
  }

  // ---- derived: the vacancy transform (feature 007) ------------------------------------

  const vacParams = $derived<VacancyParams>(
    vacancyParams({
      p: vacP,
      seed: vacSeed,
      consistent: vacCondition !== "inconsistent",
      matchProsody: vacProsody,
      revealAfter: vacCondition === "reveal" ? vacRevealAfter : 0,
      mint: vacMint,
    }),
  );

  /**
   * The replacement assignment, built ONCE over the domain (corpus types ∪ the full Dolch
   * list) in canonical order — contract §5.2. It reads `vacSeed`, `vacProsody` and the
   * minting strategy, and deliberately NOT `vacP`: the map is `p`-independent, which is what
   * makes a stem's replacement the same string at every `p` where it is vacated, and building
   * it inside a derived that also read `p` would silently re-mint the whole corpus on every
   * tick of the slider — visibly breaking the stability the panel exists to demonstrate.
   *
   * `consistent` IS passed, even though the map itself does not depend on it, because the
   * engine refuses `mint = "swap"` under the inconsistent control (contract §8.3: 1 676
   * open-class stems against 8 125 vacated tokens, so there is no supply of real words to
   * mint a fresh one per occurrence). Deciding that here would be re-deriving a rule the
   * engine owns; asking the engine and CARRYING its refusal is the honest form. Nothing is
   * substituted for a refused map — `vacRefusal` renders the engine's own sentence and the
   * panels below have no vocabulary, which is exactly the state the reader is in.
   */
  const vacBuild = $derived.by<{ map: VacancyMap | null; refusal: string }>(() => {
    if (!corpus) return { map: null, refusal: "" };
    const tokens = tokenize(corpus.text);
    try {
      return {
        map: buildVacancyMap(
          vacancyDomain(tokens),
          vacancyParams({
            seed: vacSeed,
            matchProsody: vacProsody,
            mint: vacMint,
            consistent: vacParams.consistent,
          }),
          // The swap control ranks its replacement pool by corpus frequency, so it needs the
          // TOKEN STREAM's counts; `nonce` never looks at them.
          vacMint === "swap" ? typeCounts(tokens) : undefined,
        ),
        refusal: "",
      };
    } catch (e) {
      return { map: null, refusal: e instanceof Error ? e.message : String(e) };
    }
  });
  const vacMap = $derived(vacBuild.map);

  /** The corpus every panel below measures, trains on and generates from. */
  const vacatedText = $derived.by(() =>
    corpus && vacMap ? vacateText(corpus.text, vacMap, vacParams) : "",
  );
  const vacated = $derived(vacP > 0);
  /** `consistent = true` and `revealAfter = 0` — the only condition §7.2 maps the budget in. */
  const vacMapped = $derived(vacParams.consistent && vacParams.revealAfter === 0);

  // ---- derived: vocabulary, coverage, parameter count --------------------------------

  /** `V` — the budget resolved against the UNTRANSFORMED corpus, the theorem's reference. */
  const baseVocab = $derived.by<LexVocab | null>(() =>
    corpus ? buildVocab(budgetSource, budgetName, corpus.text) : null,
  );

  /**
   * `V_p`, by the two rules of contract §7.2.
   *
   * MAPPED (`consistent`, no reveal): the budget's word list is pushed through the same
   * `transformWord`, PRESERVING ORDER, so every word keeps the id its pre-image had. That,
   * with the map's injectivity, is what makes the token id stream identical.
   *
   * REBUILT (every other condition): the budget is rebuilt from the vacated corpus by the
   * tab's normal rule. Coverage then collapses — and the collapse is the measurement, not
   * a failure to be papered over.
   */
  const vocabResult = $derived.by<{ vocab: LexVocab | null; refusal: string }>(() => {
    if (vacBuild.refusal) return { vocab: null, refusal: vacBuild.refusal };
    if (!corpus || !baseVocab) return { vocab: null, refusal: "" };
    if (!vacated) return { vocab: baseVocab, refusal: "" };
    if (vacMapped && vacMap) {
      try {
        return {
          vocab: new LexVocab(
            mapVocabWords(baseVocab.words, vacMap, vacParams),
            baseVocab.source,
            baseVocab.budgetName,
          ),
          refusal: "",
        };
      } catch (e) {
        // Contract §5.2a, and the one refusal a reader will actually meet: `mint = "swap"`
        // draws its replacements FROM the domain, so at an intermediate `p` a vacated type
        // can land on one that has not moved and two budget words would share an embedding
        // row. The theorem there proves no `p`-stable swap avoids it, so this is not a defect
        // to re-draw away. The engine's sentence is carried up verbatim and NOTHING is put in
        // its place: rebuilding the budget from the vacated corpus here would be a different
        // measurement (§7.2's rebuilt rule belongs to the control conditions) wearing the
        // mapped condition's label.
        return { vocab: null, refusal: e instanceof Error ? e.message : String(e) };
      }
    }
    return { vocab: buildVocab(budgetSource, budgetName, vacatedText), refusal: "" };
  });
  const vocab = $derived(vocabResult.vocab);
  /** The engine's own words for a configuration it declines, or `""`. Never paraphrased. */
  const vacRefusal = $derived(vocabResult.refusal);
  const coverage = $derived.by<Coverage | null>(() =>
    vocab && corpus ? vocab.coverage(vacatedText) : null,
  );
  /** What the trainer, the sampler and the geometry are describing. */
  const activeCorpusLabel = $derived(
    corpus
      ? vacated
        ? `${corpus.label}, with ${(vacP * 100).toFixed(0)}% of the content words replaced`
        : corpus.label
      : "",
  );
  const nParams = $derived(vocab ? paramCount(vocab.rows, dModel, nLayers, ctx, tied) : 0);

  const cfg = $derived<LexConfig>({
    vocabRows: vocab?.rows ?? 0,
    dModel,
    nLayers,
    nHeads,
    ctx,
    tied,
    dropout,
  });

  /** Every choice a set of weights depends on. A change here retires the base model. */
  const shapeKey = $derived(
    `${budgetSource}/${budgetName}/${vocab?.rows ?? 0}/${dModel}/${nLayers}/${nHeads}/${ctx}/${tied}`,
  );

  /**
   * The same key, read off a weight set and the vocabulary its ids mean something in.
   *
   * Retirement is decided by comparing THIS against the controls, not by comparing the
   * controls against a snapshot taken when the model was adopted. The snapshot version had
   * a race with the corpus fetch: `shapeKey` contains `vocab?.rows ?? 0`, so a model loaded
   * from a file before the corpus arrived was measured against `rows = 0`, and the moment
   * the fetch landed the key "changed" and the model was thrown away — silently, one line
   * under a load message that had just said the file verified.
   */
  function shapeKeyOf(m: LexModel, v: LexVocab): string {
    return `${v.source}/${v.budgetName}/${v.rows}/${m.cfg.dModel}/${m.cfg.nLayers}/${m.cfg.nHeads}/${m.cfg.ctx}/${m.cfg.tied}`;
  }

  let lastShapeKey = "";
  $effect(() => {
    const key = shapeKey;
    // No vocabulary yet means no shape yet: the corpus is still loading and `rows = 0`
    // matches no real model. Deciding anything here would be deciding it against a
    // placeholder.
    if (vocab === null) return;
    if (key === lastShapeKey) return;
    lastShapeKey = key;
    // A base whose own shape IS this key is current, whatever the key used to be — that is
    // the corpus arriving, or the controls being moved to match a file that just loaded.
    if (base !== null && shapeKeyOf(base.model, base.vocab) === key) return;
    base = null;
    edited = null; // those weights have the wrong shape now too
  });

  /**
   * An untrained model at exactly this shape. Not a placeholder: it is what the sampler
   * generates from before you train (noise, in budget — which is the point), and it is
   * the model the spectrum panel's baseline describes.
   */
  const freshModel = $derived.by<LexModel | null>(() =>
    vocab && vocab.rows > 4 ? LexModel.fresh(cfg, DEFAULT_SEED) : null,
  );

  /** What an edit departs from and returns to: the base model, or the random init. */
  const baseModel = $derived(base?.model ?? freshModel);
  const activeModel = $derived(edited?.model ?? baseModel);
  const activeVocab = $derived(base?.vocab ?? vocab);
  /**
   * What the weights every panel below is describing actually ARE. `base !== null` is not
   * that question, twice over: an edit sits in front of the base model, so with nothing
   * trained one preset click leaves the page running weights that are neither the trained
   * model nor the random initialization — and a base that arrived from a FILE is whatever
   * the file says it is, which may be an untrained model or may be unrecorded. Panels take
   * this state, never a boolean.
   *
   * The edit flag is a disjunction because a loaded file can already be hand-edited: the
   * tab's own `edited` slot is empty right after such a load, and the weights on screen are
   * hand-edited all the same.
   */
  const baseProvenance = $derived<Provenance>(base?.provenance ?? "untrained");
  const provenance = $derived(
    provenanceOf(originOf(baseProvenance), isEdited(baseProvenance) || edited !== null),
  );
  const activeNote = $derived(edited?.note ?? base?.note ?? "");

  const embedSpectrum = $derived.by<SpectrumResult | null>(() => {
    if (!activeModel) return null;
    const c = activeModel.cfg;
    return spectrum(activeModel.weights.embed, c.vocabRows, c.dModel);
  });
  const readoutSpectrum = $derived.by<SpectrumResult | null>(() => {
    if (!activeModel || activeModel.cfg.tied) return null;
    const c = activeModel.cfg;
    return spectrum(activeModel.headWeight, c.vocabRows, c.dModel);
  });
  /**
   * FR-622: a random matrix at the SAME shape, drawn from the embedding's own N(0, 0.02²)
   * initializer. Effective rank climbs with |V| for random matrices too, so the trained
   * number is meaningless without this one beside it.
   */
  const baselineSpectrum = $derived.by<SpectrumResult | null>(() => {
    if (!activeModel) return null;
    const c = activeModel.cfg;
    return randomBaselineSpectrum(c.vocabRows, c.dModel, DEFAULT_SEED);
  });

  // ---- events from the panels --------------------------------------------------------

  function adoptCorpus(text: string, label: string): void {
    corpus = { text, label, shipped: null };
  }

  function onTrained(model: LexModel, modelVocab: LexVocab, note: string): void {
    // Written together, and read together: a model and the vocabulary its ids mean
    // something in are one object here, never two loosely-associated pieces of state.
    // This is the one path that may assert "trained": the training run happened here.
    base = { model, vocab: modelVocab, note, provenance: "trained" };
    edited = null; // an edit of the PREVIOUS weights says nothing about these
    lastShapeKey = shapeKey; // this IS the current shape — do not retire what just landed
  }

  /**
   * A model read back from a `.llmlex.json` file (US-8). Its weights and its vocabulary
   * arrive together and verified, so the controls are moved to match the file rather than
   * the file being reinterpreted through whatever the controls happened to say — and then
   * `lastShapeKey` is re-baselined, because this IS the shape now.
   */
  function onLoadedModel(
    model: LexModel,
    modelVocab: LexVocab,
    note: string,
    fileProvenance: Provenance,
  ): void {
    dModel = model.cfg.dModel;
    nLayers = model.cfg.nLayers;
    nHeads = model.cfg.nHeads;
    ctx = model.cfg.ctx;
    tied = model.cfg.tied;
    dropout = model.cfg.dropout;
    budgetSource = modelVocab.source;
    // Only a budget name this build can resolve against the corpus may drive the
    // controls; the model itself keeps its own vocabulary either way.
    if (modelVocab.source === "frequency" || isDolchBudgetName(modelVocab.budgetName)) {
      budgetName = modelVocab.budgetName;
    }
    // The FILE's account of its own weights, not this tab's guess about them. Anything
    // else is F1: a file that records `"trained": false` cannot be allowed to clear the
    // untrained warnings, and a file that records nothing must land on `unrecorded` rather
    // than on the flattering choice.
    base = { model, vocab: modelVocab, note, provenance: fileProvenance };
    edited = null;
    lastShapeKey = shapeKey;
  }
</script>

<section class="viz panel" data-testid="lex-view" data-ready={corpus ? 1 : 0}>
  <header>
    <h2>Train a tiny language model</h2>
    <p class="sub">
      Here you train a small transformer in your browser, on
      {#if corpus && !corpus.shipped}the text you chose{:else}the nursery rhymes of
      <a href="https://www.gutenberg.org/ebooks/10607" target="_blank" rel="noopener">The Real Mother Goose</a>
      (1916){/if}. You choose which words it knows and how large it is, train it for about a minute, and read what
      it writes. Then you look inside it. The model starts with random weights, so everything it
      can do comes from the training you give it.
    </p>
    <p class="sub">
      <b>What to do:</b> go down the numbered sections in order. For a first try, leave the settings
      as they are and go to section 3.
    </p>
    <p class="hint" data-testid="lex-corpus-chips">
      {#if corpus?.shipped}
        Training text: {corpus.label}, {(corpus.shipped.body_bytes / 1000).toFixed(0)} KB.
      {:else if corpus}
        Training text: {corpus.label}. <button class="linklike" onclick={() => void loadCorpus()}>Go back to the nursery rhymes</button>
      {:else if !corpusError}
        Loading the text…
      {/if}
      {#if vacated}
        <b>{(vacP * 100).toFixed(0)}% of its content words are replaced by the experiment in section 9.</b>
        <button class="linklike" onclick={() => (vacP = 0)}>Use the original words</button>
      {/if}
    </p>
  </header>

  {#if corpusError}
    <div class="inline-error" data-testid="lex-corpus-error" role="alert">
      <div><b>The training text did not load.</b> {corpusError}</div>
      <button class="retry" onclick={() => void loadCorpus()}>Try again</button>
    </div>
  {/if}

  <Explain title="How this model works" hint="the whole model in eight lines" testid="lex-explain-model">
    <p>
      This is the usual small transformer, close to GPT-2. T is the number of tokens it reads, d the
      numbers per token, H the number of heads and d_h = d / H:
    </p>
    <!-- A scroll container must be focusable or keyboard-only users cannot reach the
         overflow (WCAG 2.1.1). The linter only knows the element is non-interactive. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="eq" role="group" aria-label="equations of the model" tabindex="0">
      z = E[tokens] + P[0 … T−1] <span class="note">token embeddings + position embeddings</span><br />
      <span class="note">then, in each layer:</span><br />
      Q, K, V = three linear maps of norm(z), split into H heads<br />
      A = softmax(Q Kᵀ / √d_h) <span class="note">each token sees only itself and earlier ones</span><br />
      z ← z + W_O A V + b_O <span class="note">attention, then residual add</span><br />
      z ← z + W₂ gelu(W₁ norm(z) + b₁) + b₂ <span class="note">feed-forward, then residual add</span><br />
      scores = norm(z) · Eᵀ <span class="note">or its own output matrix, if weight tying is off</span>
    </div>
    <p>
      <b>norm</b> is layer normalization. It shifts and rescales each vector to mean 0 and variance 1,
      then applies a learned scale and shift. Because it comes before attention and before the
      feed-forward network, this is called a pre-norm transformer.
    </p>
    <p>
      The <button class="linklike" onclick={() => view.set("info")}>Info tab</button> explains the
      notation and how the training text was prepared.
    </p>
  </Explain>

  <div class="grid two">
    <div class="card">
      <BudgetPanel
        source={budgetSource}
        budget={budgetName}
        {vocab}
        {coverage}
        corpusLabel={activeCorpusLabel}
        onSource={(s) => (budgetSource = s as BudgetSource)}
        onBudget={(b) => (budgetName = b)}
      />
    </div>
    <div class="card">
      <ModelPanel
        {dModel}
        {nLayers}
        {nHeads}
        {ctx}
        {tied}
        {dropout}
        {nParams}
        vocabRows={vocab?.rows ?? 0}
        onDModel={(v) => (dModel = v)}
        onNLayers={(v) => (nLayers = v)}
        onNHeads={(v) => (nHeads = v)}
        onCtx={(v) => (ctx = v)}
        onTied={(v) => (tied = v)}
        onDropout={(v) => (dropout = v)}
      />
      {#if base}<p class="hint">Changing the words or the size starts a new model. The one you trained is then gone, unless you saved it.</p>{/if}
    </div>
  </div>

  <div class="card">
    <TrainPanel
      {cfg}
      {budgetSource}
      {budgetName}
      corpusText={vacatedText}
      corpusLabel={activeCorpusLabel}
      vocabWords={vacated ? (vocab?.words ?? null) : null}
      baseModel={base?.model ?? null}
      baseVocab={base?.vocab ?? null}
      baseNote={base?.note ?? ""}
      {onTrained}
      onAdoptCorpus={adoptCorpus}
    />
  </div>

  <div class="card">
    <SamplePanel model={activeModel} vocab={activeVocab} {provenance} />
  </div>

  <div class="grid two">
    <div class="card">
      <SpectrumPanel
        embedding={embedSpectrum}
        readout={readoutSpectrum}
        baseline={baselineSpectrum}
        tied={activeModel?.cfg.tied ?? tied}
        {provenance}
        dModel={activeModel?.cfg.dModel ?? dModel}
        vocabRows={activeModel?.cfg.vocabRows ?? 0}
      />
    </div>
    <div class="card">
      <TokenCloud spectrumResult={embedSpectrum} words={activeVocab?.itos ?? []} {provenance} />
    </div>
  </div>

  <div class="card">
    <ForwardPassPanel model={activeModel} vocab={activeVocab} {provenance} />
  </div>

  <div class="card">
    <LexWeightLab
      base={baseModel}
      baseLabel={baseLabelOf(baseProvenance)}
      vocab={activeVocab}
      {edited}
      onEdited={(model, token, note) => (edited = { model, token, note })}
      onRestore={() => (edited = null)}
    />
  </div>

  <div class="card">
    <VacancyPanel
      corpusText={corpus?.text ?? ""}
      {vacatedText}
      map={vacMap}
      params={vacParams}
      {baseVocab}
      {vocab}
      condition={vacCondition}
      revealAfter={vacRevealAfter}
      mint={vacMint}
      refusal={vacRefusal}
      onP={(v) => (vacP = v)}
      onSeed={(v) => (vacSeed = v)}
      onCondition={(c) => (vacCondition = c as VacancyCondition)}
      onRevealAfter={(v) => (vacRevealAfter = v)}
      onProsody={(v) => (vacProsody = v)}
      onMint={(m) => (vacMint = m as MintStrategy)}
    />
  </div>

  <div class="card">
    <ModelFile
      model={activeModel}
      vocab={activeVocab}
      {provenance}
      note={activeNote}
      onLoaded={onLoadedModel}
    />
  </div>
</section>

<style>
  .viz {
    padding: 1.2rem 1.4rem;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    /* 390px: nothing in this tab may push the page sideways. Wide content (the spectrum
       chart, the token cloud, the equations) scrolls inside its own container instead. */
    overflow-x: hidden;
  }
  header h2 {
    margin: 0;
    font-size: 1.35rem;
  }
  .sub {
    margin: 0.2rem 0 0;
    color: var(--text-dim);
    font-size: 0.92rem;
    line-height: 1.6;
    max-width: 62rem;
  }
  .sub b {
    color: var(--text);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    gap: 0.9rem;
    align-items: start;
  }
  .card {
    background: var(--bg-elev-2);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 0.9rem 1rem;
    min-width: 0; /* grid children default to min-content and would refuse to shrink */
  }
  .inline-error {
    display: flex;
    align-items: flex-start;
    gap: 0.7rem;
    flex-wrap: wrap;
    background: color-mix(in srgb, var(--bad) 12%, transparent);
    color: var(--bad);
    border: 1px solid color-mix(in srgb, var(--bad) 30%, transparent);
    border-radius: 10px;
    padding: 0.6rem 0.75rem;
    font-size: 0.92rem;
    line-height: 1.55;
  }
  .inline-error > div {
    flex: 1;
    min-width: 14rem;
  }
  .inline-error .retry {
    background: transparent;
    border: 1px solid color-mix(in srgb, var(--bad) 50%, transparent);
    color: var(--bad);
    border-radius: 8px;
    padding: 0.2rem 0.6rem;
    font-size: 0.88rem;
  }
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
