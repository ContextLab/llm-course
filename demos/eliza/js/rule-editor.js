/**
 * Rule editor: a draft of the rules that can be edited in a form or as JSON.
 * Nothing reaches the chat until apply() accepts the draft.
 */

import { validateRules, parseInstructions, formatInstructions } from './rules-format.js';
import { h } from './eliza-breakdown-renderer.js';

const STARTERS = {
  minimal: {
    preSubstitutions: { "i'm": 'i am' },
    postSubstitutions: { i: 'you', you: 'I', me: 'you', my: 'your', your: 'my', am: 'are' },
    synonyms: {},
    quitWords: ['bye', 'goodbye'],
    initialGreetings: ['Hello. How are you?'],
    finalGreetings: ['Goodbye.'],
    fallbacks: [],
    rules: [
      { keyword: 'xnone', rank: 0, patterns: [{ pattern: '*', responses: ['Tell me more.', 'I see.', 'Go on.'] }] },
      { keyword: 'hello', rank: 1, patterns: [{ pattern: '*', responses: ['Hello! What would you like to talk about?', 'Hi there!'] }] },
      { keyword: 'i', rank: 0, patterns: [
        { pattern: '* i feel *', responses: ['Why do you feel (2)?', 'Tell me more about feeling (2).'] },
        { pattern: '* i am *', responses: ['Why are you (2)?', 'How long have you been (2)?'] }
      ] }
    ]
  },
  pizza: {
    preSubstitutions: { "i'd": 'i', "i'll": 'i' },
    postSubstitutions: { i: 'you', my: 'your', me: 'you', your: 'our' },
    synonyms: { topping: ['cheese', 'mushrooms', 'pepperoni', 'pineapple', 'olives'], want: ['need', 'order', 'like'] },
    quitWords: ['bye', 'done'],
    initialGreetings: ["Tony's Pizza. What can I get you?"],
    finalGreetings: ['Ready in twenty minutes.'],
    fallbacks: [],
    rules: [
      { keyword: 'xnone', rank: 0, patterns: [{ pattern: '*', responses: ['And what would you like on your pizza?', 'Anything else?'] }] },
      { keyword: 'no', rank: 5, patterns: [{ pattern: '* no @topping *', responses: ['Hold the (2). Got it.'] }, { pattern: '*', responses: ['OK. Anything else?'] }] },
      { keyword: 'i', rank: 1, patterns: [
        { pattern: '* i @want * @topping *', responses: ['One pizza with (4), coming up. What size?', '(4), good choice. Anything else?'] },
        { pattern: '* i @want *', responses: ['Did you say (3)? We only make pizza.'] }
      ] }
    ]
  }
};

const MODES = ['gui', 'json'];

export class RuleEditor {
  /**
   * @param {Object} rules - the rules to start from, also what "reset" returns to
   * @param {Object} callbacks
   * @param {() => void} callbacks.onEdit - called after every change to the draft
   */
  constructor(rules, { onEdit = () => {} } = {}) {
    this.defaults = JSON.stringify(rules);
    this.onEdit = onEdit;
    this.mode = 'gui';
    this.json = document.getElementById('rules-editor');
    this.json.addEventListener('input', () => this.onEdit());
    document.getElementById('editor-gui-mode').addEventListener('input', () => this.onEdit());
    this.setupNavigation();
    this.setRules(rules);
  }

  // ----- draft in, draft out -------------------------------------------------

  /** Replace the draft. */
  setRules(rules) {
    this.json.value = JSON.stringify(rules, null, 2);
    this.drawForm(rules);
    this.onEdit();
  }

  /**
   * Read and check the draft.
   * @returns {{rules: Object|null, errors: string[], warnings: string[]}}
   */
  read() {
    let rules;
    let skipped = [];
    if (this.mode === 'gui') {
      ({ rules, skipped } = this.readForm());
    } else {
      try {
        rules = JSON.parse(this.json.value);
      } catch (error) {
        return { rules: null, errors: [this.describeSyntaxError(error)], warnings: [] };
      }
    }
    const { errors, warnings } = validateRules(rules);
    return { rules: errors.length ? null : rules, errors, warnings: [...skipped, ...warnings] };
  }

