/**
 * Pattern matcher: the string operations ELIZA is made of.
 *
 * Everything here is a pure function of its arguments. The order in which these
 * operations run (and everything ELIZA remembers) lives in eliza-engine.js.
 */

const EDGE_PUNCTUATION = /^["'([{,:;!.?]+|[,:;!.?"')\]}]+$/g;
const CLAUSE_END = /[,:;!.?]["')\]}]*$/;

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Look up an own property, so user text such as "constructor" is never found by accident. */
function own(object, key) {
  return object && Object.prototype.hasOwnProperty.call(object, key) ? object[key] : undefined;
}

export class PatternMatcher {
  constructor() {
    // A clause ends at any of these. "but" counts as a clause separator too.
    this.punctuation = [',', ':', ';', '!', '.', '?', 'but'];
  }

  /**
   * Lowercase, straighten curly quotes (phones and word processors type them),
   * and put a space after punctuation that runs into the next word ("sad.my").
   */
  normalize(text) {
    return String(text)
      .toLowerCase()
      .replace(/[‘’ʼ]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/…/g, '...')
      .replace(/([,:;!?.])(?=\p{L})/gu, '$1 ');
  }

  /** Remove punctuation from the edges of a word. */
  stripPunctuation(word) {
    return word.replace(EDGE_PUNCTUATION, '');
  }

  /** Split text into words with no edge punctuation. */
  words(text) {
    return this.normalize(text).split(/\s+/).map(w => this.stripPunctuation(w)).filter(Boolean);
  }

  /**
   * Split input into clauses at punctuation and at the word "but".
   * @returns {string[]}
   */
  splitIntoClauses(input) {
    const clauses = [];
    let current = [];
    const finish = () => {
      if (current.length > 0) clauses.push(current.join(' '));
      current = [];
    };
    for (const word of this.normalize(input).split(/\s+/)) {
      const bare = this.stripPunctuation(word);
      if (bare === 'but') {
        finish();
        continue;
      }
      if (bare) current.push(bare);
      if (CLAUSE_END.test(word)) finish();
    }
    finish();
    return clauses;
  }

  /**
   * Replace whole words in one pass, so a replacement is never replaced again
   * (otherwise "you" -> "me" followed by "me" -> "you" would undo itself).
   */
  substitute(text, substitutions) {
    const table = new Map();
    for (const [from, to] of Object.entries(substitutions || {})) {
      const key = this.normalize(from).trim();
      if (key) table.set(key, Array.isArray(to) ? to.join(' ') : String(to));
    }
    if (table.size === 0) return { result: text, steps: [] };

    const keys = [...table.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp);
    const wholeWord = new RegExp(
      `(?<![\\p{L}\\p{N}_]|[\\p{L}\\p{N}]')(?:${keys.join('|')})(?![\\p{L}\\p{N}_]|'[\\p{L}\\p{N}])`, 'gu');

    const used = new Map();
    const result = text.replace(wholeWord, found => {
      const to = table.get(found);
      used.set(found, to);
      return to;
    });
    const steps = [...used].map(([from, to]) => ({ from, to, before: text, after: result }));
    return { result, steps };
  }

  /** Pre-substitutions: normalize what the user typed. */
  applyPreSubstitutions(text, substitutions) {
    return this.substitute(this.normalize(text), substitutions);
  }

  /** Post-substitutions: swap points of view in the captured text. */
  applyPostSubstitutions(text, substitutions) {
    return this.substitute(this.normalize(text), substitutions);
  }

  /**
   * Compare one input word with one pattern word.
   * @returns {'exact'|'synonym'|false}
   */
  matchWord(word, patternPart, synonyms) {
    if (patternPart.startsWith('@')) {
      const group = patternPart.substring(1);
      const members = own(synonyms, group);
      if (!Array.isArray(members)) return false;
      return word === group || members.some(m => this.normalize(m) === word) ? 'synonym' : false;
    }
    return word === patternPart ? 'exact' : false;
  }

  /**
   * Match input against a decomposition pattern.
   *
   * "*" matches zero or more words and "@group" matches one word from a synonym
   * group; both are captured, in order. Plain words must be present but are not
   * captured. When there is a choice, earlier wildcards take as few words as possible.
   *
   * @returns {{matched: boolean, captures?: string[][], pattern: string, patternParts: string[]}}
   */
  matchPattern(input, pattern, synonyms = {}) {
    const words = this.words(input);
    const patternParts = this.normalize(pattern).split(/\s+/).filter(Boolean);
    const deadEnds = new Set(); // (word, part) positions known to fail: keeps this fast on long input

    const matchFrom = (w, p) => {
      if (p === patternParts.length) return w === words.length ? [] : null;
      const key = w * (patternParts.length + 1) + p;
      if (deadEnds.has(key)) return null;

      if (patternParts[p] === '*') {
        for (let end = w; end <= words.length; end++) {
          const rest = matchFrom(end, p + 1);
          if (rest) return [words.slice(w, end), ...rest];
        }
      } else if (w < words.length) {
        const kind = this.matchWord(words[w], patternParts[p], synonyms);
        const rest = kind && matchFrom(w + 1, p + 1);
        if (rest) return kind === 'synonym' ? [[words[w]], ...rest] : rest;
      }
      deadEnds.add(key);
      return null;
    };

    const captures = matchFrom(0, 0);
    return captures
      ? { matched: true, captures, pattern, patternParts }
      : { matched: false, pattern, patternParts };
  }

  /** Does this pattern save to memory? Written "$ pattern", or { save: true }. */
  checkMemorySave(patternObj) {
    const text = patternObj.pattern.trim();
    if (text.startsWith('$')) return { shouldSave: true, patternStr: text.substring(1).trim() };
    return { shouldSave: patternObj.save === true, patternStr: text };
  }

  /**
   * Find the keywords in one clause, highest rank first.
   * Keywords with equal rank stay in the order they were typed.
   * @returns {{keyword: string, rank: number, rule: Object}[]}
   */
  findKeywords(clause, rules) {
    const byKeyword = new Map(rules.map(rule => [this.normalize(rule.keyword).trim(), rule]));
    return [...new Set(this.words(clause))]
      .filter(word => byKeyword.has(word))
      .map(word => ({ keyword: word, rank: Number(byKeyword.get(word).rank) || 0, rule: byKeyword.get(word) }))
      .sort((a, b) => b.rank - a.rank);
  }

  /**
   * Search clause by clause, keyword by keyword (highest rank first), pattern by
   * pattern (in the order written) for the pattern that produces the reply.
   *
   * A "$" pattern saves the input to memory and the search then carries on, so the
   * reply comes from the next pattern that matches. If nothing after it matches, the
   * "$" pattern answers as well. When recalling a memory it is the other way round:
   * the "$" pattern is the one that answers.
   *
   * @param {Object} options
   * @param {boolean} options.recalling - input is a memory being recalled
   * @param {(rule, pattern, matchResult, clause) => boolean} options.accept - may
   *   refuse a match (for example a goto that leads nowhere); the search continues
   * @param {Object[]} options.log - if given, every pattern tested is appended to it
   * @returns {Object|null}
   */
  findMatchingRule(input, rules, synonyms, { recalling = false, accept = () => true, log = [] } = {}) {
    for (const clause of this.splitIntoClauses(input)) {
      const found = this.findKeywords(clause, rules);
      const allTestedRules = found.map(f => f.rule);

      for (const { keyword, rank, rule } of found) {
        let memory = null; // the "$" pattern that matched, if any

        for (const pattern of rule.patterns) {
          const { shouldSave, patternStr } = this.checkMemorySave(pattern);
          const matchResult = this.matchPattern(clause, patternStr, synonyms);
          const entry = {
            clause, keyword, rank, pattern: pattern.pattern, patternStr,
            matched: matchResult.matched, captures: matchResult.captures || [],
            savesToMemory: shouldSave, chosen: false
          };
          log.push(entry);
          if (!matchResult.matched) continue;

          if (shouldSave && !recalling) {
            memory = memory || { pattern, matchResult, entry };
            continue;
          }
          if (!accept(rule, pattern, matchResult, clause)) continue;
          entry.chosen = true;
          return { rule, pattern, matchResult, clause, allTestedRules, shouldSave: memory !== null };
        }

        if (memory && accept(rule, memory.pattern, memory.matchResult, clause)) {
          memory.entry.chosen = true;
          return { rule, pattern: memory.pattern, matchResult: memory.matchResult, clause, allTestedRules, shouldSave: true };
        }
      }
    }
    return null;
  }

  /**
   * Fill a reassembly template: (1), (2), ... become the captured text after
   * post-substitutions. Only captured text is changed, never the template's own words.
   */
  assembleResponse(template, captures, postSubstitutions) {
    const reflected = captures.map((capture, i) => {
      const original = Array.isArray(capture) ? capture.join(' ') : String(capture);
      const { result, steps } = this.applyPostSubstitutions(original, postSubstitutions);
      return { number: i + 1, original, reflected: result, steps, used: template.includes(`(${i + 1})`) };
    });
    const response = template.replace(/\((\d+)\)/g, (slot, n) =>
      reflected[n - 1] ? reflected[n - 1].reflected : slot);
    // lowercaseMarkers is always empty; kept so older callers that loop over it still work.
    return { response, captures: reflected, lowercaseMarkers: [] };
  }

  /** Tidy spacing and punctuation, and capitalize the first letter. */
  formatResponse(text) {
    const tidy = text
      .replace(/\s+/g, ' ')
      .replace(/\s+([.!?,;:])/g, '$1')
      .replace(/([.!?])[.!?]+/g, '$1')
      .trim();
    return tidy.charAt(0).toUpperCase() + tidy.slice(1);
  }
}
