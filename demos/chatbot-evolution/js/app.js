/**
 * Page logic. Each chatbot has one conversation. "Ask all five", the Chat tab, and the
 * breakdown tab all add to it, so a breakdown always shows how a real reply came about.
 */

import { Eliza } from './eliza.js';
import { Parry } from './parry.js';
import { Alice } from './alice.js';
import { MODELS } from './neural-bot.js';
import { RemoteBot } from './remote.js';
import { RulesViewer } from './rules-viewer.js';
import { BOTS, isCrisis } from './bots.js';
import * as views from './views.js';
import { ElizaBreakdownRenderer, h } from '../../eliza/js/eliza-breakdown-renderer.js';
import { ModelStatus, detectDevice } from '../../shared/js/model-loader.js';

const $ = id => document.getElementById(id);

// ----- theme ---------------------------------------------------------------------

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

// ----- the chatbots ----------------------------------------------------------------

const engines = { eliza: new Eliza(), parry: new Parry(), alice: new Alice() };
for (const key of Object.keys(MODELS)) engines[key] = new RemoteBot(key, () => lost(key));

let aliceRules = null;
function loadAlice() {
    aliceRules ??= engines.alice.loadPatterns().catch(error => { aliceRules = null; throw error; });
    return aliceRules;
}

function elizaWhy(trace) {
    if (trace.isQuit) return 'You said a quit word, so ELIZA said goodbye.';
    const { keyword, rank, pattern, fromMemory, memoryInput } = trace.matchInfo;
    if (fromMemory) return `Nothing matched, so ELIZA went back to something you said earlier: "${memoryInput}".`;
    if (trace.fallback) return 'No keyword matched and its memory was empty, so ELIZA used a stock reply.';
    return `The keyword "${keyword}" (rank ${rank}) has a pattern that fits: ${pattern}`;
}

const elizaRenderer = new ElizaBreakdownRenderer({ engine: engines.eliza.engine, containerId: 'eliza-steps', memoryDisplayId: 'eliza-memory' });
let parryState;

/** For each bot: answer a message, explain it in a line, draw its breakdown, and show its state. */
const behavior = {
    eliza: {
        reply: text => engines.eliza.reply(text),
        why: elizaWhy,
        draw: trace => elizaRenderer.displayTrace(trace),
        state: () => h('div', { class: 'state-box' }, h('h4', {}, 'What ELIZA remembers now'), h('div', { id: 'eliza-memory' })),
        update: () => elizaRenderer.renderMemoryStack()
    },
    parry: {
        reply: async text => engines.parry.reply(text),
        why: views.parryWhy,
        draw: (trace, steps) => steps.replaceChildren(...views.parryStages(trace)),
        state: () => (parryState = new views.ParryState(engines.parry)).element,
        update: () => parryState.update()
    },
    alice: {
        reply: async text => { await loadAlice(); return engines.alice.reply(text); },
        why: views.aliceWhy,
        draw: (trace, steps) => steps.replaceChildren(...views.aliceStages(trace, engines.alice.rules.length)),
        state: () => h('div', { id: 'alice-state' }, views.aliceState(engines.alice)),
        update: () => $('alice-state').replaceChildren(views.aliceState(engines.alice))
    }
};
for (const key of Object.keys(MODELS)) {
    const info = BOTS.find(bot => bot.id === key);
    behavior[key] = {
        reply: (text, onText) => engines[key].reply(text, onText),
        why: views.neuralWhy,
        draw: (trace, steps) => steps.replaceChildren(...views.neuralStages(trace, info)),
        state: () => null,
        update: () => {}
    };
}

/** Show the note about getting help, instead of sending a message about suicide or self-harm to a bot. */
function stepIn(text) {
    const crisis = isCrisis(text);
    $('crisis').hidden = !crisis;
    if (crisis) $('crisis').scrollIntoView({ block: 'center' });
    return crisis;
}

