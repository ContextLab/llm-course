<script lang="ts">
  /**
   * The vacancy transform, live on the corpus this tab trains on (feature 007, ui.md §1).
   *
   * What it is for: a word can carry meaning two ways. Its FORM can be known — you have
   * seen `crow` before and something about the string is already yours — or its meaning
   * can be entirely FIELD, fixed by the company it keeps. This panel manufactures the
   * second condition on demand: closed-class scaffolding, inflection, punctuation and
   * line structure survive byte for byte, while a controlled fraction `p` of open-class
   * STEMS is replaced by phonotactically legal nonce forms carrying the stem's syllable
   * count and stress.
   *
   * Everything below is computed here, in this browser, by `lib/lexEngine/vacancy.ts` —
   * the TypeScript half of `specs/007-vacancy-transform-field/architecture.md`, which the
   * Python backend implements too. No number in the prose is retyped: every one of them
   * is read out of `vacancyStats` or out of a source constant, so changing the constant
   * changes the sentence.
   *
   * THREE THINGS THIS PANEL HAS TO MAKE VISIBLE, and how:
   *
   *   * NESTING and STABILITY (FR-711) — the ribbon, not the prose. `u(stem)` is a hash of
   *     `(seed, stem)` alone, so `{vacated at p} ⊆ {vacated at p'}` for `p < p'`; and the
   *     map is built ONCE over the whole type set in canonical order, so a stem's nonce is
   *     the same string at every `p` where it is vacated. The ribbon shows both by showing
   *     the same eligible stems at five values of `p` side by side.
   *   * THE INVARIANCE THEOREM (FR-714) — as a live computation in two tiers. The instant
   *     tier compares the two token id streams element for element on every control
   *     change; the on-demand tier really trains twice and subtracts the loss curves. In
   *     a condition that breaks the theorem both tiers show the real, broken result. There
   *     is no hard-coded tick anywhere in this file.
   *   * THAT THE NULL IS THE FINDING (§1.6) — an exact zero drawn as a flat line looks
   *     like a broken chart. It is stated as the result it is, in words, next to the
   *     measurement.
   *   * WHAT THE ENGINE REFUSES, AND WHY (§5.2a) — `mint = "swap"` draws its replacements
   *     from the domain, so it is injective only at `p ∈ {0, 1}`; at an intermediate `p`
   *     the mapped vocabulary is refused with a typed error. That error is rendered here
   *     VERBATIM and nothing is computed in its place: the `p` slider is never clamped,
   *     no fallback to `nonce` is performed, and the injectivity counter beside the mint
   *     control reports the collisions as a measured number at the current `p` — so the
   *     reader sees the theorem rather than a control that quietly disagrees with them.
   *
   * PROSODY HONESTY (FR-712 / SC-708): the stress table is rule-seeded and unverified, so
   * no prosody statistic is ever rendered without the three-way stress split beside it and
   * the sentence saying what fraction of this corpus's tokens the hand table actually
   * covers — itself a measured number, `stressFromTable*`.
   *
   * The type counts shown are `corpusTypes*`, never `domainTypes*` (contract §10): the
   * domain adds budget words that never appear in the text, and counting words the reader
   * cannot see inflates the vacancy rate they are being shown.
   */
  import { onDestroy } from "svelte";

  import {
    LexVocab,
    UNK_ID,
    WORD_RE,
    hasWord,
    splitLines,
    tokenStream,
    tokenize,
    trainInWorker,
  } from "../../lib/lexEngine";
  import {
    FUNCTION_WORDS,
    STRESS_TABLE,
    SUFFIXES,
    effectiveKeepSet,
    isVacatable,
    stemAndSuffix,
    transformWord,
    vacancyStats,
    vacancyU,
    type VacancyMap,
    type VacancyParams,
  } from "../../lib/lexEngine/vacancy";
  import { errorText } from "../../lib/errorText";
  import Explain from "../../lib/Explain.svelte";
  import SegmentedControl from "../../lib/SegmentedControl.svelte";
  import Progress from "../../lib/Progress.svelte";
  import { registerWork, releaseWork, view } from "../../lib/stores";

  /**
   * The largest seed this control accepts — and the largest either stack can carry without
   * changing it.
   *
   * `u(stem, seed)` is `sha256(`${seed}:${stem}`)`, so the seed reaches the digest as
   * DIGITS. JavaScript has one numeric type, so every integer above 2⁵³−1 is stored as the
   * nearest representable double and stringifies as that instead: `9007199254740993`
   * becomes `9007199254740992`, a different string, a different digest, a different map —
   * while Python, whose ints are arbitrary precision, hashes the digits that were actually
   * sent. Two stacks, one seed, two corpora, no error on either side.
   *
   * The box used to declare `max="9999"` and accept anything, silently substituting the
   * rounded double for what was typed. A control must not accept a value it will not use:
   * the declared range and the accepted range are the same number here, and anything
   * outside it is refused visibly rather than rewritten.
   */
  const MAX_SEED = Number.MAX_SAFE_INTEGER;

  /**
   * What the seed box does with what was typed: a seed to apply, or a sentence saying why
   * nothing was applied. Never a third thing — in particular, never a *different* seed.
   */
  function parseSeed(raw: string): { seed: number } | { error: string } {
    const text = raw.trim();
    if (text === "") {
      return { error: `The seed is empty, so seed ${params.seed} is still in use.` };
    }
    // Digits only, deliberately: `Number()` accepts "1e3", " 12 ", "0x10" and "3.0" and
    // turns each into an integer that is not what the reader typed.
    if (!/^\d+$/.test(text)) {
      return {
        error:
          `A seed is a whole number from 0 to ${MAX_SEED.toLocaleString("en-US")}. ` +
          `${JSON.stringify(raw)} is not one, so seed ${params.seed} is still in use.`,
      };
    }
    // Compared as an integer, not as a double: `Number("9007199254740993") <= MAX_SEED` is
    // TRUE, because the parse has already rounded it down to the bound.
    if (BigInt(text) > BigInt(MAX_SEED)) {
      return {
        error:
          `The largest seed is ${MAX_SEED.toLocaleString("en-US")}, so ` +
          `seed ${params.seed} is still in use.`,
      };
    }
    return { seed: Number(text) };
  }

  /** Why the last thing typed into the seed box was not applied, or `""`. */
  let seedError = $state("");

  /** The ceiling the `reveal first` box declares, and the one it actually enforces. */
  const MAX_REVEAL = 99;

  /**
   * What the `reveal first` box does with what was typed — the seed box's rule, applied to
   * the other number on this panel.
   *
   * This one read `Math.trunc(Number(value))` and then `Math.max(1, v)`, which is three
   * silent rewrites in one line: `2.5` became 2, `1e3` became 1000 with `max="99"` on the
   * element, and 0 — or anything the number input sanitizes to the empty string — became
   * 1 and ran a transform nobody asked for. `reveal_after` is a boundary in the vacancy
   * map, so a substituted value produces a different corpus, a different digest and a
   * different loss curve, with the box still showing what was typed.
   */
  function parseRevealAfter(raw: string): { value: number } | { error: string } {
    const text = raw.trim();
    if (text === "") {
      return { error: `The number is empty, so the first ${revealAfter} are still shown.` };
    }
    // Digits only, for the reason `parseSeed` gives: `Number()` reads "1e3", " 12 ",
    // "0x10", "+2" and "3.0" and turns each into a number that is not what was typed.
    if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > MAX_REVEAL) {
      return {
        error:
          `This takes a whole number from 1 to ${MAX_REVEAL}. ${JSON.stringify(raw)} ` +
          `is not one, so the first ${revealAfter} are still shown.`,
      };
    }
    return { value: Number(text) };
  }

  /** Why the last thing typed into the reveal box was not applied, or `""`. */
  let revealError = $state("");

  interface Props {
    /** The untransformed corpus — the `p = 0` reference for every comparison here. */
    corpusText: string;
    /** `vacateText(corpusText, map, params)`, computed by the tab (it also trains on it). */
    vacatedText: string;
    /** The `p`-independent nonce assignment. Null only before the corpus has loaded. */
    map: VacancyMap | null;
    params: VacancyParams;
    /** `V` — the budget resolved against the untransformed corpus. */
    baseVocab: LexVocab | null;
    /** `V_p` — mapped in the mapped condition, rebuilt from the vacated corpus otherwise. */
    vocab: LexVocab | null;
    /** "consistent" | "inconsistent" | "reveal" — `params` encodes it, this names it. */
    condition: string;
    /** Kept even while the condition is not `reveal`, so the input does not lose its value. */
    revealAfter: number;
    /** "nonce" | "swap" (contract §8.3). */
    mint: string;
    /**
     * The engine's own sentence for a configuration it declines, or `""`. The tab does not
     * paraphrase it and does not compute anything in its place — see the refusal card below,
     * and `LexiconLab`'s `vocabResult` for why substituting a rebuilt budget would be worse
     * than showing nothing.
     */
    refusal: string;
    onP: (v: number) => void;
    onSeed: (v: number) => void;
    onCondition: (v: string) => void;
    onRevealAfter: (v: number) => void;
    onProsody: (v: boolean) => void;
    onMint: (v: string) => void;
  }
  let {
    corpusText,
    vacatedText,
    map,
    params,
    baseVocab,
    vocab,
    condition,
    revealAfter,
    mint,
    refusal,
    onP,
    onSeed,
    onCondition,
    onRevealAfter,
    onProsody,
    onMint,
  }: Props = $props();

  const CONDITIONS = [
    { id: "consistent", label: "The same each time", hint: "A word is always replaced by the same new word." },
    { id: "inconsistent", label: "Different each time", hint: "A word gets a new made-up replacement every time it appears." },
    { id: "reveal", label: "Real at first", hint: "The first few times a word appears it stays as it is. After that it is replaced." },
  ];
  const MINTS = [
    { id: "nonce", label: "Made-up words", hint: "Such as frobe or dax. Endings like -s and -ing stay." },
    { id: "swap", label: "Real words, swapped", hint: "Each word becomes another word of the text, with a similar ending and frequency." },
  ];


  // ---- statistics (contract §10) -------------------------------------------------------

  const keep = $derived(effectiveKeepSet(params.keep));
  const stats = $derived.by(() =>
    map && corpusText.length > 0 ? vacancyStats(corpusText, vacatedText, map, params) : null,
  );
  /** The mapped condition — the only one in which §7.3's theorem is claimed to hold. */
  const mapped = $derived(params.consistent && params.revealAfter === 0);

  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const n = (x: number) => x.toLocaleString();

  // ---- injectivity at the CURRENT p, measured rather than claimed (contract §5.2a) ------

  /**
   * Push every type of the map's domain through the transform at the current `p` and count
   * how many distinct surface forms come back. `|domain| − |images|` is the number of rows
   * two source types would have to share, so it is 0 exactly when the relabelling is a
   * relabelling.
   *
   * This is the measurement, not a restatement of the flag: `map.injectiveAtEveryP` says
   * which regime a map is in, and this says what the regime costs HERE, at the `p` on the
   * slider. Under `nonce` it is 0 at every `p` — condition B keeps every image out of the
   * domain — and under `swap` it is 0 at the two endpoints and positive in between, which is
   * §5.2a's theorem happening in front of the reader rather than being asserted at them.
   *
   * Only defined in the mapped condition, because `transformWord` is the order-free path: the
   * inconsistent control and partial reveal need an occurrence index and rebuild the budget
   * from the vacated corpus anyway, so injectivity of a type map is not what they claim.
   */
  const images = $derived.by(() => {
    if (!map || !mapped) return null;
    const seen = new Set<string>();
    for (const t of map.domain) seen.add(transformWord(t, map, params).toLowerCase());
    return { types: map.domain.size, distinct: seen.size, lost: map.domain.size - seen.size };
  });

  // ---- the corpus view (ui.md §1.2 — the doc's Figure 5, live) -------------------------

  const WINDOW_LINES = 40;

  /**
   * The shipped corpus opens with 618 token-producing lines of front matter — a title page,
   * a list of rhymes, and an index of first lines — before `LITTLE BO-PEEP` starts the verse
   * at line 619. Opening the reader on a table of contents makes the transform look like it
   * is rewriting an index, which is the least interesting thing it does.
   *
   * Pinned rather than detected, deliberately. Every general rule tried here picks the wrong
   * boundary: the index of first lines has verse-length lines (median 6 tokens), so a
   * line-length heuristic lands on line 320, still inside the front matter. Separating an
   * index from a stanza needs to know the book. The corpus is committed and digest-verified,
   * so a constant is the honest way to say that, and `vacancy.spec.ts` asserts the default
   * page really opens on Bo-Peep.
   *
   * It applies ONLY to the shipped corpus. Pasted text and HuggingFace datasets have no front
   * matter, so they open at line 1.
   */
  const SHIPPED_BODY_LINE = 619;
  const SHIPPED_LINE_COUNT = 3071;

  let windowIndex = $state(0);
  /** Once the reader pages, their choice wins over `defaultWindow`. */
  let userPaged = $state(false);

  /**
   * Page by `delta`, reading the CURRENT window before taking ownership of it.
   *
   * The order matters and is not obvious: setting `userPaged` first makes `win` fall straight
   * back to `windowIndex`, which is still 0 while the default is in force, so the first click
   * would jump to line 1 instead of stepping. Capture, then assign.
   */
  function page(delta: number): void {
    const from = win;
    windowIndex = from + delta;
    userPaged = true;
  }

  type Seg = { text: string; cls: "gap" | "kept" | "open" | "minted" };

  /** Raw `WORD_RE` matches with their offsets, case preserved. */
  function wordsOf(line: string): { text: string; at: number }[] {
    const re = new RegExp(WORD_RE.source, "g");
    const out: { text: string; at: number }[] = [];
    for (let m = re.exec(line); m !== null; m = re.exec(line)) out.push({ text: m[0], at: m.index });
    return out;
  }

  /**
   * One line, split into coloured runs. The classification comes from the REAL map — the
   * eligibility test of §2.2 and the transform's own output — never from a hand-annotated
   * list (FR-711). A word is `minted` iff the transform actually changed it, which is what
   * makes `revealAfter` and the inconsistent control show up here honestly rather than
   * being predicted from `u` alone.
   */
  function segmentsOf(orig: string, vac: string): Seg[] {
    const before = wordsOf(orig);
    const after = wordsOf(vac);
    const segs: Seg[] = [];
    let cursor = 0;
    for (let i = 0; i < before.length; i++) {
      const w = before[i];
      if (w.at > cursor) segs.push({ text: orig.slice(cursor, w.at), cls: "gap" });
      const out = after[i]?.text ?? w.text;
      // §2.2's WHOLE-WORD test, not the stem-level one: the splitter breaks the closed
      // class open (`after -> aft + er`), so judging the stem painted seven function
      // words as open class — words the transform will never touch at any `p`.
      const cls: Seg["cls"] =
        out.toLowerCase() !== w.text.toLowerCase()
          ? "minted"
          : isVacatable(w.text.toLowerCase(), keep)
            ? "open"
            : "kept";
      segs.push({ text: out, cls });
      cursor = w.at + w.text.length;
    }
    if (cursor < orig.length) segs.push({ text: orig.slice(cursor), cls: "gap" });
    return segs;
  }

  const origLines = $derived(splitLines(corpusText));
  const vacLines = $derived(splitLines(vacatedText));
  /** Indices of the token-producing lines — the ones `tokenStream` turns into training data. */
  const wordLines = $derived.by(() => {
    const out: number[] = [];
    for (let i = 0; i < origLines.length; i++) if (hasWord(origLines[i])) out.push(i);
    return out;
  });
  const nWindows = $derived(Math.max(1, Math.ceil(wordLines.length / WINDOW_LINES)));
  /**
   * Where the view opens. The shipped corpus is recognised by its line count — it is
   * digest-verified upstream, so this cannot be some other book of the same length — and
   * opens on the verse; anything else opens at line 1.
   */
  const defaultWindow = $derived(
    wordLines.length === SHIPPED_LINE_COUNT ? Math.floor(SHIPPED_BODY_LINE / WINDOW_LINES) : 0,
  );
  /** Clamped rather than reset by an effect: a shorter corpus must not strand the view. */
  const win = $derived(
    Math.min(Math.max(0, userPaged ? windowIndex : defaultWindow), nWindows - 1),
  );
  const shown = $derived.by(() => {
    const start = win * WINDOW_LINES;
    return wordLines.slice(start, start + WINDOW_LINES).map((i) => ({
      i,
      segs: segmentsOf(origLines[i], vacLines[i] ?? origLines[i]),
    }));
  });

  // ---- the nesting ribbon (ui.md §1.3) -------------------------------------------------

  const P_CELLS = [0, 0.25, 0.5, 0.75, 1] as const;
  const RIBBON_ROWS = 8;

  /**
   * What the map's keys ARE, which depends on the mint (`VacancyMap.mapping`, §8.3):
   * `nonce` keys on the lowercased STEM, `swap` keys on the whole lowercased TYPE. The
   * ribbon reads keys, so it has to be told which — reading a type as a stem is not a
   * cosmetic mislabelling, it changes the number in the `u` column and therefore the
   * pattern of vacated cells beside it.
   */
  const keysAreTypes = $derived(map?.mint === "swap");
  /** The header of the ribbon's first column, and the word its caption uses for a row. */
  const rowNoun = $derived(keysAreTypes ? "type" : "stem");

  /**
   * Map keys the reader can actually find in the text above — the domain also contains the
   * whole Dolch list, and a row for a word that is not in the corpus demonstrates nothing.
   * Under `swap` that is the corpus's vacatable TYPES; under `nonce`, their stems.
   */
  const corpusKeys = $derived.by(() => {
    const out = new Set<string>();
    for (const t of new Set(tokenize(corpusText))) {
      const lower = t.toLowerCase();
      if (!isVacatable(lower, keep)) continue;
      out.add(keysAreTypes ? lower : stemAndSuffix(lower)[0]);
    }
    return out;
  });

  /**
   * The string whose hash decides vacancy, for a key of this map. `u` is always a function
   * of the STEM (`u(stem) < p`), so a `swap` key must be split first — and a `nonce` key
   * must NOT be, since it is already a stem and splitting again would turn `water` into
   * `wat` and print a `u` the transform never used.
   */
  function hashedStem(key: string): string {
    return keysAreTypes ? stemAndSuffix(key)[0] : key;
  }

  /**
   * ~8 keys spanning the `u` range, each shown at five values of `p`. Chosen by rank in
   * `u` rather than by hand, so the row set is a function of the corpus and the seed.
   */
  const ribbon = $derived.by(() => {
    if (!map) return [];
    const rows = [...map.mapping.keys()]
      .filter((k) => corpusKeys.has(k))
      .map((key) => ({
        key,
        u: vacancyU(hashedStem(key), params.seed),
        image: map.mapping.get(key) ?? key,
      }))
      .sort((a, b) => a.u - b.u || (a.key < b.key ? -1 : 1));
    if (rows.length === 0) return [];
    const picked: typeof rows = [];
    for (let k = 0; k < RIBBON_ROWS; k++) {
      const idx = Math.round((k * (rows.length - 1)) / (RIBBON_ROWS - 1));
      const row = rows[Math.min(idx, rows.length - 1)];
      if (!picked.some((r) => r.key === row.key)) picked.push(row);
    }
    return picked.map((r) => ({
      ...r,
      cells: P_CELLS.map((pc) => ({ p: pc, vacated: r.u < pc, form: r.u < pc ? r.image : r.key })),
    }));
  });

  // ---- tier 1: the instant invariance check (ui.md §1.5) -------------------------------

  /**
   * §7.3, computed rather than asserted, on every control change: encode the original
   * corpus under `V` and the vacated corpus under `V_p`, and compare the id streams
   * element for element. `tokenStream` is the SAME function the trainer feeds on, so this
   * is the object the theorem is about and not a proxy for it.
   */
  const streams = $derived.by(() => {
    if (!baseVocab || !vocab || corpusText.length === 0) return null;
    const a = tokenStream(corpusText, baseVocab);
    const b = tokenStream(vacatedText, vocab);
    const common = Math.min(a.length, b.length);
    let differ = Math.abs(a.length - b.length);
    for (let i = 0; i < common; i++) if (a[i] !== b[i]) differ++;
    const unk = (xs: number[]) =>
      xs.length === 0 ? 0 : xs.reduce((c, x) => c + (x === UNK_ID ? 1 : 0), 0) / xs.length;
    return {
      compared: Math.max(a.length, b.length),
      differ,
      identical: differ === 0,
      unkBefore: unk(a),
      unkAfter: unk(b),
    };
  });

  // ---- tier 2: the on-demand training demonstration (ui.md §1.5) -----------------------

  /** Small on purpose: the point is the comparison, not the final loss. Two runs, not three. */
  const DEMO_STEPS = 40;
  const DEMO_SEED = 0;
  const DEMO_DIMS = { dModel: 16, nLayers: 1, nHeads: 2, ctx: 32, dropout: 0 };

  let demoBusy = $state(false);
  let demoFraction = $state(0);
  let demoMessage = $state("");
  let demoError = $state("");
  let demo = $state<{
    atP: number;
    conditionLabel: string;
    a: number[];
    b: number[];
    maxDelta: number;
    lengthsAgree: boolean;
    finalA: number;
    finalB: number;
    valA: number;
    valB: number;
    expectedZero: boolean;
    elapsedMs: number;
  } | null>(null);
  let demoAbort: AbortController | null = null;

  /**
   * The demonstration is TWO real training runs, and leaving this tab aborts both.
   *
   * `App.svelte` mounts one tab at a time, so a tab click runs the `onDestroy` below and
   * the runs end — which is the same loss the shell learned to ask about for the training
   * panels (red-team D, F2; `lib/stores.ts`). Registering only there left the guard
   * covering three panels and not this one, so the tab's headline demonstration was still
   * destroyed in silence — and this very file offers two "Architecture Explorer" buttons,
   * so the app invites the click that does it.
   *
   * Registered from an effect on `demoBusy`, the single flag `runDemo`, `stopDemo` and the
   * error branch already agree on, for the same reason `TrainPanel` registers on `busy`.
   */
  const WORK_ID = "lex-vacancy-demo";
  $effect(() => {
    if (demoBusy) registerWork(WORK_ID, "the two comparison runs on the Lexicon tab");
    else releaseWork(WORK_ID);
  });

  onDestroy(() => {
    demoAbort?.abort();
    // A confirmed navigation lands here: leave the registry empty, or every later
    // navigation would be held against work that no longer exists.
    releaseWork(WORK_ID);
  });

  async function trainOnce(
    text: string,
    v: LexVocab,
    label: string,
    base: number,
    signal: AbortSignal,
  ): Promise<{ history: number[]; finalLoss: number; valLoss: number }> {
    const res = await trainInWorker(
      {
        ...DEMO_DIMS,
        vocab: { words: v.words, source: v.source, budgetName: v.budgetName },
        text,
        steps: DEMO_STEPS,
        seed: DEMO_SEED,
        sampleEvery: DEMO_STEPS,
        signal,
      },
      (prog) => {
        demoFraction = base + (prog.step / Math.max(1, prog.totalSteps)) * 0.5;
        demoMessage = `${label}: step ${prog.step} of ${prog.totalSteps}, loss ${prog.loss.toFixed(2)}`;
      },
    );
    return {
      history: res.model.history.map((h) => h.loss),
      finalLoss: res.finalLoss,
      valLoss: res.valLoss,
    };
  }

  /**
   * Two real training runs — `p = 0` under `V`, and the current `p` under `V_p` — with the
   * same seed, the same dimensions and the same step count, then `max |Δloss|` between the
   * two curves. Under the mapped condition the theorem says this is EXACTLY zero, and the
   * UI reports whatever it actually is: a non-zero here is a bug, not a rounding artifact.
   */
  async function runDemo(): Promise<void> {
    if (!baseVocab || !vocab) return;
    demoAbort?.abort();
    const ctrl = new AbortController();
    demoAbort = ctrl;
    demoBusy = true;
    demoError = "";
    demo = null;
    demoFraction = 0;
    demoMessage = "";
    const started = Date.now();
    try {
      const runA = await trainOnce(corpusText, baseVocab, "Original text", 0, ctrl.signal);
      const runB = await trainOnce(
        vacatedText,
        vocab,
        "Changed text",
        0.5,
        ctrl.signal,
      );
      const common = Math.min(runA.history.length, runB.history.length);
      let maxDelta = 0;
      for (let i = 0; i < common; i++) {
        const d = Math.abs(runA.history[i] - runB.history[i]);
        if (d > maxDelta) maxDelta = d;
      }
      demo = {
        atP: params.p,
        conditionLabel: condition,
        a: runA.history,
        b: runB.history,
        maxDelta,
        lengthsAgree: runA.history.length === runB.history.length,
        finalA: runA.finalLoss,
        finalB: runB.finalLoss,
        valA: runA.valLoss,
        valB: runB.valLoss,
        expectedZero: mapped,
        elapsedMs: Date.now() - started,
      };
      demoFraction = 1;
      demoMessage = "";
    } catch (e) {
      demoError = errorText(e);
    } finally {
      demoBusy = false;
      if (demoAbort === ctrl) demoAbort = null;
    }
  }

  function stopDemo(): void {
    demoAbort?.abort();
    demoAbort = null;
    demoBusy = false;
  }

  // The two loss curves, drawn on one pair of axes so an exact overlap is what an exact
  // zero LOOKS like: the dashed curve sits on the solid one for its whole length.
  const CW = 320;
  const CH = 96;
  const demoCurves = $derived.by(() => {
    if (!demo || demo.a.length < 2 || demo.b.length < 2) return null;
    const all = [...demo.a, ...demo.b];
    const hi = Math.max(...all);
    const lo = Math.min(...all);
    const span = hi - lo || 1;
    const path = (xs: number[]) =>
      xs
        .map(
          (y, i) =>
            `${((i / Math.max(1, xs.length - 1)) * CW).toFixed(1)},${(CH - ((y - lo) / span) * CH).toFixed(1)}`,
        )
        .join(" ");
    return { a: path(demo.a), b: path(demo.b), hi, lo };
  });