  describeSyntaxError(error) {
    const position = /position (\d+)/.exec(error.message);
    const line = position ? this.json.value.slice(0, Number(position[1])).split('\n').length : null;
    return `This is not valid JSON${line ? ` (near line ${line})` : ''}: ${error.message.replace(/ in JSON at.*$/s, '')}. Look for a missing comma, quote or bracket.`;
  }

  /**
   * Switch between the form and JSON. Refused while the JSON is broken, so that
   * no edits are lost.
   * @returns {string[]} errors; empty if the switch happened
   */
  setMode(mode) {
    if (mode !== this.mode) {
      if (mode === 'gui') {
        const { rules, errors } = this.read();
        if (errors.length) return errors;
        this.drawForm(rules);
      } else {
        this.json.value = JSON.stringify(this.readForm().rules, null, 2);
      }
      this.mode = mode;
    }
    for (const m of MODES) {
      document.getElementById(`${m}-mode-btn`).setAttribute('aria-pressed', String(m === mode));
      document.getElementById(`editor-${m}-mode`).hidden = m !== mode;
    }
    this.onEdit();
    return [];
  }

  /** Load the course rules ("default") or a small starter set. */
  loadStarter(name) {
    this.setRules(name === 'default' ? JSON.parse(this.defaults) : structuredClone(STARTERS[name]));
  }

