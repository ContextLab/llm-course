<script lang="ts">
  import { get } from "svelte/store";
  import { archModelId } from "../../lib/explorerStores";
  import { client, type ArchVacancyScoreResult } from "../../lib/dataClient";
  import { MODEL_FACTS, downloadSize, plainError } from "./archShared";
  import { formCostsLessThanContent, formSharePercent, num } from "./vacancyVerdict";
  import Explain from "../../lib/Explain.svelte";
  import Notice from "../../lib/Notice.svelte";
  import RuntimeStatus from "../../lib/RuntimeStatus.svelte";
  import { view } from "../../lib/stores";
  import { VACANCY_FP32_REFERENCE as REF } from "../../lib/staticClient/arch";

  /**
   * How much worse a model predicts the small grammar words of a text when its content
   * words are replaced: by other real words, or by made-up ones.
   *
   *     loss(real-word swap) - loss(original)       = the cost of the wrong content
   *     loss(made-up words)  - loss(real-word swap) = the cost of the unknown form
   *
   * The model here has its weights rounded to 8 bits. That rounding is known to disturb
   * the second difference too much, so the page shows it only from a run at full
   * precision (REF), and the other two with the size of the possible error. The rules
   * for that are in lib/staticClient/arch.ts.
   */

  /** With fewer words than this there cannot be the 700 scored tokens that a run needs. */
  const MIN_WORDS = 700;

  let passage = $state("");
  let useDefaults = $state(true);
  let p = $state(1);
  let seed = $state(0);
  let busy = $state(false);
  let ready = $state(false);
  let error = $state("");
  let result = $state<ArchVacancyScoreResult | null>(null);
  let forModel = "";
  let elapsed = $state(0);
  let timer: ReturnType<typeof setInterval> | null = null;

  // A result belongs to the model it was measured on. Dropping it on a model change is
  // not tidiness: leaving it on screen would attribute one model's numbers to another.
  $effect(() => {
    const m = $archModelId;
    if (result && forModel !== m) {
      result = null;
      error = "";
    }
  });

  const int = (v: number): string => v.toLocaleString();

  const NAMES: Record<string, string> = {
    english: "Original",
    swap: "Real words swapped",
    nonce: "Made-up words",
  };
  const byId = (id: string) => result?.differences.find((d) => d.id === id) ?? null;
  const wrongContent = $derived(byId("wrong_content"));
  const total = $derived(byId("total"));
  const identity = $derived(wrongContent?.identity === true);

  const words = $derived(passage.trim() ? passage.trim().split(/\s+/).length : 0);
  const tooShort = $derived(!useDefaults && words < MIN_WORDS);

  // The full-precision run, through the same checks as a live one.
  const refDiff = (id: string, nats: number) =>
    ({ id, nats, se: 0, nPairs: REF.pairedPreserved }) as Parameters<typeof formSharePercent>[0];
  const refShare = formSharePercent(refDiff("unknown_form", REF.unknownForm), refDiff("total", REF.total));
  const refLess = formCostsLessThanContent(
    refDiff("unknown_form", REF.unknownForm),
    refDiff("wrong_content", REF.wrongContent),
  );

  function plain(e: unknown): string {
    const msg = plainError(e);
    if (/^Pooled over/.test(msg)) {
      return "Your text is too short for a reliable result. It needs about 1,300 words, so that at least 700 tokens can be compared.";
    }
    if (/dtype/.test(msg)) return "Your browser loaded a version of the model whose rounding error is not known, so no result is shown.";
    if (/ASCII letters|na.vely/.test(msg)) {
      return "Your text has words with accents or other letters that this experiment cannot split. Use plain English text.";
    }
    return msg;
  }

  let seq = 0;
  async function score(): Promise<void> {
    const my = ++seq;
    const m = get(archModelId);
    busy = true;
    error = "";
    elapsed = 0;
    const started = Date.now();
    timer = setInterval(() => (elapsed = (Date.now() - started) / 1000), 100);
    try {
      const body = useDefaults ? {} : { passage };
      const r = await client.archVacancyScore({
        model_id: m,
        p,
        seed,
        ...body,
      });
      if (my !== seq) return;
      forModel = m;
      result = r;
    } catch (e) {
      if (my !== seq) return;
      result = null;
      error = plain(e);
    } finally {
      if (my === seq) busy = false;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }
  }
</script>