</script>

<div class="panel-body" data-testid="lex-vacancy">
  <h3>9. Experiment: does it matter what a word looks like?</h3>
  <p class="panel-note">
    Read this line: "the dax nibbed on the wug". You do not know the words, but the sentence still
    tells you something about them. Here you can replace the content words of the training text
    (nouns, verbs and so on) and keep the grammar words, such as "the" and "and". Would the model
    learn less from a text full of made-up words? Make a guess before you try it.
  </p>
  <div class="controls">
    <label class="slider wide">
      <span class="ctl-label">Content words replaced: <b>{(params.p * 100).toFixed(0)}%</b></span>
      <input type="range" min="0" max="1" step="0.05" class="p-slider" data-testid="lex-vacancy-p"
        style={`--fill: ${(params.p * 100).toFixed(1)}%`} value={params.p}
        oninput={(e) => onP(Number(e.currentTarget.value))} />
    </label>
    <div class="ctl">
      <span class="ctl-label">Replace with</span>
      <SegmentedControl testid="lex-vacancy-mint" label="Replace with" value={mint} onSelect={onMint}
        options={MINTS.map((m) => ({ value: m.id, label: m.label }))} />
      <span class="hint">{MINTS.find((m) => m.id === mint)?.hint}</span>
    </div>
    <div class="ctl">
      <span class="ctl-label">Replacement for a word</span>
      <SegmentedControl testid="lex-vacancy-condition" label="Replacement for a word" value={condition} onSelect={onCondition}
        options={CONDITIONS.map((c) => ({ value: c.id, label: c.label }))} />
      <span class="hint">{CONDITIONS.find((c) => c.id === condition)?.hint}</span>
    </div>
    {#if condition === "reveal"}
      <label class="slider">
        <span class="ctl-label">Keep the first</span>
        <input type="number" min="1" max={MAX_REVEAL} step="1" class="num" class:bad={revealError !== ""}
          aria-invalid={revealError !== "" ? "true" : undefined}
          aria-describedby={revealError !== "" ? "lex-vacancy-reveal-error" : undefined}
          data-testid="lex-vacancy-reveal" value={revealAfter}
          oninput={(e) => {
            const parsed = parseRevealAfter(e.currentTarget.value);
            if ("value" in parsed) {
              revealError = "";
              onRevealAfter(parsed.value);
            } else {
              revealError = parsed.error;
            }
          }} />
      </label>
      {#if revealError}
        <p class="seed-error" id="lex-vacancy-reveal-error" role="alert" data-testid="lex-vacancy-reveal-error">{revealError}</p>
      {/if}
    {/if}
    <label class="slider">
      <span class="ctl-label">Random seed</span>
      <input type="number" min="0" max={MAX_SEED} step="1" class="num" class:bad={seedError !== ""}
        aria-invalid={seedError !== "" ? "true" : undefined}
        aria-describedby={seedError !== "" ? "lex-vacancy-seed-error" : undefined}
        data-testid="lex-vacancy-seed" value={params.seed}
        oninput={(e) => {
          const parsed = parseSeed(e.currentTarget.value);
          if ("seed" in parsed) {
            seedError = "";
            onSeed(parsed.seed);
          } else {
            seedError = parsed.error;
          }
        }} />
    </label>
    {#if seedError}
      <p class="seed-error" id="lex-vacancy-seed-error" role="alert" data-testid="lex-vacancy-seed-error">{seedError}</p>
    {/if}
    {#if mint === "nonce"}
      <label class="check">
        <input type="checkbox" data-testid="lex-vacancy-prosody" checked={params.matchProsody} onchange={(e) => onProsody(e.currentTarget.checked)} />
        <span>Keep the number of syllables and the stress</span>
      </label>
    {/if}
  </div>
  {#if refusal}
    <div class="refusal" data-testid="lex-vacancy-refusal">
      <p class="msg" data-testid="lex-vacancy-refusal-message">
        {#if mint === "swap" && params.p > 0 && params.p < 1}
          <b>Swapping real words works only at 0% or 100%.</b> In between, a replaced word could turn
          into a word that is still in use, and the model could no longer tell the two apart.
        {:else}
          <b>These settings do not work for this text.</b> It may be too short, or have too few
          content words to replace.
        {/if}
      </p>
      <div class="actions">
        <button class="secondary" data-testid="lex-vacancy-refusal-p1" onclick={() => onP(1)}>Replace 100%</button>
        <button class="secondary" onclick={() => onP(0)}>Replace nothing</button>
        <button class="secondary" onclick={() => onMint("nonce")}>Use made-up words</button>
      </div>
    </div>
  {/if}
  <div class="ctl">
    <div class="corpus-head">
      <h4>The text</h4>
      <div class="pager">
        <button class="page" data-testid="lex-vacancy-prev" disabled={win === 0} onclick={() => page(-1)}>Back</button>
        <span class="range" data-testid="lex-vacancy-window">
          lines {n(win * WINDOW_LINES + 1)} to {n(Math.min((win + 1) * WINDOW_LINES, wordLines.length))} of {n(wordLines.length)}
        </span>
        <button class="page" data-testid="lex-vacancy-next" disabled={win >= nWindows - 1} onclick={() => page(1)}>Next</button>
      </div>
    </div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="corpus" data-testid="lex-vacancy-corpus" role="group" aria-label="The training text" tabindex="0">
      {#each shown as line (line.i)}
        <div class="line">
          {#each line.segs as seg, k (k)}<span class={seg.cls}>{seg.text}</span>{/each}
        </div>
      {/each}
    </div>
    <p class="legend" data-testid="lex-vacancy-legend">
      <span class="swatch kept">always kept</span>
      <span class="swatch open">could be replaced</span>
      <span class="swatch minted">replaced</span>
    </p>
  </div>
  {#if stats}
    <p class="hint" data-testid="lex-vacancy-stats">
      Replaced: <b data-testid="lex-vacancy-types">{n(stats.corpusTypesVacated)}</b> of the
      {n(stats.corpusTypesEligible)} different content words. Together they make up
      <b data-testid="lex-vacancy-tokens">{pct(stats.tokensVacated / Math.max(1, stats.tokensTotal))}</b>
      of the {n(stats.tokensTotal)} words in the text.
      {#if images && images.lost > 0}
        <span data-testid="lex-vacancy-injectivity">
          <b data-testid="lex-vacancy-lost-slots">{n(images.lost)}</b> {images.lost === 1 ? "word now looks" : "words now look"} the same as another word.
        </span>
      {/if}
    </p>
  {/if}
  <div class="ctl">
    <h4>Compare two models</h4>
    <p class="hint">
      This trains one very small model on the original text and one on the changed text. Everything
      else is the same: {DEMO_STEPS} steps, {DEMO_DIMS.dModel} numbers per token, {DEMO_DIMS.nLayers} layer
      and the same random start. It takes a few seconds.
    </p>
    <div class="actions">
      <button class="go" data-testid="lex-vacancy-demo-run" disabled={demoBusy || !baseVocab || !vocab} onclick={() => void runDemo()}>
        {demoBusy ? "Training…" : "Train both"}
      </button>
      {#if demoBusy}
        <button class="secondary" data-testid="lex-vacancy-demo-stop" onclick={stopDemo}>Stop</button>
      {/if}
      {#if params.p === 0}<span class="hint">Nothing is replaced yet, so the two texts are the same.</span>{/if}
    </div>
    {#if demoBusy}
      <Progress progress={demoFraction} message={demoMessage} />
    {/if}
    {#if demoError}
      <div class="err" data-testid="lex-vacancy-demo-error" role="alert">{demoError}</div>
    {/if}
    {#if demo}
      <div class="demo" data-testid="lex-vacancy-demo-result" role="status">
        <div class="chart-wrap">
          <svg class="chart" viewBox={`0 0 ${CW} ${CH}`} preserveAspectRatio="none" role="img"
            aria-label={`Two loss curves. Largest difference: ${demo.maxDelta.toFixed(4)}`}>
            {#if demoCurves}
              <polyline points={demoCurves.a} class="curve-a" />
              <polyline points={demoCurves.b} class="curve-b" stroke-dasharray="5 5" />
            {/if}
          </svg>
        </div>
        <p class="chart-key">
          Training loss, lower is better: <span class="key-a">original text</span> and
          <span class="key-b">text with {(demo.atP * 100).toFixed(0)}% replaced (dashed)</span>
        </p>
        <p
          class="delta"
          class:ok={demo.expectedZero && demo.maxDelta === 0 && demo.lengthsAgree}
          class:broken={demo.expectedZero && !(demo.maxDelta === 0 && demo.lengthsAgree)}
          data-testid="lex-vacancy-demo-delta"
        >
          {#if !demo.lengthsAgree}
            The two runs have different lengths, so they cannot be compared.
          {:else if demo.maxDelta === 0}
            <b>The two curves are exactly the same</b> at every one of the {n(demo.a.length)} steps. Both
            end at a loss of {demo.finalA.toFixed(4)}.
          {:else}
            <b>The two curves differ</b>, by up to {demo.maxDelta.toFixed(3)}. They end at a loss of
            {demo.finalA.toFixed(3)} (original) and {demo.finalB.toFixed(3)} (changed).
            {#if demo.expectedZero}This should not happen: these settings only rename the words.{/if}
          {/if}
        </p>
      </div>
    {/if}
  </div>
  <Explain title="What the result means" hint="open this after you have tried it" testid="lex-explain-vacancy-theorem">
    {#if streams}
      <p data-testid="lex-vacancy-invariance">
        With your settings, the model reads
        <b data-testid="lex-vacancy-invariance-verdict">{streams.identical ? "exactly the same token numbers as before" : "different token numbers than before"}</b>{streams.identical
          ? ` (all ${n(streams.compared)} of them were compared)`
          : ` (${n(streams.differ)} of ${n(streams.compared)} differ)`}. Unknown words were
        {pct(streams.unkBefore)} of the tokens, and are now {pct(streams.unkAfter)}.
      </p>
    {/if}
    <p>
      This model never sees letters. Each word is only a number, the row of its embedding. If every
      "crow" becomes the same made-up word, that word takes over the row of "crow", and nothing
      changes for the model. All it learns about a word comes from the words around it.
    </p>
    <p>
      If a word gets a <b>different</b> replacement each time, the model cannot learn where that word
      appears. Most replacements are also too rare for the word list, so they become
      <code>&lt;unk&gt;</code>. Now the loss does change.
    </p>
    <p>
      A model trained on real text is different, because it already knows how real words are used.
      The <button class="linklike" onclick={() => view.set("architecture")}>Architecture tab</button>
      ends with the same experiment on such a model.
    </p>
  </Explain>
  <Explain title="Which words are replaced, and with what" hint="the rules, and a table of examples" testid="lex-explain-vacancy">
    <p>
      The page keeps a fixed list of {FUNCTION_WORDS.size} grammar words, words of one or two
      letters, and words with other signs in them, such as "good-bye". Everything else can be
      replaced. Endings such as {SUFFIXES.slice(0, 5).map((s) => `-${s}`).join(", ")} are kept. The page
      finds them by spelling alone, so it sometimes gets them wrong: it splits "ladder" into "ladd" and "er".
    </p>
    <p>
      Each {rowNoun} gets a random number u between 0 and 1. It is replaced when u is below the
      share you chose, so a word that is replaced at 25% stays replaced at 50%, by the same new
      word. The table shows eight examples from the text:
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="ribbon-wrap" role="group" aria-label="Examples of replacements" tabindex="0">
      <table class="ribbon" data-testid="lex-vacancy-ribbon">
        <thead>
          <tr>
            <th scope="col" class="stem-h">{rowNoun}</th>
            <th scope="col" class="u-h">u</th>
            {#each P_CELLS as pc (pc)}<th scope="col">{(pc * 100).toFixed(0)}%</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each ribbon as row (row.key)}
            <tr class:live={row.u < params.p}>
              <th scope="row" class="stem">{row.key}</th>
              <td class="u">{row.u.toFixed(3)}</td>
              {#each row.cells as cell (cell.p)}
                <td class={cell.vacated ? "cell minted" : "cell open"}>{cell.form}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="caption" data-testid="lex-vacancy-ribbon-caption">
      {keysAreTypes ? "Swapping replaces whole words." : "A stem is a word without its ending. The ending is added back afterwards."}
      {#if !mapped}The setting you chose does not use this table every time a word appears.{/if}
    </p>
    {#if stats}
      <p data-testid="lex-vacancy-bijective">
        {#if !stats.bijective}
          Two words ended up with the same replacement.
        {:else if map?.injectiveAtEveryP}
          The page checked that no two words get the same replacement.
        {:else}
          When every word is swapped, no two words get the same replacement.
        {/if}
      </p>
      <h4>Does the rhythm survive?</h4>
      <div class="prosody" data-testid="lex-vacancy-prosody-stats">
        <table class="split" data-testid="lex-vacancy-stress-split">
          <thead><tr><th scope="col"></th><th scope="col">before</th><th scope="col">after</th></tr></thead>
          <tbody>
            <tr><th scope="row">Syllables per word</th><td>{stats.meanSyllablesBefore.toFixed(2)}</td><td>{stats.meanSyllablesAfter.toFixed(2)}</td></tr>
            <tr><th scope="row">Match with a da-da-DUM rhythm (0 to 1)</th><td>{stats.meanAnapestBefore.toFixed(2)}</td><td>{stats.meanAnapestAfter.toFixed(2)}</td></tr>
            <tr><th scope="row">Words with a known stress pattern</th><td>{pct(stats.stressFromTableBefore + stats.stressFromMintedBefore)}</td><td>{pct(stats.stressFromTableAfter + stats.stressFromMintedAfter)}</td></tr>
          </tbody>
        </table>
        <p data-testid="lex-vacancy-prosody-honesty">
          These numbers are rough. The stress of {STRESS_TABLE.size} words comes from a list, the stress of
          made-up words is set when they are made, and all others are guessed from their spelling.
        </p>
      </div>
    {/if}
  </Explain>
</div>

<style>
  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-width: 0;
  }
  .head {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    flex-wrap: wrap;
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
  .lede {
    margin: 0;
    font-size: 0.92rem;
    line-height: 1.6;
    color: var(--text-dim);
    max-width: 62rem;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 0.5rem 1rem;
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
    font-family: var(--mono);
    font-variant-numeric: tabular-nums;
    text-transform: none;
    letter-spacing: 0;
  }
  .slider {
    display: flex;
    flex-direction: column;
    gap: 0.22rem;
    min-width: 6rem;
  }
  .slider.wide {
    flex: 1 1 14rem;
    min-width: min(100%, 12rem);
  }
  /* The headline knob has to be legible: the shell's default track is `--bg-elev-2`, which
     is exactly this card's background, so on this tab it disappears. Fill the travelled
     part with the accent so `p` is readable from the control itself and not only its
     label. */
  .slider input.p-slider {
    height: 8px;
    background: linear-gradient(
      90deg,
      var(--accent) 0 var(--fill),
      var(--bg-elev) var(--fill) 100%
    );
    border: 1px solid var(--border);
  }
  .num {
    width: 5.5rem;
    background: var(--bg-elev);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.24rem 0.45rem;
    font-family: var(--mono);
    font-size: 0.92rem;
  }
  .num:focus {
    border-color: var(--accent);
    outline: none;
  }
  .num.bad {
    border-color: var(--bad);
  }
  .seed-error {
    flex-basis: 100%;
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.45;
    color: var(--bad);
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.88rem;
    color: var(--text-dim);
    padding-bottom: 0.2rem;
  }
  .check input {
    accent-color: var(--accent);
    width: 15px;
    height: 15px;
  }
  .seg {
    display: inline-flex;
    gap: 0.2rem;
    padding: 0.2rem;
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 999px;
    align-self: flex-start;
    max-width: 100%;
  }
  .seg.wrap {
    flex-wrap: wrap;
    border-radius: 14px;
  }
  .note {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--text-dim);
    max-width: 62rem;
  }
  .mintbox {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  /* The measured injectivity line: green while every type keeps its own row, amber the
     moment two share one. It is a measurement, so it is styled as a verdict rather than as
     a warning — under `swap` at an intermediate `p` the non-zero IS the expected result. */
  .regime {
    margin: 0;
    align-self: flex-start;
    font-size: 0.88rem;
    line-height: 1.55;
    font-family: var(--mono);
    color: var(--good);
    background: color-mix(in srgb, var(--good) 8%, transparent);
    border: 1px solid color-mix(in srgb, var(--good) 28%, transparent);
    border-radius: 9px;
    padding: 0.35rem 0.6rem;
    max-width: 62rem;
  }
  .regime.broken {
    color: var(--warn-text);
    background: color-mix(in srgb, var(--warn) 9%, transparent);
    border-color: color-mix(in srgb, var(--warn) 30%, transparent);
  }
  .refusal {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    background: color-mix(in srgb, var(--warn) 9%, transparent);
    border: 1px solid color-mix(in srgb, var(--warn) 30%, transparent);
    border-radius: 10px;
    padding: 0.6rem 0.75rem;
    font-size: 0.88rem;
    line-height: 1.6;
    color: var(--text-dim);
    max-width: 62rem;
  }
  .refusal p {
    margin: 0;
  }
  .refusal b {
    color: var(--warn-text);
  }

  /* ---- the corpus view ---------------------------------------------------------- */
  .corpus-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .pager {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .pager .range {
    font-family: var(--mono);
    font-size: 0.82rem;
    color: var(--text-dim);
    font-variant-numeric: tabular-nums;
  }
  .page {
    background: var(--bg-elev);
    color: var(--text-dim);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 0.1rem 0.45rem;
    font-size: 0.88rem;
    line-height: 1.4;
  }
  .page:hover:not(:disabled) {
    color: var(--text);
    border-color: var(--accent);
  }
  .page:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
  .corpus {
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 0.6rem 0.75rem;
    font-family: var(--mono);
    font-size: 0.88rem;
    line-height: 1.75;
    max-height: 22rem;
    overflow: auto;
    min-width: 0;
  }
  .corpus:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .line {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    min-height: 1.2em;
  }
  .line .gap {
    color: var(--text-dim);
  }
  /* The three-way colour coding of ui.md §1.2, stated verbatim by the legend below. */
  .line .kept,
  .swatch.kept {
    color: var(--text);
  }
  .line .open,
  .swatch.open {
    color: var(--text-dim);
    opacity: 0.72;
  }
  .line .minted,
  .swatch.minted {
    color: var(--accent);
    font-weight: 600;
  }
  .legend {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.3rem 0.8rem;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--text-dim);
  }
  .swatch {
    font-family: var(--mono);
    font-size: 0.82rem;
    background: var(--bg-elev-2);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.1rem 0.55rem;
    white-space: nowrap;
  }
  .swatch.minted {
    border-color: color-mix(in srgb, var(--accent) 45%, transparent);
  }
  .legend-why {
    flex: 1 1 20rem;
    min-width: 0;
  }

  /* ---- the nesting ribbon -------------------------------------------------------- */
  .ribbon-wrap {
    overflow-x: auto;
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--bg-elev);
  }
  .ribbon {
    border-collapse: collapse;
    width: 100%;
    font-family: var(--mono);
    font-size: 0.88rem;
  }
  .ribbon th,
  .ribbon td {
    padding: 0.28rem 0.55rem;
    text-align: left;
    white-space: nowrap;
    border-bottom: 1px solid var(--border);
  }
  .ribbon thead th {
    font-size: 0.82rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--text-dim);
    font-weight: 600;
  }
  .ribbon tbody tr:last-child th,
  .ribbon tbody tr:last-child td {
    border-bottom: none;
  }
  .ribbon tbody tr.live {
    background: color-mix(in srgb, var(--accent) 7%, transparent);
  }
  .ribbon .stem {
    color: var(--text);
    font-weight: 600;
  }
  .ribbon .u {
    color: var(--text-dim);
    font-variant-numeric: tabular-nums;
  }
  .ribbon .cell.open {
    color: var(--text-dim);
    opacity: 0.72;
  }
  .ribbon .cell.minted {
    color: var(--accent);
    font-weight: 600;
  }
  .caption {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.6;
    color: var(--text-dim);
    max-width: 62rem;
  }

  /* ---- statistics ---------------------------------------------------------------- */
  .counters {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
    gap: 0.5rem;
  }
  .counter {
    display: flex;
    flex-direction: column;
    gap: 0.12rem;
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 0.5rem 0.6rem;
    min-width: 0;
  }

  .prosody {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
    gap: 0.5rem 0.9rem;
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 0.6rem 0.7rem;
  }
  .prosody-nums,
  .prosody-split {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }
  .metric {
    margin: 0;
    font-size: 0.88rem;
    color: var(--text-dim);
  }
  .split {
    border-collapse: collapse;
    font-size: 0.88rem;
  }
  .split th,
  .split td {
    padding: 0.12rem 0.6rem 0.12rem 0;
    text-align: left;
    white-space: nowrap;
  }
  .split thead th {
    font-size: 0.82rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--text-dim);
  }
  .split tbody th {
    font-weight: 500;
    color: var(--text-dim);
  }
  .split tbody td {
    font-family: var(--mono);
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }
  .honesty {
    grid-column: 1 / -1;
    margin: 0;
    font-size: 0.82rem;
    line-height: 1.6;
    color: var(--text-dim);
  }

  /* ---- invariance ---------------------------------------------------------------- */
  .verdict {
    border-radius: 10px;
    padding: 0.5rem 0.7rem;
    font-size: 0.88rem;
    line-height: 1.6;
  }
  .verdict.ok {
    background: color-mix(in srgb, var(--good) 8%, transparent);
    border: 1px solid color-mix(in srgb, var(--good) 28%, transparent);
    color: var(--good);
  }
  .verdict.broken {
    background: color-mix(in srgb, var(--warn) 9%, transparent);
    border: 1px solid color-mix(in srgb, var(--warn) 30%, transparent);
    color: var(--warn-text);
  }
  .framing {
    background: linear-gradient(135deg, color-mix(in srgb, var(--accent) 9%, transparent), color-mix(in srgb, var(--accent-2) 7%, transparent));
    border: 1px solid color-mix(in srgb, var(--accent) 28%, transparent);
    border-radius: 10px;
    padding: 0.6rem 0.75rem;
    font-size: 0.88rem;
    line-height: 1.65;
    color: var(--text-dim);
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .actions {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .go:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .secondary {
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
  .demo {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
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
  .curve-a {
    fill: none;
    stroke: var(--accent);
    stroke-width: 2.2;
    vector-effect: non-scaling-stroke;
  }
  .curve-b {
    fill: none;
    stroke: var(--accent-2);
    stroke-width: 1.4;
    vector-effect: non-scaling-stroke;
  }
  .chart-key {
    margin: 0;
    font-size: 0.82rem;
    color: var(--text-dim);
    display: flex;
    gap: 0.6rem;
    flex-wrap: wrap;
    align-items: baseline;
  }
  .key-a,
  .key-b {
    font-family: var(--mono);
  }
  .key-a::before,
  .key-b::before {
    content: "";
    display: inline-block;
    width: 14px;
    height: 0;
    margin-right: 0.3rem;
    vertical-align: middle;
  }
  .key-a::before {
    border-top: 2.5px solid var(--accent);
  }
  .key-b::before {
    border-top: 2px dashed var(--accent-2);
  }
  .delta {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.6;
    color: var(--text-dim);
    border-radius: 9px;
    padding: 0.45rem 0.6rem;
    background: var(--bg-elev);
    border: 1px solid var(--border);
  }
  .delta b {
    color: var(--text);
    font-family: var(--mono);
  }
  .delta.ok {
    background: color-mix(in srgb, var(--good) 8%, transparent);
    border-color: color-mix(in srgb, var(--good) 28%, transparent);
    color: var(--good);
  }
  .delta.ok b {
    color: var(--good);
  }
  .delta.broken {
    background: color-mix(in srgb, var(--bad) 10%, transparent);
    border-color: color-mix(in srgb, var(--bad) 30%, transparent);
    color: var(--bad);
  }
  .delta.broken b {
    color: var(--bad);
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
