<script lang="ts">
  /**
   * US-8 — keep it. Save the active model to a file, and load one back.
   *
   * A model trained here lives in this tab and nowhere else: there is no account, no
   * server-side checkpoint, and the content-hash token that identifies an edited weight
   * set means nothing to any other browser. Closing the page ends the model. A
   * `.llmlex.json` bundle is the portable form.
   *
   * The file carries the weights AND the whole vocabulary, because in this model the
   * vocabulary IS the budget: token id 17 is a different word in every model on this page.
   * It carries three digests — the backend's joint `model_token`, a `weights_token` over
   * the weights alone, and `vocab_sha256` over the word list — and ALL THREE are mandatory
   * on load. A file missing any of them is refused rather than loaded leniently, which is
   * the specific hole feature 004 shipped in the Geometry Lab: a missing digest was read
   * as "nothing to check", so tampered weights loaded cleanly the moment you deleted the
   * field instead of editing it.
   *
   * This is ONE format, not a browser dialect: it is the payload of `GET|POST
   * /api/lex/model` in `specs/006-lexicon-lab-tiny/contracts/api-lex.md`, with the
   * Python model's tensor names on the wire, so a file saved here loads into the full
   * stack and back. The format and every check live in `lib/lexEngine/bundle.ts`, tested
   * by `tests/unit/lexBundle.test.ts` — including the deletion attack, and including a
   * `model_token` pinned against one the real Python produced.
   */
  import {
    LEX_BUNDLE_SUFFIX,
    LexModel,
    LexVocab,
    exportLexBundle,
    importLexBundle,
    type BudgetSource,
  } from "../../lib/lexEngine";
  import { errorText } from "../../lib/errorText";
  import {
    isEdited,
    provenanceFromMetrics,
    trainedFlagOf,
    type Provenance,
  } from "./provenance";

  interface Props {
    /** The model currently driving the page — trained, edited, or the random init. */
    model: LexModel | null;
    vocab: LexVocab | null;
    /**
     * What these weights are. Saving is allowed in every state — but the file's own
     * `metrics` block and the note beside the button must say WHICH one, or a
     * `.llmlex.json` full of hand-edited weights arrives somewhere else labelled "trained".
     */
    provenance: Provenance;
    /** Provenance line for the active model, written into the file. */
    note: string;
    /**
     * A loaded model, and WHAT THE FILE SAYS IT IS. The provenance travels with the
     * weights: dropping it here is red-team finding F1 — every file loaded cleanly as
     * "trained", including one whose own `metrics` recorded `"trained": false`, and the
     * whole page's prose followed the wrong answer with a green checkmark beside it.
     */
    onLoaded: (
      model: LexModel,
      vocab: LexVocab,
      note: string,
      provenance: Provenance,
    ) => void;
  }
  let { model, vocab, provenance, note, onLoaded }: Props = $props();

  /** What the file says about itself when the tab has no note of its own to carry. */
  const DEFAULT_NOTES: Record<Provenance, string> = {
    trained: "trained on the Lexicon tab",
    untrained: "untrained random initialization",
    unrecorded: "loaded from a file that does not record whether it was ever trained",
    "edited-trained": "trained on the Lexicon tab, then hand-edited",
    "edited-untrained": "untrained random initialization, hand-edited",
    "edited-unrecorded":
      "loaded from a file that does not record whether it was ever trained, then hand-edited",
  };

  /** How the load line names what the file claimed about itself. */
  const LOADED_AS: Record<Provenance, string> = {
    trained: "a trained model",
    untrained: "an untrained random initialization",
    unrecorded: "weights it does not describe",
    "edited-trained": "a trained model with hand-edited weights",
    "edited-untrained": "a random initialization with hand-edited weights",
    "edited-unrecorded": "hand-edited weights it does not otherwise describe",
  };

  let fileInput: HTMLInputElement | undefined = $state();
  let error = $state("");
  let ok = $state("");
  /** What the last loaded file CLAIMED its weights are, attributed as a claim. */
  let claimed = $state("");

  const ready = $derived(model !== null && vocab !== null && vocab.rows === model.cfg.vocabRows);

  /** The loader's refusals name hashes and fields; a reader needs to know what to do. */
  function plainFileError(e: unknown): string {
    const message = errorText(e);
    if (/format|JSON object|missing/i.test(message)) return "This is not a complete model file saved from this tab, so it was not loaded.";
    if (/hash|sha256|token|corrupt|match/i.test(message)) {
      return "This model file is damaged or was changed after it was saved, so it was not loaded.";
    }
    return message;
  }

  function save(): void {
    error = "";
    ok = "";
    claimed = "";
    if (!model || !vocab) return;
    try {
      const bundle = exportLexBundle({
        config: model.cfg,
        weights: model.weights,
        vocabWords: vocab.words,
        budgetSource: vocab.source,
        budgetName: vocab.budgetName,
        // `metrics` is the contract's free provenance block, outside every digest — so
        // what it says is a claim by whoever wrote the file, and the loader below treats
        // it as one. It is written here because a file that says nothing about its own
        // weights leaves the next reader with no way to find out at all.
        metrics: {
          // The state ALWAYS leads, and the tab's own note (a training summary, or the
          // edit that was applied) follows it — "embed scaled by 0.5" alone would not tell
          // a later reader whether anything had ever been trained.
          note: note ? `${DEFAULT_NOTES[provenance]} · ${note}` : DEFAULT_NOTES[provenance],
          // `trained` describes where the weights CAME FROM; `edited` says whether they
          // are still what training produced. One flag could not tell those apart, and a
          // reader downstream would have to guess.
          provenance,
          // `null`, not `false`, when the active weights themselves came from a file that
          // did not say: this tab is not in a position to assert they were never trained.
          trained: trainedFlagOf(provenance),
          edited: isEdited(provenance),
        },
      });
      const name = `lexicon-${vocab.source}-${vocab.budgetName}-${bundle.model_token.slice(0, 8)}${LEX_BUNDLE_SUFFIX}`;
      const url = URL.createObjectURL(new Blob([JSON.stringify(bundle)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      ok = `Saved ${name}.`;
    } catch (e) {
      error = plainFileError(e);
    }
  }

  async function load(event: Event): Promise<void> {
    error = "";
    ok = "";
    claimed = "";
    const input = event.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = ""; // so re-picking the same file fires change again
    if (!f) return;
    try {
      const parsed: unknown = JSON.parse(await f.text());
      const loaded = importLexBundle(parsed); // throws on ANY integrity failure
      const nextVocab = new LexVocab(
        loaded.vocabWords,
        loaded.budgetSource as BudgetSource,
        loaded.budgetName,
      );
      const nextModel = new LexModel(loaded.config, loaded.weights);
      const carried = typeof loaded.metrics.note === "string" ? loaded.metrics.note : "";
      // The file's own account of its weights, carried into the tab instead of discarded.
      // A file that records nothing usable lands on `unrecorded` — never on "trained",
      // which is what every load used to become.
      const claim = provenanceFromMetrics(loaded.metrics);
      onLoaded(
        nextModel,
        nextVocab,
        carried ? `loaded from ${f.name} · ${carried}` : `loaded from ${f.name}`,
        claim.provenance,
      );
      // Two sentences, because they rest on different evidence and a reader has to be able
      // to tell them apart. The digests are recomputed HERE, from the file's own bytes, so
      // "verified" is earned. What the weights ARE is only ever the file's word: `metrics`
      // is outside all three digests, and nothing in this browser can check it.
      ok =
        `Loaded ${f.name}, with ${nextVocab.budgetSize} words. ` +
        "The weights and the word list are verified: they are the ones that were saved.";
      claimed = claim.declared
        ? `The file says it holds ${LOADED_AS[claim.provenance]}. That is the file's own label ` +
          "(in its `metrics` section), and the page cannot check it."
        : "The file does not record whether these weights were ever trained, so this page " +
          "cannot say either.";
    } catch (e) {
      error = e instanceof SyntaxError ? `${f.name} is not a model file saved from this tab.` : plainFileError(e);
    }
  }
</script>

<div class="panel-body" data-testid="lex-model-file">
  <h3>Save or load a model</h3>
  <p class="panel-note">
    The model is lost when you reload or close the page. Save it to a file to keep it, or
    load a file you saved before. The file holds the weights and the word list.
  </p>
  <div class="io-row">
    <button data-testid="lex-save-model" disabled={!ready} onclick={save}>Save model</button>
    <button data-testid="lex-load-model" onclick={() => fileInput?.click()}>Load model</button>
    <input
      bind:this={fileInput}
      type="file"
      accept=".json,application/json"
      class="hidden-file"
      tabindex="-1"
      aria-label="Model file to load"
      data-testid="lex-load-model-input"
      onchange={(e) => void load(e)}
    />
  </div>
  {#if provenance === "unrecorded" || provenance === "edited-unrecorded"}
    <p class="hint" data-testid="lex-save-unrecorded">
      The model in use came from a file that does not record whether it was trained. A saved copy
      will say the same.
    </p>
  {:else if provenance === "untrained" || provenance === "edited-untrained"}
    <p class="hint" data-testid="lex-save-untrained">
      Nothing has been trained yet, so you would save random weights.
    </p>
  {:else if provenance === "edited-trained"}
    <p class="hint" data-testid="lex-save-edited">
      You would save the model with your hand-edited weights. To save the trained model, undo the edits first.
    </p>
  {/if}
  {#if error}<div class="err" data-testid="lex-file-error" role="alert">{error}</div>{/if}
  {#if ok}<div class="ok" data-testid="lex-file-ok" role="status">{ok}</div>{/if}
  {#if claimed}<div class="claim" data-testid="lex-file-claim">{claimed}</div>{/if}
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
    margin: 0;
    font-size: 0.88rem;
    color: var(--text-dim);
    line-height: 1.45;
  }
  .panel-note {
    margin: 0.1rem 0 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--text-dim);
  }
  .io-row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .io-row button {
    padding: 0.35rem 0.8rem;
    font-size: 0.92rem;
  }
  .io-row button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .hidden-file {
    display: none;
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
  .claim {
    border: 1px dashed var(--border);
    border-radius: 9px;
    padding: 0.45rem 0.6rem;
    font-size: 0.88rem;
    line-height: 1.5;
    color: var(--text-dim);
  }
  .ok {
    background: color-mix(in srgb, var(--good) 8%, transparent);
    color: var(--good);
    border: 1px solid color-mix(in srgb, var(--good) 28%, transparent);
    border-radius: 9px;
    padding: 0.45rem 0.6rem;
    font-size: 0.92rem;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
</style>
