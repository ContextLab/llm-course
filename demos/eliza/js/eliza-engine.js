/**
 * ELIZA engine: runs the pipeline and keeps the conversation's state.
 *
 * trace() works out a reply and records every step without changing anything.
 * getResponse() calls trace() and then commits the changes (memory, position in
 * each response list, history). The rule breakdown shows the same trace, so what it
 * displays is what actually happened.
 */

import { PatternMatcher } from './pattern-matcher.js';
import { validateRules, gotoTarget } from './rules-format.js';

const MAX_GOTOS = 10;
const MAX_MEMORIES = 20;
const LAST_RESORT = 'Please go on.';

const pick = list => list[Math.floor(Math.random() * list.length)];

export class ElizaEngine {
  constructor() {
    this.patternMatcher = new PatternMatcher();
    this.rules = [];
    this.preSubstitutions = {};
    this.postSubstitutions = {};
    this.synonyms = {};
    this.quitWords = [];
    this.initialGreetings = [];
    this.finalGreetings = [];
    this.fallbacks = [];
    this.conversationHistory = [];
    this.memoryStack = [];     // inputs saved by "$" patterns, oldest first
    this.responseIndices = {}; // which response each pattern gives next
  }

  /** Load rules from an object or a URL. */
  async loadRules(rulesData) {
    if (typeof rulesData === 'string') {
      const response = await fetch(rulesData);
      if (response.ok === false) throw new Error(`Could not load ${rulesData} (HTTP ${response.status}).`);
      rulesData = await response.json();
    }
    this.preSubstitutions = rulesData.preSubstitutions || {};
    this.postSubstitutions = rulesData.postSubstitutions || {};
    this.synonyms = rulesData.synonyms || {};
    this.quitWords = rulesData.quitWords || [];
    this.initialGreetings = rulesData.initialGreetings || ['Hello.'];
    this.finalGreetings = rulesData.finalGreetings || ['Goodbye.'];
    this.fallbacks = rulesData.fallbacks || [LAST_RESORT];
    this.rules = rulesData.rules || [];
    return true;
  }

  record(type, text, extra = {}) {
    this.conversationHistory.push({ type, text, timestamp: Date.now(), ...extra });
  }

  getGreeting() {
    const greeting = this.patternMatcher.formatResponse(pick(this.initialGreetings.length ? this.initialGreetings : ['Hello.']));
    this.record('bot', greeting);
    return greeting;
  }

  /** Quit words must be the whole input ("Goodbye!" counts, "goodbye for now" does not). */
  isQuitWord(input) {
    const said = this.patternMatcher.words(input).join(' ');
    return said !== '' && this.quitWords.some(word => this.patternMatcher.words(word).join(' ') === said);
  }