<section class="panel vac" data-testid="arch-vacancy" aria-labelledby="vac-h">
  <h2 id="vac-h">Experiment: how much do the content words matter?</h2>
  <p>
    Take a text and replace every content word, but keep the grammar words (the, and, did) in
    place. How much worse does the model predict those grammar words? The experiment compares
    three versions of the same text:
  </p>
  <ul>
    <li><b>Original</b>: the cat sat on the mat</li>
    <li><b>Real words swapped</b>: each content word becomes another word of the same text, with a similar ending and frequency.</li>
    <li><b>Made-up words</b>: each content word becomes an invented one, such as “the dax nibbed on the wug”.</li>
  </ul>
  <p>
    The model reads each version once. The <b>loss</b> of a token says how surprised the model was
    by it, and only the grammar words count. The result is how much the loss rises, in
    <b>nats</b>: a rise of 0.69 nats means that the model gave the right token half the probability.
  </p>

  <div class="controls">
    <fieldset>
      <legend>Text</legend>
      <label><input type="radio" name="vac-text" value={true} bind:group={useDefaults} data-testid="arch-vac-defaults" /> Six excerpts from <i>The Real Mother Goose</i> (about 1,500 words)</label>
      <label><input type="radio" name="vac-text" value={false} bind:group={useDefaults} data-testid="arch-vac-own" /> My own text (about 1,300 words or more)</label>
    </fieldset>
    <label class="control">
      <span><b>Replace</b></span>
      <select bind:value={p} data-testid="arch-vac-p">
        <option value={1}>all content words</option>
        <option value={0}>nothing (a check: every difference must be 0)</option>
      </select>
    </label>
    <label class="control num">
      <span><b>Random seed</b></span>
      <input
        type="number"
        step="1"
        min="0"
        max="9999"
        data-testid="arch-vac-seed"
        value={seed}
        onchange={(e) => {
          const v = Math.trunc(Number(e.currentTarget.value));
          seed = Number.isFinite(v) ? Math.max(0, Math.min(9999, v)) : 0;
          e.currentTarget.value = String(seed);
        }}
      />
    </label>
  </div>
  {#if !useDefaults}
    <label class="control">
      <span><b>Your text</b> ({words.toLocaleString("en-US")} words)</span>
      <textarea
        rows="6"
        spellcheck="false"
        data-testid="arch-vac-passage"
        placeholder="Paste about 1,300 words of plain English"
        bind:value={passage}
      ></textarea>
    </label>
  {/if}
  <div class="go">
    <button data-testid="arch-vac-run" disabled={busy || tooShort} onclick={score}>
      {busy
        ? `Computing, ${elapsed.toFixed(0)} s`
        : ready
          ? "Run the experiment"
          : `Download the model (${downloadSize($archModelId)}) and run`}
    </button>
    <RuntimeStatus bind:ready {busy} />
  </div>
  {#if tooShort}
    <p class="small">Paste at least {MIN_WORDS} words. Shorter texts give results that are mostly noise.</p>
  {:else}
    <p class="small">
      The model reads 18 texts, which takes from about 20 seconds to a few minutes. If you have used
      this model in the chat, there is nothing to download again.
    </p>
  {/if}

  {#if error}
    <div class="err" role="alert" data-testid="arch-vac-error">{error}</div>
  {/if}

  {#if result && wrongContent && total}
    <div class="results" data-testid="arch-vac-result">
      <h3>Result for {MODEL_FACTS[result.model_id]?.name ?? result.model_id}</h3>
      {#if identity}
        <p data-testid="arch-vac-verdict">
          Every difference is exactly 0, because the three versions are the same text.
          {result.p === 0
            ? "That is what the check is for: it shows that the experiment adds nothing of its own."
            : "Your text has no content words that could be replaced."}
        </p>
      {:else}
        <table data-testid="arch-vac-headline">
          <thead>
            <tr><th scope="col">Comparison</th><th scope="col">Loss rises by</th></tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Real words swapped, compared with the original</th>
              <td data-testid="arch-vac-wrong_content"><b>{num(wrongContent.nats, 2)}</b> ± {num(wrongContent.se, 2)} nats</td>
            </tr>
            <tr>
              <th scope="row">Made-up words, compared with the original</th>
              <td data-testid="arch-vac-total"><b>{num(total.nats, 2)}</b> ± {num(total.se, 2)} nats</td>
            </tr>
          </tbody>
        </table>
        <p class="small" data-testid="arch-vac-quantization-note">
          ± is the standard error over {wrongContent.nPairs.toLocaleString("en-US")} tokens. On top of
          that, the weights are rounded to 8 bits to keep the download small. This can shift each
          number by up to about {wrongContent.quantizationUncertaintyNats} nats. That margin comes from earlier
          tests on an older version of these texts, so treat it as a rough guide.
        </p>
        <Notice
          testid="arch-vac-refused-unknown_form"
          message="Do not subtract the two rows to find the cost of a made-up word. That difference is small, and the rounding error is about as large as the difference itself."
        />
        <p>
          At full precision, the original project measured GPT-2 on the same six excerpts: swapped
          real words cost <b>{REF.wrongContent.toFixed(2)}</b> nats, and made-up words cost
          <b>{REF.unknownForm.toFixed(2)}</b> ± {REF.unknownFormSe.toFixed(2)} nats more, which is {refShare} of the
          total.{#if refLess}
            So most of the damage came from the wrong content, and less from the unknown words.{/if}
        </p>
      {/if}

      <h3>How the text breaks into tokens</h3>
      <table data-testid="arch-vac-table">
        <thead>
          <tr><th scope="col">Version</th><th scope="col">Tokens</th><th scope="col">Grammar-word tokens compared</th></tr>
        </thead>
        <tbody>
          {#each result.variants as v (v.id)}
            <tr data-testid={`arch-vac-row-${v.id}`}>
              <th scope="row">{NAMES[v.id] ?? v.id}</th>
              <td>{v.pooled.nTokens.toLocaleString("en-US")}</td>
              <td>{v.pooled.nPreservedTokens.toLocaleString("en-US")}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="small">
        Made-up words are not in the vocabulary, so they break into more pieces. Some of their cost
        comes from this longer, stranger text and not from the unknown words themselves.
      </p>

      <h3>The start of each version</h3>
      <div class="previews">
        {#each result.variants as v (v.id)}
          <figure data-testid={`arch-vac-preview-${v.id}`}>
            <figcaption>{NAMES[v.id] ?? v.id}</figcaption>
            <pre>{v.preview}</pre>
          </figure>
        {/each}
      </div>
    </div>
  {/if}

  <Explain title="Why the grammar words, and what a small model shows" testid="arch-vac-explain">
    <p>
      The grammar words are the same in all three versions, so the same tokens can be compared one
      by one. Any difference comes from the words around them.
    </p>
    <p>
      The Lexicon tab does the matching experiment with a tiny model trained from nothing on the
      changed text. To that model, a word is only a number in a list. If every “cat” becomes “dax”,
      nothing changes for it, and the loss is exactly the same. The models on this tab learned from
      real text what the words mean, so for them the change matters. The
      <button class="linklike" onclick={() => view.set("info")}>Info tab</button> says more.
    </p>
  </Explain>
</section>

<style>
  .vac { padding: var(--spacing-lg); display: flex; flex-direction: column; gap: var(--spacing-md); }
  h2 { font-size: 1.5rem; }
  h3 { font-size: 1.1rem; }
  p { margin: 0; max-width: 800px; }
  b { color: var(--text); }
  ul { padding-left: 1.3rem; max-width: 800px; color: var(--text-dim); }
  .small { font-size: 0.9rem; color: var(--text-dim); }
  .controls { display: flex; flex-wrap: wrap; gap: var(--spacing-md) var(--spacing-xl); }
  fieldset { border: none; display: flex; flex-direction: column; gap: 0.3rem; min-width: 0; }
  legend { font-weight: 600; }
  .num { width: 8rem; }
  .go { display: flex; align-items: center; flex-wrap: wrap; gap: var(--spacing-md); }
  .err { color: var(--bad); max-width: 800px; }
  .results { display: flex; flex-direction: column; gap: var(--spacing-md); padding-top: var(--spacing-md); border-top: 1px solid var(--border); }
  table { border-collapse: collapse; max-width: 800px; }
  th, td { text-align: left; padding: 0.45rem 1.2rem 0.45rem 0; border-bottom: 1px solid var(--border); font-weight: 400; color: var(--text); }
  thead th { color: var(--text-dim); font-size: 0.9rem; }
  td { font-variant-numeric: tabular-nums; }
  .previews { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--spacing-md); }
  figcaption { font-weight: 600; margin-bottom: 0.3rem; }
  pre { margin: 0; background: var(--bg); white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.85rem; max-height: 16rem; overflow-y: auto; }
  .linklike { background: none; border: none; padding: 0; font: inherit; color: var(--link); text-decoration: underline; }
  @media (max-width: 760px) {
    .vac { padding: var(--spacing-md); }
    .previews { grid-template-columns: 1fr; }
  }
</style>
