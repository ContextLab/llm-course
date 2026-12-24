<script lang="ts">
  /**
   * The model's shape, and the parameter count that follows from it.
   *
   * The count is the closed form verified against the source implementation on 7
   * configurations (`config.py::param_count`, mirrored by `lexEngine.paramCount`), not an
   * estimate and not a framework's allocation total. It updates as you move any control,
   * because seeing `|V|·d` dominate at a small `d` is the point of putting the budget and
   * the dimensions on the same screen.
   *
   * `n_heads` is filtered to the divisors of `d_model` (FR-611) rather than accepted and
   * rejected later: every one of D_MODEL_CHOICES is divisible by every one of
   * N_HEAD_CHOICES today, so the filter is a guard against a future choice list, and it
   * disables rather than hides so the constraint stays visible.
   */
  import {
    CTX_CHOICES,
    DEFAULT_CTX,
    DEFAULT_TIED,
    D_MODEL_CHOICES,
    MLP_RATIO,
    N_HEAD_CHOICES,
    N_LAYER_CHOICES,
    SPECIAL_TOKENS,
    dolchSizes,
    paramCount,
  } from "../../lib/lexEngine";
  import Explain from "../../lib/Explain.svelte";
  import SegmentedControl from "../../lib/SegmentedControl.svelte";

  interface Props {
    dModel: number;
    nLayers: number;
    nHeads: number;
    ctx: number;
    tied: boolean;
    dropout: number;
    nParams: number;
    vocabRows: number;
    budgetSize?: number;
    onDModel: (v: number) => void;
    onNLayers: (v: number) => void;
    onNHeads: (v: number) => void;
    onCtx: (v: number) => void;
    onTied: (v: boolean) => void;
    onDropout: (v: number) => void;
  }
  let {
    dModel,
    nLayers,
    nHeads,
    ctx,
    tied,
    dropout,
    nParams,
    vocabRows,
    onDModel,
    onNLayers,
    onNHeads,
    onCtx,
    onTied,
    onDropout,
  }: Props = $props();


  const headChoices = $derived(N_HEAD_CHOICES.filter((h: number) => dModel % h === 0));

  // The three terms of `N = (2 if untied else 1)·V·d + ctx·d + L·(12d² + 13d) + 2d`,
  // shown separately so the budget's share of the model is legible rather than implied.
  const embedParams = $derived((tied ? 1 : 2) * vocabRows * dModel);
  const posParams = $derived(ctx * dModel);
  const blockParams = $derived(nLayers * (12 * dModel * dModel + 13 * dModel));
  const finalNormParams = $derived(2 * dModel);
  const embedShare = $derived(nParams > 0 ? embedParams / nParams : 0);

  const fmt = (n: number) => n.toLocaleString();
  const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

  // ---- the crossover the explainer describes, MEASURED rather than asserted -----------
  //
  // The old sentence read "at d = 16 with the full budget the embedding is the majority of
  // the model". That is true at one layer and false at the tab's default two — the
  // embedding is 42% there — so a reader who followed it literally (move d_model, touch
  // nothing else) was told the opposite of what the bars in front of them showed. These
  // shares are now computed with the same closed form as the live count, at the endpoints
  // named in the prose, so the sentence cannot drift from the arithmetic again.
  const FULL_BUDGET_ROWS =
    Math.max(...Object.values(dolchSizes())) + SPECIAL_TOKENS.length;
  const SMALLEST_D = D_MODEL_CHOICES[0];
  const LARGEST_D = D_MODEL_CHOICES[D_MODEL_CHOICES.length - 1];
  const MOST_LAYERS = N_LAYER_CHOICES[N_LAYER_CHOICES.length - 1];
  /** Embedding share at the full Dolch budget, `d = SMALLEST_D`, `L` layers, defaults otherwise. */
  function fullBudgetEmbedShare(layers: number): number {
    const total = paramCount(FULL_BUDGET_ROWS, SMALLEST_D, layers, DEFAULT_CTX, DEFAULT_TIED);
    return ((DEFAULT_TIED ? 1 : 2) * FULL_BUDGET_ROWS * SMALLEST_D) / total;
  }
  const embedShareOneLayer = fullBudgetEmbedShare(1);
  const blockShareLargest =
    (MOST_LAYERS * (12 * LARGEST_D * LARGEST_D + 13 * LARGEST_D)) /
    paramCount(FULL_BUDGET_ROWS, LARGEST_D, MOST_LAYERS, DEFAULT_CTX, DEFAULT_TIED);