// ----- sending messages ---------------------------------------------------------------

const queues = {};      // one conversation answers one message at a time; the neural bots share a queue
const resets = {};      // counts "Start over", so that late replies are dropped
const waiting = {};     // a question from "Ask all five" for a bot that is not loaded yet
const pending = {};     // messages not answered yet, per bot

function enqueue(id, job) {
    const lane = MODELS[id] ? 'neural' : id;
    const run = (queues[lane] || Promise.resolve()).then(job);
    queues[lane] = run.catch(() => {});
    return run;
}

/**
 * Send a message to one bot. `onUpdate` gets {text, trace?, error?}: more than once
 * while a neural bot is writing.
 */
async function send(id, text, onUpdate = () => {}) {
    if (stepIn(text)) return;
    const epoch = resets[id] || 0;
    const current = () => epoch === (resets[id] || 0);
    const bubble = addTurn(id, text);
    const update = state => { bubble(state); onUpdate(state); };
    pending[id] = (pending[id] || 0) + 1;
    showBusy(id);
    try {
        const trace = await enqueue(id, () => (current() ? behavior[id].reply(text, soFar => current() && update({ text: soFar })) : null));
        if (!current() || !trace) return onUpdate({ dropped: true });
        update({ text: trace.response, trace });
        drawBreakdown(id, trace, true);
        behavior[id].update();
    } catch (error) {
        console.error(`${id} could not answer:`, error);
        const reason = /fetch|HTTP|network/i.test(String(error?.message)) ? 'The rules could not be downloaded. Check your connection, then send your message again.'
            : `Something went wrong (${error?.message || error}). Send your message again, or reload the page.`;
        if (current()) update({ error: reason });
    } finally {
        pending[id]--;
        showBusy(id);
    }
}

function showBusy(id) {
    const stop = $(`${id}-stop`);
    if (stop) stop.hidden = !pending[id];
}

// ----- chat ----------------------------------------------------------------------------

const ui = {}; // per bot: {messages, steps, inputs, tabs, status}

const infoOf = id => BOTS.find(bot => bot.id === id);

function message(who, name, text, ...details) {
    const content = h('div', { class: 'message-content' }, text);
    const meta = h('div', { class: 'message-meta' }, details);
    return { content, meta, element: h('div', { class: `message ${who}` }, h('span', { class: 'visually-hidden' }, `${name}: `), content, meta) };
}

const scrollChat = id => { const { messages } = ui[id]; messages.scrollTop = messages.scrollHeight; };

function addTurn(id, text) {
    const { messages } = ui[id];
    const { name } = infoOf(id);
    const answer = message('bot', name, '…');
    answer.element.classList.add('writing');
    messages.append(message('user', 'You', text).element, answer.element);
    scrollChat(id);
    return ({ text: reply, trace, error }) => {
        answer.content.textContent = error || reply || '…';
        answer.element.classList.toggle('writing', !trace && !error);
        if (trace) answer.meta.replaceChildren(h('span', {}, behavior[id].why(trace)), howButton(id, trace));
        scrollChat(id);
    };
}

const howButton = (id, trace) => h('button', { type: 'button', class: 'link-btn', onclick: () => {
    drawBreakdown(id, trace);
    showBot(id, 'breakdown', true);
} }, `How ${infoOf(id).name} got this`);

function drawBreakdown(id, trace, latest = false) {
    const { steps, about } = ui[id];
    behavior[id].draw(trace, steps);
    about.replaceChildren(latest || trace === ui[id].last ? 'The latest reply, step by step. You said: ' : 'An earlier reply, step by step. You said: ', h('strong', {}, `"${trace.input.length > 120 ? `${trace.input.slice(0, 120)}…` : trace.input}"`));
    if (latest) ui[id].last = trace;
}

