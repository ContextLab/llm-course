/**
 * Rule files: checking them, and reading and writing the plain-text format used by
 * the course's instructions.txt (Assignment 1).
 */

const isText = value => typeof value === 'string' && value.trim() !== '';
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** "$ * my *" -> "* my *" */
const patternText = p => p.pattern.trim().replace(/^\$\s*/, '');

/**
 * Check a rule set.
 * Errors mean the rules cannot be used. Warnings mean they work, but probably not
 * the way the author intended.
 * @returns {{errors: string[], warnings: string[]}}
 */
export function validateRules(data) {
  const errors = [];
  const warnings = [];
  if (!isObject(data)) return { errors: ['The rules must be a JSON object: { "rules": [ ... ] }.'], warnings };
  if (!Array.isArray(data.rules)) return { errors: ['The rules need a "rules" list.'], warnings };

  for (const name of ['preSubstitutions', 'postSubstitutions']) {
    if (data[name] === undefined) continue;
    if (!isObject(data[name])) {
      errors.push(`"${name}" must be an object such as { "dont": "don't" }.`);
      continue;
    }
    for (const [from, to] of Object.entries(data[name])) {
      const ok = isText(to) || (Array.isArray(to) && to.length > 0 && to.every(isText));
      if (!ok) errors.push(`"${name}": the replacement for "${from}" must be text.`);
    }
  }

  const synonyms = isObject(data.synonyms) ? data.synonyms : {};
  if (data.synonyms !== undefined && !isObject(data.synonyms)) {
    errors.push('"synonyms" must be an object such as { "sad": ["unhappy", "sick"] }.');
  }
  for (const [group, words] of Object.entries(synonyms)) {
    if (!Array.isArray(words) || !words.every(isText)) errors.push(`Synonym group "${group}" must be a list of words.`);
  }

  for (const name of ['quitWords', 'initialGreetings', 'finalGreetings', 'fallbacks']) {
    if (data[name] !== undefined && !(Array.isArray(data[name]) && data[name].every(isText))) {
      errors.push(`"${name}" must be a list of text.`);
    }
  }

  const keywords = new Set();
  data.rules.forEach((rule, i) => {
    if (!isObject(rule) || !isText(rule.keyword)) {
      errors.push(`Rule ${i + 1} has no keyword.`);
      return;
    }
    const name = `Keyword "${rule.keyword}"`;
    const keyword = rule.keyword.trim().toLowerCase();
    if (keywords.has(keyword)) warnings.push(`${name} appears twice; only the last one is used.`);
    keywords.add(keyword);
    if (/\s/.test(keyword)) warnings.push(`${name} has more than one word, so it never matches. Use one word, and put the rest in a pattern.`);
    if (rule.rank !== undefined && !Number.isFinite(rule.rank)) errors.push(`${name}: the rank must be a number.`);
    if (!Array.isArray(rule.patterns) || rule.patterns.length === 0) {
      errors.push(`${name} has no patterns.`);
      return;
    }
    let caughtBy = null;
    rule.patterns.forEach((p, j) => {
      if (!isObject(p) || !isText(p.pattern) || !patternText(p)) {
        errors.push(`${name}: pattern ${j + 1} is empty.`);
        return;
      }
      const label = `${name}, pattern "${p.pattern}"`;
      if (!Array.isArray(p.responses) || p.responses.length === 0 || !p.responses.every(isText)) {
        errors.push(`${label}: needs at least one response, and none can be blank.`);
        return;
      }
      const parts = patternText(p).split(/\s+/);
      const groups = parts.filter(part => part === '*' || part.startsWith('@')).length;
      for (const part of parts) {
        if (part.startsWith('@') && !own(synonyms, part.slice(1).toLowerCase())) {
          warnings.push(`${label}: there is no synonym group called "${part.slice(1)}", so it never matches.`);
        } else if (part !== '*' && part.includes('*')) {
          warnings.push(`${label}: put spaces around "*" ("${part}" is read as one word).`);
        }
      }
      for (const response of p.responses) {
        for (const [, n] of response.matchAll(/\((\d+)\)/g)) {
          if (Number(n) < 1 || Number(n) > groups) {
            warnings.push(`${label}: "${response}" uses (${n}), but the pattern only captures ${groups} part${groups === 1 ? '' : 's'}.`);
          }
        }
      }
      if (caughtBy) warnings.push(`${label}: never reached, because "${caughtBy}" comes first and matches everything.`);
      const saves = p.pattern.trim().startsWith('$') || p.save === true;
      if (patternText(p) === '*' && !saves) caughtBy = p.pattern;
    });
  });

  if (errors.length === 0) {
    for (const rule of data.rules) {
      for (const p of rule.patterns) {
        for (const response of p.responses) {
          const target = gotoTarget(response);
          if (target && !keywords.has(target)) {
            warnings.push(`Keyword "${rule.keyword}": "${response}" points to a keyword that does not exist, so ELIZA skips it.`);
          }
        }
      }
    }
    if (!keywords.has('xnone') && !(data.fallbacks || []).length) {
      warnings.push('There is no "xnone" keyword and no fallback, so ELIZA says "Please go on." when nothing matches.');
    }
  }
  return { errors, warnings };
}

