/**
 * Draws one ELIZA trace (see ElizaEngine.trace) as a list of pipeline stages.
 * Used by this demo and by the chatbot evolution demo.
 */


/** Build an element. Children that are strings become text, so user input is never parsed as HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name === 'class') el.className = value;
    else if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const joined = capture => (Array.isArray(capture) ? capture.join(' ') : capture);

const STYLES = `
.eb-stage { border: 1px solid var(--border-color); border-left: 4px solid var(--eb-accent); border-radius: 8px;
  padding: 16px; margin-bottom: 14px; background: var(--surface-color); min-width: 0; }
.eb-stage, .eb-pipeline { --eb-accent: var(--color-rich-spring); }
[data-theme="light"] .eb-stage, [data-theme="light"] .eb-pipeline { --eb-accent: var(--primary-color); }
.eb-stage.eb-memory { border-left-color: var(--warning-color); }
.eb-stage h3 { font-size: 1.05rem; margin: 0 0 4px; color: var(--text-primary); }
.eb-stage h3 .eb-num { color: var(--eb-accent); margin-right: 8px; }
.eb-stage p { margin: 0 0 10px; color: var(--text-secondary); font-size: 0.95rem; }
.eb-stage p strong { color: var(--text-primary); }
.eb-text { font-family: Monaco, Consolas, monospace; font-size: 0.92rem; padding: 8px 12px; border-radius: 6px;
  background: var(--bg-color); border: 1px solid var(--border-color); color: var(--text-primary);
  overflow-wrap: anywhere; white-space: pre-wrap; max-height: 9em; overflow-y: auto; }
.eb-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 8px 0; }
.eb-chip { font-family: Monaco, Consolas, monospace; font-size: 0.85rem; padding: 3px 10px; border-radius: 6px;
  border: 1px solid var(--border-color); background: var(--bg-color); color: var(--text-primary); overflow-wrap: anywhere; }
.eb-chip small { color: var(--text-secondary); margin-left: 6px; font-family: inherit; }
.eb-chip.eb-on { border-color: var(--eb-accent); box-shadow: inset 0 0 0 1px var(--eb-accent); }
.eb-list { list-style: none; margin: 8px 0; padding: 0; }
.eb-list li { display: flex; gap: 10px; align-items: baseline; padding: 5px 8px; border-radius: 6px; color: var(--text-secondary);
  font-size: 0.92rem; overflow-wrap: anywhere; min-width: 0; }
.eb-list li > * { min-width: 0; }
.eb-list li.eb-on { background: var(--bg-color); color: var(--text-primary); box-shadow: inset 3px 0 0 var(--eb-accent); }
.eb-list code { color: inherit; font-size: 0.9rem; background: none; padding: 0; }
.eb-mark { flex: 0 0 auto; min-width: 1.2em; white-space: nowrap; text-align: center; font-weight: 700; }
.eb-list li.eb-on .eb-mark { color: var(--eb-accent); }
.eb-parts { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
.eb-part { border: 1px solid var(--border-color); border-radius: 6px; padding: 6px 10px; background: var(--bg-color);
  text-align: center; font-family: Monaco, Consolas, monospace; font-size: 0.85rem; max-width: 100%; }
.eb-part b { display: block; color: var(--text-secondary); font-weight: 500; }
.eb-part span { display: block; color: var(--text-primary); overflow-wrap: anywhere; max-height: 6em; overflow-y: auto; }
.eb-part i { display: block; font-size: 0.75rem; color: var(--text-secondary); font-style: normal; }
.eb-part.eb-on { border-color: var(--eb-accent); }
.eb-part.eb-on i { color: var(--eb-accent); }
.eb-templates label { display: flex; gap: 10px; align-items: baseline; padding: 5px 8px; border-radius: 6px; cursor: pointer;
  color: var(--text-secondary); font-size: 0.92rem; }
.eb-templates label > span { min-width: 0; overflow-wrap: anywhere; }
.eb-templates label:has(input:checked) { background: var(--bg-color); color: var(--text-primary); }
.eb-templates input { accent-color: var(--primary-light); }
.eb-goto { margin: 12px 0 0; padding: 12px; border-left: 3px solid var(--secondary-color); background: var(--bg-secondary); border-radius: 0 6px 6px 0; }
.eb-tag { font-size: 0.75rem; padding: 1px 8px; border-radius: 10px; border: 1px solid var(--warning-color); color: var(--text-primary); white-space: nowrap; }
.eb-response { font-size: 1.15rem; color: var(--text-primary); overflow-wrap: anywhere; }
.eb-pipeline { display: flex; flex-wrap: wrap; gap: 6px 4px; margin: 0 0 14px; font-size: 0.85rem; align-items: center; }
.eb-pipeline button { border: 1px solid var(--border-color); background: var(--surface-color); color: var(--text-primary);
  border-radius: 14px; padding: 4px 12px; cursor: pointer; font: inherit; }
.eb-pipeline button:hover { border-color: var(--eb-accent); }
.eb-stage details summary { cursor: pointer; color: var(--text-secondary); font-size: 0.92rem; }
`;

export class ElizaBreakdownRenderer {
  /**
   * @param {Object} options
   * @param {string} options.containerId - element that holds the stages
   * @param {string} options.memoryDisplayId - element that shows ELIZA's memory
   * @param {ElizaEngine} [options.engine]
   */
  constructor({ containerId = 'breakdown-steps', memoryDisplayId = 'memory-display', engine = null } = {}) {
    this.containerId = containerId;
    this.memoryDisplayId = memoryDisplayId;
    this.engine = engine;
    this.trace = null;
  }

  setEngine(engine) {
    this.engine = engine;
  }

  getContainer() {
    return document.getElementById(this.containerId);
  }

  renderMemoryStack() {
    const display = document.getElementById(this.memoryDisplayId);
    if (!display || !this.engine) return;
    const memory = this.engine.getMemoryStack();
    display.replaceChildren(memory.length === 0
      ? h('div', { class: 'memory-empty' }, h('span', {}, 'Empty. A sentence with "my" in it is usually saved here.'))
      : h('div', { class: 'memory-list' }, memory.map((item, i) =>
          h('div', { class: 'memory-item' },
            h('span', { class: 'memory-index' }, String(i + 1)),
            h('span', { class: 'memory-text' }, `"${item}"`),
            i === 0 && memory.length > 1 ? h('small', {}, 'recalled first') : null))));
  }

  /** Show the result of ElizaEngine.getDetailedBreakdown(). */
  displayBreakdown(breakdown) {
    this.displayTrace(breakdown.trace);
  }

  displayTrace(trace) {
    const container = this.getContainer();
    if (!container) return;
    if (!document.getElementById('eliza-breakdown-styles')) {
      document.head.append(h('style', { id: 'eliza-breakdown-styles' }, STYLES));
    }
    this.trace = trace;
    this.stageCount = 0;

    const stages = trace.isQuit ? this.quitStages(trace) : this.replyStages(trace);
    const short = stages.filter(s => s.dataset.short);
    const pipeline = h('nav', { class: 'eb-pipeline', 'aria-label': 'Pipeline stages' },
      h('span', {}, 'Input'),
      short.flatMap(stage => ['→', h('button', {
        type: 'button', onclick: () => stage.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, stage.dataset.short)]));
    container.replaceChildren(pipeline, ...stages);
  }

  stage(short, title, explanation, ...body) {
    this.stageCount++;
    return h('section', { class: 'breakdown-stage eb-stage', 'data-short': short },
      h('h3', {}, h('span', { class: 'eb-num' }, String(this.stageCount)), title),
      h('p', {}, explanation), ...body);
  }

  quitStages(trace) {
    return [
      this.stage('Quit word', 'Quit word', 'The whole input is one of the quit words, so ELIZA skips the rest of the pipeline and says goodbye with one of these, chosen at random.',
        h('ul', { class: 'eb-list' }, trace.farewells.map(f => h('li', {}, h('span', { class: 'eb-mark' }, '·'), h('span', {}, f))))),
      this.responseStage(trace)
    ];
  }

  replyStages(trace) {
    const stages = [this.preStage(trace.main), this.keywordStage(trace.main)];
    if (trace.recalled) {
      stages.push(this.testsStage(trace.main, false));
      stages.push(this.recallStage(trace));
      stages.push(this.preStage(trace.recalled.search, true), this.keywordStage(trace.recalled.search, true));
    }
    stages.push(this.testsStage(trace.active, trace.recalled !== null, trace));
    if (trace.active.match) stages.push(this.decomposeStage(trace.active.match));
    stages.push(this.reassembleStage(trace));
    stages.push(this.postStage(trace));
    stages.push(this.responseStage(trace));
    return stages.filter(Boolean);
  }

  preStage(search, recalled = false) {
    const { result, steps } = search.pre;
    return this.stage(recalled ? null : 'Pre-subs', recalled ? 'Pre-substitutions, on the memory' : 'Pre-substitutions',
      'Lowercase the text and swap in the spellings and words that the patterns expect.',
      h('div', { class: 'eb-text' }, search.input || '(nothing)'),
      h('div', { class: 'eb-row' }, '↓', steps.length === 0
        ? h('span', {}, 'No word here has a pre-substitution.')
        : steps.map(s => h('span', { class: 'eb-chip eb-on' }, `${s.from} → ${s.to}`))),
      h('div', { class: 'eb-text' }, result || '(nothing)'));
  }

  keywordStage(search, recalled = false) {
    const { clauses, match } = search;
    const rows = clauses.map(clause => {
      const index = clauses.indexOf(clause);
      const used = match && index === clauses.findIndex(c => c.text === match.clause);
      const usedIndex = match ? clauses.findIndex(c => c.text === match.clause) : clauses.length;
      const note = index > usedIndex ? 'never looked at' : clause.keywords.length === 0 ? 'no keywords' : null;
      return h('li', { class: used ? 'eb-on' : null },
        h('span', { class: 'eb-mark' }, used ? '✓' : '·'),
        h('div', {},
          h('div', {}, `"${clause.text.length > 300 ? clause.text.slice(0, 300) + '…' : clause.text}"`),
          h('div', { class: 'eb-row' }, note
            ? h('small', {}, note)
            : clause.keywords.map(k => h('span', { class: 'eb-chip' }, k.keyword, h('small', {}, `rank ${k.rank}`))))));
    });
    return this.stage(recalled ? null : 'Keywords', recalled ? 'Keywords, in the memory' : 'Keywords, ranked',
      ['Split the text into clauses at punctuation and at "but". In each clause, find the words that are keywords and sort them by rank, highest first. ',
        'Ties keep the order they were typed.'],
      rows.length ? h('ul', { class: 'eb-list' }, rows) : h('p', {}, 'There are no words to look at.'));
  }

  testsStage(search, recalled, trace = null) {
    const { tests, match } = search;
    const title = recalled ? 'Pattern matching, on the memory' : 'Pattern matching';
    const row = t => h('li', { class: t.chosen ? 'eb-on' : null },
      h('span', { class: 'eb-mark' }, t.matched ? '✓' : '✗'),
      h('span', {}, h('code', {}, `${t.keyword}: ${t.pattern}`), ' ',
        t.savesToMemory && t.matched && !recalled ? h('span', { class: 'eb-tag' }, 'saves to memory, keep going') : null,
        t.deadGoto ? h('span', { class: 'eb-tag' }, 'goto leads nowhere, keep going') : null,
        !t.matched ? h('small', {}, 'no match') : null));
    let list = null;
    if (tests.length > 7) {
      const key = tests.filter(t => t.matched);
      list = [h('ul', { class: 'eb-list' }, key.map(row)),
        h('details', {}, h('summary', {}, `Show all ${tests.length} patterns, in the order they were tried`),
          h('ul', { class: 'eb-list' }, tests.map(row)))];
    } else if (tests.length) {
      list = h('ul', { class: 'eb-list' }, tests.map(row));
    }

    let outcome;
    if (match) {
      const chosen = tests.findIndex(t => t.chosen) + 1;
      outcome = [`Try each keyword's patterns in order, starting with the highest rank, until one matches. ELIZA tried ${plural(tests.length, 'pattern')}; number ${chosen} answers. `,
        h('strong', {}, '*'), ' is any number of words (even none), ', h('strong', {}, '@group'), ' is any word in that synonym group.'];
    } else if (tests.length === 0) {
      outcome = 'There are no keywords, so there are no patterns to try.';
    } else {
      outcome = `ELIZA tried ${plural(tests.length, 'pattern')} and none of them matched.`;
    }
    const saved = trace && trace.saved !== null
      ? h('p', {}, h('span', { class: 'eb-tag' }, 'memory'), ' A pattern marked $ matched, so ELIZA also saved this input. It can come back later, when nothing else matches.')
      : null;
    return this.stage(recalled || trace === null ? null : 'Pattern match', title, outcome, list, saved);
  }

  recallStage(trace) {
    const others = trace.memoryBefore.length - 1;
    const stage = this.stage('Memory', 'Memory', 'Nothing matched, but ELIZA has something saved. It takes the oldest memory, removes it, and answers that instead of what was just typed.',
      h('div', { class: 'eb-text' }, trace.recalled.input),
      others > 0 ? h('p', {}, `${plural(others, 'memory', 'memories')} left for later.`) : null);
    stage.classList.add('eb-memory');
    return stage;
  }

  parts(patternParts, captures) {
    let n = 0;
    return h('div', { class: 'eb-parts' }, patternParts.map(part => {
      const captured = part === '*' || part.startsWith('@');
      const text = captured ? joined(captures[n]) : part;
      if (captured) n++;
      return h('div', { class: `eb-part${captured ? ' eb-on' : ''}` },
        h('b', {}, part), h('span', {}, text || '(empty)'), h('i', {}, captured ? `(${n})` : 'not kept'));
    }));
  }

  decomposeStage(match) {
    return this.stage('Decompose', 'Decomposition',
      'Line the clause up with the pattern. Each * and @group keeps the words it covers, numbered from left to right.',
      this.parts(match.matchResult.patternParts, match.matchResult.captures));
  }

  /** The responses of one pattern, with the one in use selected. Choosing another shows a "what if". */
  templates(selection, position) {
    const stale = !this.engine || this.trace.rules !== this.engine.rules;
    const name = `${this.containerId}-template-${position}`;
    return h('div', { class: 'eb-templates', role: 'radiogroup', 'aria-label': 'Response templates' },
      selection.templates.map((template, i) => h('label', {},
        h('input', {
          type: 'radio', name, value: i, checked: i === selection.index, disabled: stale,
          onchange: () => this.whatIf(selection.key, i, position)
        }),
        h('span', {}, template,
          i === this.actual(selection) ? h('small', {}, '  ← next in line') : null))),
      stale ? h('small', {}, 'The rules have changed since this reply, so other templates cannot be tried here.') : null);
  }

  /** The index this pattern would use without any "what if". */
  actual(selection) {
    return (this.trace.indicesBefore[selection.key] || 0) % selection.templates.length;
  }

  whatIf(key, index, position) {
    const { input, memoryBefore, indicesBefore, chosen = {} } = this.trace;
    const choose = { ...chosen, [key]: index };
    const trace = this.engine.trace(input, { memory: memoryBefore, indices: indicesBefore, choose });
    trace.chosen = choose;
    this.displayTrace(trace);
    const name = `${this.containerId}-template-${position}`;
    this.getContainer().querySelector(`input[name="${name}"]:checked`)?.focus({ preventScroll: true });
  }

  reassembleStage(trace) {
    const why = trace.fallback === 'xnone'
      ? ['Nothing matched', trace.recalled ? ', not even in memory' : ' and memory is empty', ', so ELIZA uses the special keyword ', h('strong', {}, 'xnone'), '. ']
      : trace.fallback ? 'Nothing matched and there is no "xnone" keyword, so ELIZA uses a fallback response. ' : null;
    const gotos = trace.gotos.map((g, i) => h('div', { class: 'eb-goto' },
      h('p', {}, h('strong', {}, `goto ${g.target}`), ` sends the same clause to the patterns of the keyword "${g.target}". `,
        h('code', {}, g.pattern), g.tests.length > 1 ? ` is the first that matches (${g.tests.length} tried).` : ' matches.'),
      this.parts(g.patternParts, g.captures),
      this.templates(g, i + 1)));
    return this.stage('Reassemble', 'Reassembly',
      [why, 'Take the next template in this pattern\'s list. ELIZA works through the list in order and starts over at the end, so it does not repeat itself right away. Pick another one to see what ELIZA would have said.'],
      this.templates(trace.selection, 0), ...gotos);
  }

  postStage(trace) {
    const used = trace.assembly.captures.filter(c => c.used);
    const rows = used.map(c => h('li', {},
      h('span', { class: 'eb-mark' }, `(${c.number})`),
      h('div', {},
        h('div', {}, `"${c.original}" → `, h('strong', {}, `"${c.reflected}"`)),
        h('div', { class: 'eb-row' }, c.steps.length
          ? c.steps.map(s => h('span', { class: 'eb-chip eb-on' }, `${s.from} → ${s.to}`))
          : h('small', {}, 'no word here has a post-substitution')))));
    const unchanged = used.length === 0;
    return this.stage('Post-subs', 'Post-substitutions',
      unchanged ? 'This template does not reuse any of your words, so there is nothing to swap.'
        : 'Swap points of view in the captured words (I ↔ you, my ↔ your), then drop them into the template. The template\'s own words never change.',
      h('div', { class: 'eb-text' }, trace.assembly.template),
      unchanged ? null : [h('ul', { class: 'eb-list' }, rows), h('div', { class: 'eb-text' }, trace.assembly.response)]);
  }

  responseStage(trace) {
    const whatIf = trace.chosen && [trace.selection, ...trace.gotos].some(s => s && s.index !== this.actual(s));
    return this.stage('Response', whatIf ? 'What ELIZA would have said' : 'ELIZA\'s response',
      whatIf ? 'You picked a different template above. This is not what ELIZA actually says next.'
        : trace.isQuit ? 'The conversation ends here.' : 'Tidy the spacing, capitalize the first letter, done.',
      h('div', { class: 'eb-response' }, trace.response),
      whatIf ? h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => {
        const { input, memoryBefore, indicesBefore } = this.trace;
        this.displayTrace(this.engine.trace(input, { memory: memoryBefore, indices: indicesBefore }));
      } }, 'Go back to the real reply') : null);
  }
}

