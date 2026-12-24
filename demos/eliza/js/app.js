/** Page logic: tabs, chat, rule breakdown and rule editor. */

import { ElizaEngine } from './eliza-engine.js';
import { ElizaBreakdownRenderer, h } from './eliza-breakdown-renderer.js';
import { RuleEditor } from './rule-editor.js';
import { isCrisis } from '../../shared/js/crisis.js';

const $ = id => document.getElementById(id);

const chatEngine = new ElizaEngine();
const traceEngine = new ElizaEngine(); // the breakdown tab's own state; same rules
const chatMemory = new ElizaBreakdownRenderer({ engine: chatEngine, memoryDisplayId: 'chat-memory' });
const breakdown = new ElizaBreakdownRenderer({ engine: traceEngine });
let editor;

// ----- theme -------------------------------------------------------------------

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('theme-icon').textContent = theme === 'dark' ? '\u{1F319}' : '\u2600\uFE0F';
}
setTheme(localStorage.getItem('theme') === 'light' ? 'light' : 'dark');
$('theme-toggle').addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', theme);
  setTheme(theme);
});

// ----- tabs --------------------------------------------------------------------

const tabs = [...document.querySelectorAll('.tab-button')];

function showTab(name) {
  for (const tab of tabs) {
    const active = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    $(`${tab.dataset.tab}-tab`).hidden = !active;
  }
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => showTab(tab.dataset.tab));
  tab.addEventListener('keydown', event => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = tabs[(i + step + tabs.length) % tabs.length];
    showTab(next.dataset.tab);
    next.focus();
  });
});

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ----- chat --------------------------------------------------------------------

function addMessage(who, text, ...details) {
  const messages = $('chat-messages');
  messages.append(h('div', { class: `message ${who}` },
    h('span', { class: 'visually-hidden' }, who === 'user' ? 'You: ' : 'ELIZA: '),
    h('div', { class: 'message-content' }, text),
    details.length ? h('div', { class: 'message-meta' }, details) : null));
  messages.scrollTop = messages.scrollHeight;
}

function addReply({ response, matchInfo, isQuit, trace }) {
  const details = [];
  if (isQuit) {
    details.push(h('span', {}, 'You said a quit word, so the session is over.'));
  } else {
    if (matchInfo.fromMemory) details.push(h('span', { class: 'match-info from-memory' }, `from memory: "${matchInfo.memoryInput}"`));
    details.push(h('span', { class: 'match-info', title: 'The keyword that produced this reply. The highest-ranked keyword in your sentence is tried first.' },
      matchInfo.keyword === 'xnone' ? 'no keyword matched' : `keyword: ${matchInfo.keyword} (rank ${matchInfo.rank})`));
  }
  details.push(h('button', { type: 'button', class: 'link-btn', onclick: () => showChatTrace(trace) }, 'How ELIZA got this'));
  addMessage('bot', response, ...details);
}

function setSessionOver(over) {
  $('chat-input').disabled = over;
  $('send-btn').disabled = over;
  $('chat-input').placeholder = over ? 'Press "Start over" for a new session' : 'Type a message to ELIZA';
}

function say(text) {
  if (!text.trim()) return;
  const crisis = isCrisis(text);
  $('crisis').hidden = !crisis;
  if (crisis) return;
  if ($('chat-input').disabled) startChat();
  $('starters').hidden = true;
  addMessage('user', text);
  const reply = chatEngine.getResponse(text);
  addReply(reply);
  setSessionOver(reply.isQuit);
  chatMemory.renderMemoryStack();
}

function startChat() {
  chatEngine.reset();
  $('chat-messages').replaceChildren();
  $('starters').hidden = false;
  setSessionOver(false);
  $('crisis').hidden = true;
  addMessage('bot', chatEngine.getGreeting());
  chatMemory.renderMemoryStack();
}

$('chat-form').addEventListener('submit', event => {
  event.preventDefault();
  const text = $('chat-input').value;
  $('chat-input').value = '';
  say(text);
});
$('clear-chat-btn').addEventListener('click', () => {
  startChat();
  $('chat-input').focus();
});
$('export-chat-btn').addEventListener('click', () => {
  download('eliza-conversation.json', JSON.stringify(chatEngine.exportConversation(), null, 2), 'application/json');
});
for (const button of document.querySelectorAll('[data-say]')) {
  button.addEventListener('click', () => {
    showTab('chat');
    say(button.dataset.say);
    if (!$('chat-form').contains(document.activeElement)) $('chat-messages').scrollIntoView({ block: 'nearest' });
  });
}