  /**
   * Work out the reply to an input and record every step. Changes nothing.
   *
   * @param {string} input
   * @param {Object} [options]
   * @param {string[]} [options.memory] - memories to use instead of the engine's own
   * @param {Object} [options.indices] - response positions to use instead of the engine's own
   * @param {Object} [options.choose] - "what if": { patternKey: responseIndex }
   */
  trace(input, { memory = this.memoryStack, indices = this.responseIndices, choose = {} } = {}) {
    const matcher = this.patternMatcher;
    const trace = {
      input,
      rules: this.rules,
      memoryBefore: [...memory],
      memoryAfter: [...memory],
      indicesBefore: { ...indices },
      indicesAfter: { ...indices },
      isQuit: this.isQuitWord(input),
      main: null,     // the search on what the user typed
      recalled: null, // the memory that was used instead, if any: { input, search }
      saved: null,    // the input that was saved to memory, if any
      fallback: null, // 'xnone' or 'fallbacks' when nothing matched
      selection: null, gotos: [], assembly: null, response: '', matchInfo: null
    };

    if (trace.isQuit) {
      const farewells = this.finalGreetings.length ? this.finalGreetings : ['Goodbye.'];
      trace.farewells = farewells;
      trace.response = matcher.formatResponse(pick(farewells));
      return trace;
    }

    // Take the next response of a pattern and move its position along.
    const next = (keyword, pattern) => {
      const key = `${keyword}:${pattern.pattern}`;
      const count = pattern.responses.length;
      const index = Object.hasOwn(choose, key) ? choose[key] : (trace.indicesAfter[key] || 0) % count;
      trace.indicesAfter[key] = (index + 1) % count;
      return { key, keyword, pattern: pattern.pattern, templates: pattern.responses, index, template: pattern.responses[index] };
    };

    // Follow "goto keyword" until it gives a real template; null if it leads nowhere.
    const resolve = (keyword, pattern, matchResult, clause) => {
      const before = { ...trace.indicesAfter };
      const selection = next(keyword, pattern);
      const gotos = [];
      let { template } = selection;
      let captures = matchResult.captures;
      for (let target = gotoTarget(template); target; target = gotoTarget(template)) {
        const rule = this.rules.find(r => r.keyword.trim().toLowerCase() === target);
        const tests = [];
        let hit = null;
        for (const candidate of rule && gotos.length < MAX_GOTOS ? rule.patterns : []) {
          const { patternStr } = matcher.checkMemorySave(candidate);
          const result = matcher.matchPattern(clause, patternStr, this.synonyms);
          tests.push({ pattern: candidate.pattern, matched: result.matched, captures: result.captures || [] });
          if (result.matched) { hit = { candidate, result }; break; }
        }
        if (!hit) {
          trace.indicesAfter = before;
          return null;
        }
        const step = next(target, hit.candidate);
        gotos.push({ ...step, target, tests, captures: hit.result.captures, patternParts: hit.result.patternParts });
        template = step.template;
        captures = hit.result.captures;
      }
      return { selection, gotos, template, captures };
    };

    const search = (text, recalling) => {
      const pre = matcher.applyPreSubstitutions(text, this.preSubstitutions);
      const clauses = matcher.splitIntoClauses(pre.result).map(clause => ({
        text: clause, keywords: matcher.findKeywords(clause, this.rules)
      }));
      const tests = [];
      let resolved = null;
      const match = matcher.findMatchingRule(pre.result, this.rules, this.synonyms, {
        recalling,
        log: tests,
        accept: (rule, pattern, matchResult, clause) => {
          resolved = resolve(rule.keyword, pattern, matchResult, clause);
          if (!resolved) tests[tests.length - 1].deadGoto = true;
          return resolved !== null;
        }
      });
      return { input: text, pre, clauses, tests, match, resolved };
    };

    trace.main = search(input, false);
    let active = trace.main;

    if (active.match) {
      if (active.match.shouldSave) {
        trace.saved = input;
        trace.memoryAfter.push(input);
        if (trace.memoryAfter.length > MAX_MEMORIES) trace.memoryAfter.shift();
      }
    } else if (trace.memoryAfter.length > 0) {
      // Nothing matched: bring back the oldest memory (first in, first out).
      const memoryInput = trace.memoryAfter.shift();
      active = search(memoryInput, true);
      trace.recalled = { input: memoryInput, search: active };
    }

    let resolved = active.resolved;
    let source = active.match && {
      keyword: active.match.rule.keyword, pattern: active.match.pattern.pattern,
      rank: Number(active.match.rule.rank) || 0, captures: active.match.matchResult.captures
    };

    if (!active.match) {
      const xnone = this.rules.find(r => r.keyword.trim().toLowerCase() === 'xnone');
      const text = active.pre.result;
      const everything = { captures: [matcher.words(text)], patternParts: ['*'] };
      resolved = xnone ? resolve('xnone', xnone.patterns[0], everything, text) : null;
      trace.fallback = resolved ? 'xnone' : 'fallbacks';
      if (!resolved) {
        const responses = this.fallbacks.length ? this.fallbacks : [LAST_RESORT];
        resolved = { selection: next('fallback', { pattern: 'none', responses }), gotos: [], captures: [] };
        resolved.template = resolved.selection.template;
      }
      source = { keyword: resolved.selection.keyword, pattern: resolved.selection.pattern, rank: 0, captures: [] };
    }

    trace.active = active;
    trace.selection = resolved.selection;
    trace.gotos = resolved.gotos;
    trace.assembly = matcher.assembleResponse(resolved.template, resolved.captures, this.postSubstitutions);
    trace.assembly.template = resolved.template;
    trace.response = matcher.formatResponse(trace.assembly.response);
    trace.matchInfo = { ...source, template: resolved.template };
    if (trace.gotos.length) trace.matchInfo.gotoKeyword = trace.gotos[trace.gotos.length - 1].target;
    if (trace.recalled && !trace.fallback) {
      trace.matchInfo.fromMemory = true;
      trace.matchInfo.memoryInput = trace.recalled.input;
    }
    return trace;
  }