/** "goto what" -> "what"; anything else -> null */
export function gotoTarget(template) {
  const match = /^goto\s+(\S+)\s*$/i.exec(template.trim());
  return match ? match[1].toLowerCase() : null;
}

/** Read the instructions.txt format. Throws an Error that names the line it could not read. */
export function parseInstructions(text) {
  const data = {
    preSubstitutions: {}, postSubstitutions: {}, synonyms: {}, quitWords: [],
    initialGreetings: [], finalGreetings: [], fallbacks: [], rules: []
  };
  text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const fail = why => { throw new Error(`Line ${i + 1} ("${line.slice(0, 40)}"): ${why}`); };
    const match = /^(\w+)\s*:\s*(.*)$/.exec(line);
    if (!match) fail('expected something like "key: remember 5".');
    const [, type, value] = match;
    if (!value) fail('nothing after the colon.');
    const [first, ...rest] = value.split(/\s+/);
    const rule = data.rules[data.rules.length - 1];
    const pattern = rule && rule.patterns[rule.patterns.length - 1];

    switch (type) {
      case 'initial': data.initialGreetings.push(value); break;
      case 'final': data.finalGreetings.push(value); break;
      case 'quit': data.quitWords.push(value); break;
      case 'pre':
      case 'post':
        if (rest.length === 0) fail('expected a word and its replacement.');
        data[`${type}Substitutions`][first] = rest.join(' ');
        break;
      case 'synon': data.synonyms[first] = rest; break;
      case 'key': {
        const rank = rest.length ? Number(rest[0]) : 0;
        if (!Number.isFinite(rank)) fail('the rank after the keyword must be a number.');
        data.rules.push({ keyword: first, rank, patterns: [] });
        break;
      }
      case 'decomp':
        if (!rule) fail('a "decomp" line must come after a "key" line.');
        rule.patterns.push({ pattern: value, responses: [] });
        break;
      case 'reasmb':
        if (!pattern) fail('a "reasmb" line must come after a "decomp" line.');
        pattern.responses.push(value);
        break;
      default: fail(`"${type}:" is not a known line type.`);
    }
  });
  return data;
}

/** Write rules in the instructions.txt format. (That format has no place for "fallbacks".) */
export function formatInstructions(data) {
  const lines = [];
  const textOf = to => (Array.isArray(to) ? to.join(' ') : to);
  for (const text of data.initialGreetings || []) lines.push(`initial: ${text}`);
  for (const text of data.finalGreetings || []) lines.push(`final: ${text}`);
  for (const word of data.quitWords || []) lines.push(`quit: ${word}`);
  for (const [from, to] of Object.entries(data.preSubstitutions || {})) lines.push(`pre: ${from} ${textOf(to)}`);
  for (const [from, to] of Object.entries(data.postSubstitutions || {})) lines.push(`post: ${from} ${textOf(to)}`);
  for (const [group, words] of Object.entries(data.synonyms || {})) lines.push(`synon: ${[group, ...words].join(' ')}`);
  for (const rule of data.rules) {
    lines.push(`key: ${rule.keyword}${rule.rank ? ` ${rule.rank}` : ''}`);
    for (const p of rule.patterns) {
      lines.push(`  decomp: ${p.save === true && !p.pattern.startsWith('$') ? '$ ' : ''}${p.pattern}`);
      for (const response of p.responses) lines.push(`    reasmb: ${response}`);
    }
  }
  return lines.join('\n') + '\n';
}