function startOver(id) {
    resets[id] = (resets[id] || 0) + 1;
    engines[id].reset();
    const { messages, steps, about } = ui[id];
    const { greeting, name } = infoOf(id);
    messages.replaceChildren();
    if (greeting) messages.append(message('bot', name, greeting).element);
    else messages.append(h('p', { class: 'hint' }, `Say something to ${name}.`));
    steps.replaceChildren(h('p', { class: 'empty' }, `Send ${name} a message to see every step behind its reply.`));
    about.textContent = '';
    ui[id].last = null;
    behavior[id].update();
}

// ----- building the page -----------------------------------------------------------------

function tabList(label, items, select) {
    const buttons = items.map(({ id, panel, content }) => h('button', {
        type: 'button', class: 'tab-button', role: 'tab', id: `tab-${panel}`, 'aria-controls': panel, onclick: () => select(id)
    }, content));
    buttons.forEach((button, i) => button.addEventListener('keydown', event => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const next = (i + step + items.length) % items.length;
        select(items[next].id);
        buttons[next].focus();
    }));
    const show = chosen => items.forEach(({ id, panel }, i) => {
        buttons[i].setAttribute('aria-selected', String(id === chosen));
        buttons[i].tabIndex = id === chosen ? 0 : -1;
        $(panel).hidden = id !== chosen;
    });
    return { buttons, show, element: h('div', { class: 'tabs', role: 'tablist', 'aria-label': label }, buttons) };
}

function messageForm(id, label, button) {
    const input = h('input', { type: 'text', class: 'text-input', placeholder: `Say something to ${infoOf(id).name}`, 'aria-label': label, autocomplete: 'off', maxlength: 500 });
    const submit = h('button', { type: 'submit', class: 'btn btn-primary' }, button);
    const form = h('form', { class: 'input-row', onsubmit: event => {
        event.preventDefault();
        const text = input.value.trim();
        ui[id].status.forEach(line => { line.textContent = text ? '' : 'Type a message first, or pick an example.'; });
        if (!text) return input.focus();
        input.value = '';
        send(id, text);
    } }, input, submit);
    return { form, input, submit };
}

const sizeOf = {}; // shown on the load buttons, for the device in use

function buildPanel(bot) {
    const { id, name } = bot;
    const chat = messageForm(id, `Message to ${name}`, 'Send');
    const trace = messageForm(id, `Message to ${name}, showing the steps`, 'Send');
    const examples = () => h('div', { class: 'chips' }, bot.examples.map(text => h('button', { type: 'button', class: 'chip-btn', onclick: () => sayTo(id, text) }, text)));
    const status = [h('p', { class: 'status-line', role: 'status' }), h('p', { class: 'status-line', role: 'status' })];
    const messages = h('div', { class: 'chat-messages', role: 'log', 'aria-live': 'polite', tabindex: 0, 'aria-label': `Conversation with ${name}` });
    const steps = h('div', { id: `${id}-steps` });
    const about = h('p', { class: 'about-trace' });
    ui[id] = { messages, steps, about, status, inputs: [chat.input, chat.submit, trace.input, trace.submit] };
    const restart = () => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => startOver(id) }, 'Start over');

    const tabs = [
        { id: 'chat', panel: `${id}-chat`, content: 'Chat', body: [messages, status[0], chat.form, examples(), h('p', { class: 'hint' }, bot.exampleHint),
            h('div', { class: 'button-row' }, restart(), bot.neural ? h('button', { type: 'button', class: 'btn btn-secondary btn-sm', id: `${id}-stop`, hidden: true, onclick: () => engines[id].stop() }, 'Stop writing') : null)] },
        { id: 'breakdown', panel: `${id}-breakdown`, content: bot.breakdown, body: [trace.form, examples(), status[1],
            h('div', { class: 'button-row' }, restart(), h('span', { class: 'hint' }, 'This is the same conversation as in the Chat tab.')), behavior[id].state(), about, steps] }
    ];
    if (id === 'alice') tabs.push({ id: 'rules', panel: 'alice-rules', content: 'Browse rules', body: [h('p', { class: 'hint' }, 'Loading the rules…')] });
    if (bot.facts) tabs.push({ id: 'model', panel: `${id}-model`, content: 'About the model', body: [h('div', { class: 'table-scroll' }, h('table', { class: 'facts' }, h('tbody', {}, bot.facts.map(([term, fact]) => h('tr', {}, h('th', { scope: 'row' }, term), h('td', {}, fact))))))] });

    const list = tabList(`Views of ${name}`, tabs, tab => showBot(id, tab));
    ui[id].tabs = list;
    return h('section', { class: 'panel bot-panel', id: `panel-${id}`, role: 'tabpanel', 'aria-labelledby': `tab-panel-${id}`, hidden: true },
        h('div', { class: 'bot-head' }, h('h3', {}, `${name} (${bot.year})`), h('span', { class: 'badge' }, bot.kind), h('span', { class: 'who' }, bot.who)),
        h('p', {}, bot.about, id === 'eliza' ? [' ', h('a', { href: '../eliza/' }, 'Open the ELIZA demo'), ' to edit its rules.'] : null),
        bot.note ? h('p', { class: 'note' }, bot.note) : null,
        bot.neural ? loadBox(id) : null,
        list.element, tabs.map(tab => h('div', { class: 'tab-content', id: tab.panel, role: 'tabpanel', 'aria-labelledby': `tab-${tab.panel}`, hidden: true }, tab.body)));
}

