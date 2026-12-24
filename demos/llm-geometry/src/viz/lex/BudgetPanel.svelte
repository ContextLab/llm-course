<script lang="ts">
  /**
   * US-1 — move the budget, and see what it costs BEFORE training anything.
   *
   * The three counters FR-606 requires are visible from a cold load: token coverage,
   * `<unk>` rate, and how many corpus lines are wholly inside the budget. They are the
   * measurable form of "what this vocabulary cannot say", and they are the reason the
   * budget is a real experimental control rather than a setting.
   *
   * Every size shown is MEASURED from the word lists at runtime (`dolchSizes()`), never
   * quoted — the published Dolch counts disagree with each other, and the largest list
   * here is one word shorter than the usual citation because `Santa Claus` cannot be a
   * word-level token.
   */
  import {
    DOLCH_ORDER,
    SPECIAL_TOKENS,
    dolchSizes,
    type Coverage,
    type DolchBudgetName,
    type LexVocab,
  } from "../../lib/lexEngine";
  import Explain from "../../lib/Explain.svelte";
  import SegmentedControl from "../../lib/SegmentedControl.svelte";

  interface Props {
    source: string;
    budget: string;
    vocab: LexVocab | null;
    coverage: Coverage | null;
    corpusLabel: string;
    onSource: (s: string) => void;
    onBudget: (b: string) => void;
  }
  let { source, budget, vocab, coverage, corpusLabel, onSource, onBudget }: Props =
    $props();

  const sizes = dolchSizes();

  /** Human labels for the graded lists. The NUMBER always comes from `sizes`. */
  const BUDGET_LABELS: Record<DolchBudgetName, string> = {
    pre_primer: "Pre-primer",
    primer: "Primer",
    first: "First grade",
    service: "Service words",
    full: "Full list",
  };

  const SOURCES = [
    {
      id: "dolch",
      label: "Dolch word lists",
          },
    {
      id: "frequency",
      label: "Most common words",
          },
  ];


  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
</script>

<div class="panel-body" data-testid="lex-budget">
  <h3>1. Choose the words the model knows</h3>
  <p class="panel-note">
    The model gets a list of words and can read and write nothing else. Any other word is read as
    <code>&lt;unk&gt;</code> (unknown). Try the smallest and the largest list, and watch the numbers below.
  </p>
  <div class="ctl">
    <span class="ctl-label">Kind of list</span>
    <SegmentedControl
      testid="lex-budget-source"
      label="Kind of list"
      value={source}
      onSelect={onSource}
      options={SOURCES.map((s) => ({ value: s.id, label: s.label }))}
    />
    <span class="hint">
      {source === "dolch"
        ? "Words that children meet often, collected by Edward Dolch in 1936 for teaching reading."
        : "The most frequent words of the training text. The sizes match the Dolch lists, so you can compare."}
    </span>
  </div>
  <div class="ctl">
    <span class="ctl-label">Number of words</span>
    <SegmentedControl
      testid="lex-budget-size"
      label="Number of words"
      value={budget}
      onSelect={onBudget}
      options={DOLCH_ORDER.map((name) => ({
        value: name,
        label: source === "dolch" ? `${BUDGET_LABELS[name]}: ${sizes[name]}` : String(sizes[name]),
      }))}
    />
  </div>
  {#if vocab}
    <p class="hint" data-testid="lex-budget-rows">
      The model has {vocab.rows.toLocaleString()} tokens: {vocab.budgetSize.toLocaleString()} words
      and {SPECIAL_TOKENS.length} special ones, <code>&lt;unk&gt;</code> for unknown words,
      <code>&lt;bos&gt;</code> for the start, <code>&lt;eos&gt;</code> for the end of a line and
      <code>&lt;pad&gt;</code> for empty space.
    </p>
  {/if}
  <div class="counters" data-testid="lex-coverage">
    {#if coverage}
      <div class="counter">
        <span class="k">Text it can read</span>
        <span class="v good" data-testid="lex-coverage-tokens">{pct(coverage.token_coverage)}</span>
        <span class="d">
          {coverage.in_budget_tokens.toLocaleString()} of the
          {coverage.total_tokens.toLocaleString()} words in the text are on the list
        </span>
      </div>
      <div class="counter">
        <span class="k">Text it cannot read</span>
        <span class="v warn" data-testid="lex-coverage-unk">{pct(coverage.unk_rate)}</span>
        <span class="d">becomes <code>&lt;unk&gt;</code></span>
      </div>
      <div class="counter">
        <span class="k">Lines it can read in full</span>
        <span class="v" data-testid="lex-coverage-lines">
          {coverage.whole_lines_in_budget.toLocaleString()}
          <span class="of">of {coverage.total_lines.toLocaleString()}</span>
        </span>
        <span class="d">every word is on the list</span>
      </div>
      <div class="counter">
        <span class="k">Different words left out</span>
        <span class="v" data-testid="lex-coverage-oov">{coverage.oov_types.toLocaleString()}</span>
        <span class="d">
          of {coverage.distinct_types.toLocaleString()} in {corpusLabel || "the text"}
        </span>
      </div>
    {:else}
      <p class="waiting">Counting words…</p>
    {/if}
  </div>
  <Explain title="Why so few words cover so much text" hint="and what the rest costs" testid="lex-explain-coverage">
    <p>
      A few words, such as "the" and "and", make up a large part of any English text. That is why a
      short list covers so much of it. Few whole lines are covered, because one rare word is enough
      to spoil a line, and the rare words are usually the ones that say what the line is about.
    </p>
    <p>
      The model trains on <code>&lt;unk&gt;</code> like on any other token, so it learns where
      unknown words tend to appear. When it writes, it is not allowed to use
      <code>&lt;unk&gt;</code>.
    </p>
    <p>
      The five Dolch lists are nested: each one contains the one before. The largest is usually
      given as 315 words. It has 314 here because this model reads one word at a time and
      <i>Santa Claus</i> is two.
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
  .counters {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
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
  .counter .k {
    font-size: 0.82rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--text-dim);
    font-weight: 600;
  }
  .counter .v {
    font-family: var(--mono);
    font-size: 1.35rem;
    color: var(--text);
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
  }
  .counter .v.good {
    color: var(--good);
  }
  .counter .v.warn {
    color: var(--warn-text);
  }
  .counter .of {
    font-size: 0.88rem;
    color: var(--text-dim);
  }
  .counter .d {
    font-size: 0.82rem;
    color: var(--text-dim);
    line-height: 1.45;
  }
  .counter .d code {
    font-family: var(--mono);
    color: var(--accent);
  }
  .waiting {
    margin: 0;
    font-size: 0.88rem;
    color: var(--text-dim);
    font-family: var(--mono);
  }
</style>