// ----- rule breakdown ------------------------------------------------------------

function showChatTrace(trace) {
  showTab('breakdown');
  breakdown.setEngine(chatEngine);
  breakdown.displayTrace(trace);
  $('breakdown-input').value = trace.input;
  $('breakdown-status').textContent = 'This is how ELIZA produced that reply in the chat. Press "Trace it" to run a sentence on its own.';
  $('breakdown-memory-section').hidden = true;
  $('tab-breakdown').scrollIntoView({ block: 'start' });
}

function traceSentence(text) {
  if (!text.trim()) {
    $('breakdown-status').textContent = 'Type a sentence first, or pick an example.';
    $('breakdown-input').focus();
    return;
  }
  const { trace } = traceEngine.getResponse(text);
  breakdown.setEngine(traceEngine);
  breakdown.displayTrace(trace);
  breakdown.renderMemoryStack();
  $('breakdown-memory-section').hidden = false;
  $('breakdown-status').textContent = '';
}

$('breakdown-form').addEventListener('submit', event => {
  event.preventDefault();
  traceSentence($('breakdown-input').value);
});
$('example-selector').addEventListener('change', event => {
  const text = event.target.value;
  if (!text) return;
  $('breakdown-input').value = text;
  traceSentence(text);
  event.target.value = '';
});
$('clear-memory-btn').addEventListener('click', () => {
  traceEngine.reset();
  breakdown.renderMemoryStack();
  $('breakdown-status').textContent = 'Memory is empty, and every response list starts from the top again.';
});

// ----- rule editor -----------------------------------------------------------------

let appliedRules;          // JSON text of the rules in use
let beforeLoad = null;     // the draft that a load replaced, for "Undo load"

function editorStatus(text, kind = '') {
  $('editor-status').textContent = text;
  $('editor-status').className = `status-line ${kind}`;
}

/** Same rules, whatever the order they are written in? */
function fingerprint(rules) {
  const flat = to => (Array.isArray(to) ? to.join(' ') : to);
  const pairs = object => Object.entries(object || {}).map(([from, to]) => [from, flat(to)]);
  return JSON.stringify([pairs(rules.preSubstitutions), pairs(rules.postSubstitutions), rules.synonyms || {},
    rules.quitWords, rules.initialGreetings, rules.finalGreetings, rules.fallbacks || [],
    rules.rules.map(r => [r.keyword, r.rank || 0, r.patterns]).sort((a, b) => b[1] - a[1])]);
}

/** Check the draft, run the test sentence on it, and show what is wrong with it. */
function refreshDraft() {
  if (!editor) return;
  const { rules, errors, warnings } = editor.read();
  const problems = [...errors.map(e => ['error', e]), ...warnings.map(w => ['warning', w])];
  $('editor-problems').replaceChildren(...problems.slice(0, 8).map(([kind, text]) =>
    h('li', { class: kind }, h('strong', {}, kind === 'error' ? 'Must fix: ' : 'Check: '), text)),
    ...(problems.length > 8 ? [h('li', {}, `... and ${problems.length - 8} more.`)] : []));
  $('apply-rules-btn').disabled = rules === null;

  const output = $('draft-output');
  const text = $('draft-input').value;
  if (!rules) {
    editorStatus('This draft cannot be used yet. The chat still runs on the last rules that worked.', 'error');
    output.replaceChildren('Fix the problem below to try the draft.');
    $('editor-stats').textContent = '';
    return;
  }

  const patterns = rules.rules.flatMap(r => r.patterns);
  $('editor-stats').textContent = `${rules.rules.length} keywords, ${patterns.length} patterns, ${patterns.flatMap(p => p.responses).length} responses`;
  editorStatus(fingerprint(rules) === appliedRules ? 'These are the rules ELIZA is using now.' : 'You have changes that ELIZA is not using yet.');

  const engine = new ElizaEngine();
  engine.updateRules(rules);
  if (!text.trim()) {
    output.replaceChildren('Type a sentence to see the reply.');
    return;
  }
  const { response, matchInfo, isQuit } = engine.trace(text);
  output.replaceChildren(h('strong', {}, response), h('small', {}, isQuit ? ' quit word'
    : matchInfo.keyword === 'fallback' || matchInfo.keyword === 'xnone' ? ' nothing matched'
      : ` ${matchInfo.keyword} (rank ${matchInfo.rank}): ${matchInfo.pattern}`));
}