const openTab = {}; // the tab last open for each bot
let timeline;

function showBot(id, tab = openTab[id] || 'chat', scroll = false) {
    openTab[id] = tab;
    timeline.show(id);
    ui[id].tabs.show(tab);
    if (tab === 'rules' && !ui.rules) {
        ui.rules = true;
        loadAlice().then(() => new RulesViewer($('alice-rules'), engines.alice, text => sayTo('alice', text, 'breakdown'))).catch(() => {
            ui.rules = false;
            $('alice-rules').replaceChildren(h('p', { class: 'notice' }, 'The rules could not be downloaded. Check your connection, then open this tab again.'));
        });
    }
    scrollChat(id);
    if (scroll) $(`panel-${id}`).scrollIntoView({ block: 'start' });
}

/** Send a ready-made message to a bot, loading nothing without being asked. */
function sayTo(id, text, tab, scroll = false) {
    if (tab) showBot(id, tab, scroll || tab === 'breakdown' && $('alice-rules')?.hidden === false);
    if (MODELS[id] && !engines[id].isReady) {
        ui[id].status.forEach(line => { line.textContent = `Load ${infoOf(id).name} first (button above).`; });
        return;
    }
    ui[id].status.forEach(line => { line.textContent = ''; });
    send(id, text);
}

// ----- loading the neural bots -----------------------------------------------------------------

const loaders = {}; // per bot: the load boxes on the page
const loading = {};

function loadBox(id) {
    const button = h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => load(id) });
    const bar = h('div');
    const status = new ModelStatus(bar, { onRetry: () => load(id) });
    const text = h('span', {}, 'Runs on your device, not on a server.');
    const queued = h('span', { role: 'status', hidden: true }, 'Waiting for the other chatbot to finish first.');
    const box = { button, status, text, queued, element: h('div', { class: 'load-box' }, button, text, queued, bar) };
    (loaders[id] ??= []).push(box);
    paintLoad(id);
    return box.element;
}

function paintLoad(id) {
    for (const { button, text } of loaders[id] || []) {
        button.textContent = `Load ${infoOf(id).name} (${sizeOf[id]} MB)`;
        button.hidden = text.hidden = Boolean(loading[id]) || engines[id].isReady;
    }
    if (ui[id]) for (const element of ui[id].inputs) {
        element.disabled = !engines[id].isReady;
        if (element.tagName === 'INPUT') element.placeholder = engines[id].isReady ? `Say something to ${infoOf(id).name}` : `Load ${infoOf(id).name} first`;
    }
}