  /**
   * Reply to the user.
   * @param {string} userInput
   * @param {boolean} [saveOverride] - true: do not save this input to memory
   * @returns {{response: string, matchInfo?: Object, isQuit: boolean, trace: Object}}
   */
  getResponse(userInput, saveOverride = false) {
    const trace = this.trace(userInput);
    if (saveOverride && trace.saved !== null) {
      trace.saved = null;
      trace.memoryAfter = [...trace.memoryBefore];
    }
    this.memoryStack = [...trace.memoryAfter];
    this.responseIndices = { ...trace.indicesAfter };
    this.record('user', userInput);
    if (trace.isQuit) {
      this.record('bot', trace.response);
      return { response: trace.response, isQuit: true, trace };
    }
    this.record('bot', trace.response, { matchInfo: trace.matchInfo });
    return { response: trace.response, matchInfo: trace.matchInfo, isQuit: false, trace };
  }

  /**
   * Preview of what ELIZA would say next, for ElizaBreakdownRenderer. Changes nothing:
   * a caller that wants the input remembered calls saveToMemory() when shouldSave is set.
   */
  getDetailedBreakdown(userInput) {
    const trace = this.trace(userInput);
    return {
      trace,
      originalInput: userInput,
      finalResponse: trace.response,
      memoryStack: trace.memoryBefore,
      matchedRule: trace.active?.match?.rule || null,
      matchedPattern: trace.active?.match?.pattern || null,
      shouldSave: trace.saved !== null,
      usingMemory: trace.recalled !== null
    };
  }

  /** Forget the conversation, but keep the rules. */
  reset() {
    this.conversationHistory = [];
    this.memoryStack = [];
    this.responseIndices = {};
  }

  getHistory() {
    return this.conversationHistory;
  }

  getMemoryStack() {
    return [...this.memoryStack];
  }

  clearMemory() {
    this.memoryStack = [];
  }

  saveToMemory(input) {
    this.memoryStack.push(input);
    if (this.memoryStack.length > MAX_MEMORIES) this.memoryStack.shift();
  }

  exportConversation() {
    return {
      timestamp: Date.now(),
      messages: this.conversationHistory,
      messageCount: this.conversationHistory.length
    };
  }

  /**
   * Replace the rules. Invalid rules are refused and the current ones stay in place.
   * Parts that are left out keep their current value.
   * @returns {{success: boolean, error?: string, errors: string[], warnings: string[]}}
   */
  updateRules(newRulesData) {
    const { errors, warnings } = validateRules(newRulesData);
    if (errors.length > 0) return { success: false, error: errors.join(' '), errors, warnings };
    for (const part of Object.keys(this.getRulesAsJSON())) {
      if (newRulesData[part] !== undefined) this[part] = newRulesData[part];
    }
    this.responseIndices = {};
    return { success: true, errors, warnings };
  }

  getRulesAsJSON() {
    return {
      preSubstitutions: this.preSubstitutions,
      postSubstitutions: this.postSubstitutions,
      synonyms: this.synonyms,
      quitWords: this.quitWords,
      initialGreetings: this.initialGreetings,
      finalGreetings: this.finalGreetings,
      fallbacks: this.fallbacks,
      rules: this.rules
    };
  }
}