  /** Load rules from text: JSON, or the instructions.txt format. Throws if it cannot be read. */
  importText(text) {
    let rules;
    if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
      try {
        rules = JSON.parse(text);
      } catch (error) {
        throw new Error(`The file is not valid JSON: ${error.message}`);
      }
    } else {
      rules = parseInstructions(text);
    }
    const { errors } = validateRules(rules);
    if (errors.length) throw new Error(errors.slice(0, 3).join(' '));
    this.setRules(rules);
  }

  /** The draft as a file. @param {'json'|'txt'} type */
  exportText(type) {
    const { rules, errors } = this.read();
    if (errors.length) throw new Error(errors.slice(0, 3).join(' '));
    return type === 'txt' ? formatInstructions(rules) : JSON.stringify(rules, null, 2);
  }

  // ----- the form --------------------------------------------------------------

  setupNavigation() {
    const items = [...document.querySelectorAll('.step-nav-item')];
    for (const item of items) {
      item.addEventListener('click', () => {
        for (const other of items) {
          other.setAttribute('aria-pressed', String(other === item));
          document.getElementById(`section-${other.dataset.section}`).hidden = other !== item;
        }
      });
    }
    const add = (button, list, make) => document.getElementById(button).addEventListener('click', () => {
      const row = make();
      document.getElementById(list).append(row);
      row.querySelector('input').focus();
      this.onEdit();
    });
    add('add-pre-sub-btn', 'pre-sub-list', () => this.substitutionRow('', ''));
    add('add-post-sub-btn', 'post-sub-list', () => this.substitutionRow('', ''));
    add('add-synonym-btn', 'synonym-list', () => this.synonymRow('', []));
    add('add-greeting-btn', 'greetings-list', () => this.textRow('', 'Greeting'));
    add('add-farewell-btn', 'farewells-list', () => this.textRow('', 'Farewell'));
    document.getElementById('add-keyword-btn').addEventListener('click', () => {
      this.filter.value = '';
      this.applyFilter();
      const card = this.keywordCard({ keyword: '', rank: 0, patterns: [{ pattern: '*', responses: [''] }] }, true);
      document.getElementById('keyword-list').prepend(card);
      card.querySelector('.keyword-name-input').focus();
      this.onEdit();
    });
    this.filter = document.getElementById('keyword-filter');
    this.filter.addEventListener('input', event => {
      event.stopPropagation();
      this.applyFilter();
    });
  }

  applyFilter() {
    const wanted = this.filter.value.trim().toLowerCase();
    let shown = 0;
    for (const card of document.querySelectorAll('.keyword-card')) {
      const text = [...card.querySelectorAll('input[type=text]')].map(i => i.value.toLowerCase()).join('\n');
      card.hidden = wanted !== '' && !text.includes(wanted);
      if (!card.hidden) shown++;
    }
    document.getElementById('keyword-filter-count').textContent = wanted ? `${shown} found` : '';
  }

  drawForm(rules) {
    const fill = (id, rows) => document.getElementById(id).replaceChildren(...rows);
    const pairs = object => Object.entries(object || {}).map(([from, to]) => this.substitutionRow(from, Array.isArray(to) ? to.join(' ') : to));
    fill('pre-sub-list', pairs(rules.preSubstitutions));
    fill('post-sub-list', pairs(rules.postSubstitutions));
    fill('synonym-list', Object.entries(rules.synonyms || {}).map(([group, words]) => this.synonymRow(group, words)));
    fill('greetings-list', (rules.initialGreetings || []).map(t => this.textRow(t, 'Greeting')));
    fill('farewells-list', (rules.finalGreetings || []).map(t => this.textRow(t, 'Farewell')));
    fill('quit-words-editor', [this.wordList(rules.quitWords || [], 'quit word')]);
    const sorted = [...rules.rules].sort((a, b) => (b.rank || 0) - (a.rank || 0));
    fill('keyword-list', sorted.map(rule => this.keywordCard(rule)));
    this.fallbacks = rules.fallbacks || []; // no form for these: xnone replaces them
    if (this.filter) this.applyFilter();
  }

  removeButton(label, target) {
    return h('button', {
      type: 'button', class: 'delete-btn', title: label, 'aria-label': label,
      onclick: () => { target().remove(); this.onEdit(); }
    }, '×');
  }

  substitutionRow(from, to) {
    const row = h('div', { class: 'substitution-item' },
      h('input', { type: 'text', class: 'sub-from', value: from, placeholder: 'word', 'aria-label': 'Replace this word' }),
      h('span', { 'aria-hidden': 'true' }, '→'),
      h('input', { type: 'text', class: 'sub-to', value: to, placeholder: 'replacement', 'aria-label': 'With this' }),
      this.removeButton('Delete substitution', () => row));
    return row;
  }

  textRow(text, label) {
    const row = h('div', { class: 'message-item' },
      h('input', { type: 'text', value: text, placeholder: label, 'aria-label': label }),
      this.removeButton(`Delete ${label.toLowerCase()}`, () => row));
    return row;
  }

  /** An editable list of words. A typed word is added on Enter or when the box loses focus. */
  wordList(words, label) {
    const chip = word => {
      const el = h('span', { class: 'word-chip', 'data-word': word }, word, this.removeButton(`Remove "${word}"`, () => el));
      return el;
    };
    const input = h('input', { type: 'text', class: 'add-word-input', placeholder: '+ add a word', 'aria-label': `Add a ${label}` });
    const add = () => {
      const word = input.value.trim().toLowerCase();
      if (!word) return;
      input.before(chip(word));
      input.value = '';
      this.onEdit();
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
    input.addEventListener('change', add);
    return h('div', { class: 'word-list' }, words.map(chip), input);
  }

  synonymRow(group, words) {
    const row = h('div', { class: 'synonym-item' },
      h('div', { class: 'synonym-header' }, h('span', {}, '@'),
        h('input', { type: 'text', class: 'synonym-name', value: group, placeholder: 'group name', 'aria-label': 'Synonym group name' }),
        this.removeButton('Delete synonym group', () => row)),
      this.wordList(words, 'synonym'));
    return row;
  }

  responseRow(text) {
    const row = h('div', { class: 'response-item' },
      h('input', { type: 'text', class: 'response-input', value: text, placeholder: 'What ELIZA says. (1), (2)... insert captured words.', 'aria-label': 'Response template' }),
      this.removeButton('Delete response', () => row));
    return row;
  }

  patternBlock({ pattern, responses, save }) {
    const saves = save === true || pattern.trim().startsWith('$');
    const list = h('div', { class: 'responses-list' }, responses.map(r => this.responseRow(r)));
    const block = h('div', { class: 'pattern-item' },
      h('div', { class: 'pattern-header' },
        h('label', {}, 'Pattern ', h('input', { type: 'text', class: 'pattern-input', value: pattern.trim().replace(/^\$\s*/, ''), placeholder: '* i feel *' })),
        h('label', { class: 'memory-checkbox-label', title: 'Same as writing $ in front of the pattern: save the input, keep looking for a reply, and use the responses below when the memory comes back.' },
          h('input', { type: 'checkbox', class: 'memory-checkbox', checked: saves }), ' saves to memory ($)'),
        this.removeButton('Delete pattern', () => block)),
      list,
      h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => {
        const row = this.responseRow('');
        list.append(row);
        row.querySelector('input').focus();
      } }, '+ Response'));
    return block;
  }

  keywordCard(rule, open = false) {
    const patterns = h('div', { class: 'pattern-list' }, rule.patterns.map(p => this.patternBlock(p)));
    const content = h('div', { class: 'keyword-content', hidden: !open }, patterns,
      h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => {
        const block = this.patternBlock({ pattern: '', responses: [''] });
        patterns.append(block);
        block.querySelector('.pattern-input').focus();
      } }, '+ Pattern'));
    const toggle = h('button', { type: 'button', class: 'keyword-toggle', 'aria-expanded': String(open), 'aria-label': 'Show patterns', onclick: () => {
      content.hidden = !content.hidden;
      toggle.setAttribute('aria-expanded', String(!content.hidden));
    } }, `${rule.patterns.length} pattern${rule.patterns.length === 1 ? '' : 's'}`);
    const card = h('div', { class: 'keyword-card' },
      h('div', { class: 'keyword-header' },
        h('input', { type: 'text', class: 'keyword-name-input', value: rule.keyword, placeholder: 'keyword', 'aria-label': 'Keyword' }),
        h('label', { class: 'keyword-rank' }, 'Rank ', h('input', { type: 'number', class: 'keyword-rank-input', value: rule.rank || 0, step: 1 })),
        toggle,
        this.removeButton('Delete keyword', () => card)),
      content);
    return card;
  }

  /** Read the form. Rows that are not filled in are left out and reported. */
  readForm() {
    const skipped = [];
    const all = (selector, root = document) => [...root.querySelectorAll(selector)];
    const value = (root, selector) => root.querySelector(selector).value.trim();

    const pairs = (list, name) => {
      const result = {};
      for (const row of all(`#${list} .substitution-item`)) {
        const from = value(row, '.sub-from');
        const to = value(row, '.sub-to');
        if (from && to) result[from.toLowerCase()] = to;
        else if (from || to) skipped.push(`${name} "${from || '?'}" → "${to || '?'}" is incomplete, so it is left out.`);
      }
      return result;
    };
    const wordsIn = root => all('.word-chip', root).map(chip => chip.dataset.word);
    const texts = list => all(`#${list} input`).map(i => i.value.trim()).filter(Boolean);

    const synonyms = {};
    for (const row of all('#synonym-list .synonym-item')) {
      const group = value(row, '.synonym-name').toLowerCase();
      if (group) synonyms[group] = wordsIn(row);
      else if (wordsIn(row).length) skipped.push('A synonym group has no name, so it is left out.');
    }

    const rules = [];
    for (const card of all('.keyword-card')) {
      const keyword = value(card, '.keyword-name-input').toLowerCase();
      const patterns = [];
      for (const block of all('.pattern-item', card)) {
        const text = value(block, '.pattern-input').replace(/^\$\s*/, '');
        const responses = all('.response-input', block).map(i => i.value.trim()).filter(Boolean);
        if (text && responses.length) {
          patterns.push({ pattern: block.querySelector('.memory-checkbox').checked ? `$ ${text}` : text, responses });
        } else {
          skipped.push(`Keyword "${keyword || '?'}": pattern "${text || '?'}" needs ${text ? 'a response' : 'some text'}, so it is left out.`);
        }
      }
      if (keyword && patterns.length) {
        rules.push({ keyword, rank: Number(value(card, '.keyword-rank-input')) || 0, patterns });
      } else {
        skipped.push(`Keyword "${keyword || '?'}" is not finished, so it is left out.`);
      }
    }

    return {
      skipped,
      rules: {
        preSubstitutions: pairs('pre-sub-list', 'Pre-substitution'),
        postSubstitutions: pairs('post-sub-list', 'Post-substitution'),
        synonyms,
        quitWords: wordsIn(document.getElementById('quit-words-editor')),
        initialGreetings: texts('greetings-list'),
        finalGreetings: texts('farewells-list'),
        fallbacks: this.fallbacks,
        rules
      }
    };
  }
}