</script>

<div class="panel-body" data-testid="lex-model">
  <h3>2. Choose the size of the model</h3>
  <p class="panel-note">
    A decoder-only transformer, like the ones on the Architecture tab but far smaller. A larger
    model can learn more from the text, and takes longer to train.
  </p>
  <div class="dims">
    <div class="ctl">
      <span class="ctl-label">Numbers per token (d)</span>
      <SegmentedControl testid="lex-dmodel" label="Numbers per token" value={String(dModel)}
        onSelect={(v) => onDModel(Number(v))}
        options={D_MODEL_CHOICES.map((d) => ({ value: String(d), label: String(d) }))} />
    </div>
    <div class="ctl">
      <span class="ctl-label">Layers</span>
      <SegmentedControl testid="lex-layers" label="Layers" value={String(nLayers)}
        onSelect={(v) => onNLayers(Number(v))}
        options={N_LAYER_CHOICES.map((l) => ({ value: String(l), label: String(l) }))} />
    </div>
    <div class="ctl">
      <span class="ctl-label">Attention heads</span>
      <SegmentedControl testid="lex-heads" label="Attention heads" value={String(nHeads)}
        onSelect={(v) => onNHeads(Number(v))}
        options={N_HEAD_CHOICES.map((h) => ({ value: String(h), label: String(h), disabled: !headChoices.includes(h) }))} />
    </div>
    <div class="ctl">
      <span class="ctl-label">Tokens it can look back on</span>
      <SegmentedControl testid="lex-ctx" label="Tokens it can look back on" value={String(ctx)}
        onSelect={(v) => onCtx(Number(v))}
        options={CTX_CHOICES.map((c) => ({ value: String(c), label: String(c) }))} />
    </div>
  </div>
  <div class="row">
    <label class="check">
      <input type="checkbox" data-testid="lex-tied" checked={tied} onchange={(e) => onTied(e.currentTarget.checked)} />
      <span>Use the same matrix to read and to predict tokens (weight tying)</span>
    </label>
    <label class="slider">
      <span class="ctl-label">Dropout: <b>{dropout.toFixed(2)}</b></span>
      <input type="range" min="0" max="0.5" step="0.05" data-testid="lex-dropout" value={dropout}
        oninput={(e) => onDropout(Number(e.currentTarget.value))} />
    </label>
  </div>
  <div class="params" data-testid="lex-params">
    <div class="total">
      <span class="k">Weights in total</span>
      <span class="v">{fmt(nParams)}</span>
    </div>
    <div class="breakdown">
      <div class="term">
        <span class="tk">Token embeddings{tied ? "" : " and output"}</span>
        <span class="tv">{fmt(embedParams)}</span>
        <span class="tb"><span class="fill" style={`width:${(embedShare * 100).toFixed(1)}%`}></span></span>
        <span class="td">{tied ? "" : "2 × "}{fmt(vocabRows)} tokens × {dModel}, {pct(embedShare)} of the model</span>
      </div>
      <div class="term">
        <span class="tk">{nLayers} {nLayers === 1 ? "layer" : "layers"}</span>
        <span class="tv">{fmt(blockParams)}</span>
        <span class="tb"><span class="fill dim" style={`width:${nParams ? ((blockParams / nParams) * 100).toFixed(1) : 0}%`}></span></span>
        <span class="td">{nLayers} × (12 × {dModel}² + 13 × {dModel})</span>
      </div>
      <div class="term">
        <span class="tk">Positions and last norm</span>
        <span class="tv">{fmt(posParams + finalNormParams)}</span>
        <span class="tb"><span class="fill dim" style={`width:${nParams ? (((posParams + finalNormParams) / nParams) * 100).toFixed(1) : 0}%`}></span></span>
        <span class="td">{ctx} positions × {dModel}, plus 2 × {dModel}</span>
      </div>
    </div>
  </div>
  <Explain title="Where the weights are" hint="count them yourself" testid="lex-explain-params">
    <p>With V tokens, d numbers per token and L layers:</p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="eq" role="group" aria-label="number of weights" tabindex="0">
      weights = {tied ? "" : "2 × "}V × d + {ctx} × d + L × (12d² + 13d) + 2d
    </div>
    <p>Each layer's 12d² + 13d is the sum of:</p>
    <ul>
      <li>queries, keys and values: 3d² + 3d</li>
      <li>the attention output: d² + d</li>
      <li>the feed-forward network, which widens to {MLP_RATIO}d and back: 8d² + 5d</li>
      <li>two layer norms, with a scale and a shift each: 4d</li>
    </ul>
    <p>
      The layers grow with d², and the embeddings only with d. With the full list of
      {FULL_BUDGET_ROWS - SPECIAL_TOKENS.length} words, d = {SMALLEST_D} and one layer, the
      embeddings are {pct(embedShareOneLayer)} of the weights. With d = {LARGEST_D} and
      {MOST_LAYERS} layers, the layers are {pct(blockShareLargest)}.
    </p>
    <p>
      <b>Weight tying</b> uses one matrix both to turn tokens into vectors and to score the next
      token. <b>Dropout</b> sets random values to zero during training, so the model cannot rely on
      any one of them. At 0 it is off, and the same settings give the same model each time.
    </p>
  </Explain>