/** The browser ended a bot that was running, for instance to save memory. */
function lost(id) {
    startOver(id);
    paintLoad(id);
    loaders[id].forEach(box => box.status.element.replaceChildren());
    ui[id].status.forEach(line => { line.textContent = `${infoOf(id).name} stopped working. Load it again to go on.`; });
}

async function load(id) {
    if (loading[id]) return;
    loading[id] = true;
    paintLoad(id);
    const wait = on => loaders[id].forEach(box => { box.queued.hidden = !on; });
    const each = method => (...args) => loaders[id].forEach(box => box.status[method](...args));
    const status = Object.fromEntries(['start', 'progress', 'retrying', 'ready', 'fail'].map(method => [method, each(method)]));
    try {
        // In the shared queue, so that two models are never being started at once.
        wait(true);
        if (waiting[id]) cards[id].replaceChildren(h('p', { class: 'hint' }, `${infoOf(id).name} will answer when it has loaded.`));
        await enqueue(id, () => { wait(false); return engines[id].load(status); });
        ui[id].status.forEach(line => { line.textContent = ''; });
    } catch (error) {
        console.error(error); // the status line says what went wrong and offers to try again
        return;
    } finally {
        loading[id] = false;
        if (engines[id].isReady) paintLoad(id);
    }
    const question = waiting[id];
    delete waiting[id];
    if (question) question();
}

// ----- ask all five ------------------------------------------------------------------------------

const cards = {};
const emptyCard = neural => h('p', { class: 'hint' }, neural ? 'Learned its answers from text.' : 'Follows hand-written rules.');

function buildCard(bot) {
    const body = h('div', { class: 'card-body' }, emptyCard(bot.neural));
    cards[bot.id] = body;
    return h('article', { class: 'bot-card', 'aria-label': bot.name },
        h('h3', {}, h('button', { type: 'button', class: 'card-title', onclick: () => showBot(bot.id, undefined, true) }, bot.name), h('small', {}, String(bot.year))),
        bot.neural ? loadBox(bot.id) : null, body);
}

function askAll(text) {
    if (stepIn(text)) return;
    $('compare-input').value = text;
    let missing = 0;
    for (const { id, name } of BOTS) {
        const answer = h('p', { class: 'card-answer writing' }, '…');
        const meta = h('div', { class: 'message-meta' });
        const ask = () => send(id, text, ({ text: reply, trace, error, dropped }) => {
            answer.textContent = dropped ? '(You started over before the reply was finished.)' : error || reply || '…';
            answer.classList.toggle('writing', !trace && !error && !dropped );
            if (trace) meta.replaceChildren(h('span', {}, behavior[id].why(trace)), howButton(id, trace));
        });
        if (MODELS[id] && !engines[id].isReady) {
            missing++;
            waiting[id] = () => { cards[id].replaceChildren(answer, meta); ask(); };
            cards[id].replaceChildren(h('p', { class: 'hint' }, loading[id] ? `${name} will answer when it has loaded.` : `Load ${name} and it will answer this too.`));
        } else {
            cards[id].replaceChildren(answer, meta);
            ask();
        }
    }
    $('compare-status').replaceChildren('You said: ', h('strong', {}, `"${text}"`), missing ? ' The neural bots answer once you load them.' : '');
}

$('compare-reset').addEventListener('click', () => {
    for (const { id, neural } of BOTS) {
        delete waiting[id];
        startOver(id);
        cards[id].replaceChildren(emptyCard(neural));
    }
    $('compare-status').textContent = 'All five have forgotten your conversation.';
});

$('compare-form').addEventListener('submit', event => {
    event.preventDefault();
    const text = $('compare-input').value.trim();
    if (!text) {
        $('compare-status').textContent = 'Type a message first, or pick an example.';
        $('compare-input').focus();
        return;
    }
    askAll(text);
    $('compare-input').select();
});