let draftTimer;
const scheduleRefresh = () => {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(refreshDraft, 200);
};

function applyDraft() {
  const { rules, errors } = editor.read();
  if (errors.length) return refreshDraft();
  const copy = structuredClone(rules);
  chatEngine.updateRules(copy);
  traceEngine.updateRules(copy);
  appliedRules = fingerprint(rules);
  startChat();
  clearTimeout(draftTimer);
  refreshDraft();
  editorStatus('Done. ELIZA is using these rules, and the chat has started over.', 'success');
}

function replaceDraft(load, message) {
  const before = { text: $('rules-editor').value, mode: editor.mode, rules: editor.read().rules };
  try {
    load();
  } catch (error) {
    editorStatus(error.message, 'error');
    return;
  }
  beforeLoad = before;
  $('undo-load-btn').hidden = false;
  clearTimeout(draftTimer);
  refreshDraft();
  editorStatus(message);
}

$('apply-rules-btn').addEventListener('click', applyDraft);
$('draft-input').addEventListener('input', refreshDraft);
$('template-selector').addEventListener('change', event => {
  const { value, selectedOptions } = event.target;
  if (!value) return;
  const label = selectedOptions[0].textContent;
  event.target.value = '';
  replaceDraft(() => editor.loadStarter(value), `Loaded "${label}" into the editor. Press "Use these rules" to give them to ELIZA.`);
});
$('undo-load-btn').addEventListener('click', () => {
  if (beforeLoad.rules) editor.setRules(beforeLoad.rules);
  else $('rules-editor').value = beforeLoad.text;
  $('undo-load-btn').hidden = true;
  clearTimeout(draftTimer);
  refreshDraft();
});
$('import-btn').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async event => {
  const [file] = event.target.files;
  if (!file) return;
  const text = await file.text();
  event.target.value = '';
  replaceDraft(() => editor.importText(text), `Imported ${file.name}. Press "Use these rules" to give them to ELIZA.`);
});
for (const [button, type, name] of [['export-json-btn', 'json', 'eliza-rules.json'], ['export-txt-btn', 'txt', 'instructions.txt']]) {
  $(button).addEventListener('click', () => {
    try {
      download(name, editor.exportText(type), type === 'json' ? 'application/json' : 'text/plain');
      editorStatus(`Saved ${name}.`, 'success');
    } catch (error) {
      editorStatus(`Fix the draft before exporting it. ${error.message}`, 'error');
    }
  });
}
for (const mode of ['gui', 'json']) {
  $(`${mode}-mode-btn`).addEventListener('click', () => {
    const errors = editor.setMode(mode);
    clearTimeout(draftTimer);
    refreshDraft();
    if (errors.length) editorStatus('Fix the JSON before going back to the form, so that none of your edits are lost.', 'error');
  });
}

// ----- start -----------------------------------------------------------------------

async function start() {
  const query = new URLSearchParams(location.search);
  const tab = query.get('tab');
  showTab(tabs.some(t => t.dataset.tab === tab) ? tab : 'chat');
  try {
    await chatEngine.loadRules('data/eliza-rules.json');
  } catch (error) {
    console.error(error);
    $('load-error').textContent = 'ELIZA\'s rules did not load. Check your connection and reload the page.';
    $('load-error').hidden = false;
    setSessionOver(true);
    $('chat-input').placeholder = 'Not available';
    return;
  }
  const rules = chatEngine.getRulesAsJSON();
  await traceEngine.loadRules(rules);
  appliedRules = fingerprint(rules);
  editor = new RuleEditor(structuredClone(rules), { onEdit: scheduleRefresh });
  refreshDraft();
  startChat();
  breakdown.renderMemoryStack();

  // Links such as ?tab=breakdown&say=I+feel+sad open with a sentence already in place.
  const text = query.get('say');
  if (text && tab === 'breakdown') {
    $('breakdown-input').value = text;
    traceSentence(text);
  } else if (text) {
    say(text);
  } else {
    $('breakdown-input').value = 'I am sad about my mother';
    traceSentence('I am sad about my mother');
    traceEngine.reset();
  }
}

start();