</div>

<style>
  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-width: 0;
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
  }
  .dims {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
    gap: 0.5rem 0.8rem;
  }
  .ctl {
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
    min-width: 0;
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
  }
  .row {
    display: flex;
    align-items: flex-end;
    gap: 1rem;
    flex-wrap: wrap;
  }
  .check {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.92rem;
    color: var(--text);
  }
  .check input {
    accent-color: var(--accent);
  }
  .slider {
    display: flex;
    flex-direction: column;
    gap: 0.22rem;
    min-width: 150px;
    flex: 1;
  }
  .params {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 0.6rem 0.7rem;
  }
  .total {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.6rem;
  }
  .total .k {
    font-size: 0.82rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--text-dim);
    font-weight: 600;
  }
  .total .v {
    font-family: var(--mono);
    font-size: 1.25rem;
    font-variant-numeric: tabular-nums;
    background: var(--accent-grad);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .breakdown {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .term {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.1rem 0.6rem;
    align-items: baseline;
  }
  .term .tk {
    font-size: 0.88rem;
    color: var(--text);
  }
  .term .tv {
    font-family: var(--mono);
    font-size: 0.88rem;
    color: var(--text-dim);
    font-variant-numeric: tabular-nums;
  }
  .term .tb {
    grid-column: 1 / -1;
    height: 4px;
    border-radius: 999px;
    background: var(--bg-elev-2);
    overflow: hidden;
  }
  .term .fill {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: var(--accent-grad);
    transition: width 0.25s ease;
  }
  .term .fill.dim {
    background: var(--border);
  }
  .term .td {
    grid-column: 1 / -1;
    font-size: 0.82rem;
    color: var(--text-dim);
    font-family: var(--mono);
  }
  .panel-body :global(.eq b),
  .panel-body :global(.tiny) {
    font-size: 0.92rem;
  }
</style>