// ----- the table of differences --------------------------------------------------------------------

function buildTable() {
    const { rules } = engines.eliza.engine;
    const patterns = rules.reduce((sum, rule) => sum + rule.patterns.length, 0);
    const responses = rules.reduce((sum, rule) => sum + rule.patterns.reduce((n, p) => n + p.responses.length, 0), 0);
    const size = {
        eliza: rules.length ? `${rules.length} keywords, ${patterns} patterns, ${responses} responses` : '…',
        parry: `${engines.parry.trace('').tested.length - 1} topics (this small version)`,
        alice: engines.alice.rules.length ? `${engines.alice.rules.length.toLocaleString('en-US')} rules` : 'More than 41,000 rules',
        blenderbot: '90 million parameters', smollm: '135 million parameters'
    };
    $('comparison-table').replaceChildren(
        h('thead', {}, h('tr', {}, ['Chatbot', 'Where its answers come from', 'Size', 'What it remembers', 'How it picks its words'].map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, BOTS.map(({ id, name, year, table }) => h('tr', {},
            h('th', { scope: 'row' }, `${name} (${year})`), h('td', {}, table.source), h('td', {}, size[id]), h('td', {}, table.memory), h('td', {}, table.picks)))));
}

// ----- start ------------------------------------------------------------------------------------------

for (const id of Object.keys(MODELS)) sizeOf[id] = MODELS[id].megabytes.webgpu;
$('compare-grid').append(...BOTS.map(buildCard));
$('compare-examples').append(...['Hello, how are you today?', 'I am sad about my exam', 'What is the capital of France?', 'Tell me about the mafia', 'Are you a real person?', 'Colorless green ideas sleep furiously']
    .map(text => h('button', { type: 'button', class: 'chip-btn', onclick: () => askAll(text) }, text)));
$('bot-panels').append(...BOTS.map(buildPanel));
timeline = tabList('Chatbots by year', BOTS.map(({ id, name, year }) => ({ id, panel: `panel-${id}`, content: [h('span', { class: 'year' }, String(year)), h('span', {}, name)] })), id => showBot(id));
$('timeline').replaceWith(timeline.element);
timeline.element.classList.add('timeline');
for (const { id } of BOTS) startOver(id);
for (const id of Object.keys(MODELS)) paintLoad(id);
buildTable();
showBot('eliza');

for (const button of document.querySelectorAll('[data-ask]')) button.addEventListener('click', () => {
    askAll(button.dataset.ask);
    $('compare').scrollIntoView({ block: 'start' });
});
for (const button of document.querySelectorAll('[data-say]')) button.addEventListener('click', () => {
    sayTo(button.dataset.bot, button.dataset.say, button.dataset.tab, true);
});

detectDevice().then(device => {
    for (const id of Object.keys(MODELS)) {
        sizeOf[id] = MODELS[id].megabytes[device];
        paintLoad(id);
    }
});

Promise.all([engines.eliza.ensureInitialized(), loadAlice()]).then(buildTable).catch(error => {
    console.error(error);
    $('load-error').hidden = false;
    $('load-error').textContent = 'Some of the chatbots\' rules could not be downloaded. Check your connection; they will be fetched again when you send a message.';
});

// Links can open a bot and send a message: ?bot=parry&tab=breakdown&say=Do+you+like+horses%3F
const params = new URLSearchParams(location.search);
const wanted = infoOf(params.get('bot'));
if (wanted) {
    const tab = $(`${wanted.id}-${params.get('tab')}`) ? params.get('tab') : 'chat';
    showBot(wanted.id, tab, true);
    if (params.get('say')) sayTo(wanted.id, params.get('say').slice(0, 500), tab, true);
} else if (params.get('ask')) {
    askAll(params.get('ask').slice(0, 500));
}
