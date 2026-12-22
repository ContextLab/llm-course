/** GPT playground: the shared parts of the page (model, prompt, settings, tabs). Activities live in views/. */
import { ModelStatus } from '../../shared/js/model-loader.js';
import { h, pills } from './draw.js';
import { BASE, MAX_TOKENS, WRITERS } from './models.js';
import { LanguageModel } from './remote.js';
import { NEUTRAL } from './sampling.js';
import { settingsPanel } from './settings.js';
import { chooseView } from './views/choose.js';
import { compareView } from './views/compare.js';
import { examplesView } from './views/examples.js';
import { surpriseView } from './views/surprise.js';
import { triesView } from './views/tries.js';
import { writeView } from './views/write.js';

const $ = (id) => document.getElementById(id);

const EXAMPLES = ['the robots will bring', 'Monday, Tuesday, Wednesday,', 'Once upon a time, a small dragon', 'I like my coffee with cream and', 'My favorite thing about winter is', 'I love snow. I love snow. I love'];

const buttons = [], stops = [];
let model = null;
let running = null; // { stopped, cancel } while an activity runs
let retry = null;

const status = new ModelStatus($('model-status'), { onRetry: () => retry?.() });
const clearStatus = () => { $('model-status').replaceChildren(); delete $('model-status').dataset.state; };

const page = {
    settings: { ...NEUTRAL },
    seed: 1,
    prompt: EXAMPLES[0],
    writer: BASE,
    get busy() { return running !== null; },
    isLoaded: (spec) => model?.spec === spec && !model.closed,

    say(text) {
        $('message').textContent = text;
        $('message').hidden = !text;
    },

    /** The prompt, or an error that explains what is wrong with it. */
    text() {
        if (!page.prompt.trim()) throw new Notice('Type some text for the model to continue.');
        return page.prompt;
    },

    encode(m, text) {
        if (!text.trim()) throw new Notice('Type some text first.');
        const ids = m.encode(text);
        if (ids.length > MAX_TOKENS) throw new Notice(`That is ${ids.length} tokens. Please use ${MAX_TOKENS} or fewer.`);
        return ids;
    },

    /** Get a model into memory, replacing the one that is there. */
    async load(spec, run) {
        if (page.isLoaded(spec)) return model;
        model?.close();
        model = null;
        const opening = LanguageModel.open(spec, status, (cancel) => { run.cancel = cancel; });
        try {
            model = await opening;
        } catch (error) {
            if (run.stopped) throw new Notice('Stopped. Files that finished downloading are kept.');
            console.warn(error);
            status.fail(spec.name, error);
            throw new Notice('');
        } finally {
            run.cancel = null;
        }
        downloaded.add(spec);
        status.ready(spec.name, model.device);
        refresh();
        return model;
    },

    /** Run one activity at a time. `task(model, run)` should return soon after run.stopped becomes true. */
    async run(spec, task) {
        if (running) return;
        const run = running = { stopped: false, cancel: null };
        retry = () => page.run(spec, task);
        const pressed = document.activeElement; // it is disabled during the run, which takes the keyboard focus away
        page.say('');
        updateButtons();
        try {
            await task(await page.load(spec, run), run);
        } catch (error) {
            if (error instanceof Notice) {
                page.say(error.message);
                if (run.stopped) clearStatus();
            } else {
                console.error(error);
                page.say(`The model stopped with an error: ${error.message}. Press the button to start it again.`);
                model?.close();
                model = null;
                clearStatus();
            }
        } finally {
            running = null;
            updateButtons();
            refresh();
            if (document.activeElement === document.body && pressed.isConnected) pressed.focus({ preventScroll: true });
        }
    },

    /** A button that needs a model. Its label shows the size of the download, if there is one. */
    action(label, spec, task, style = 'btn-primary', needs = () => [spec()]) {
        const button = h('button', { type: 'button', className: `btn ${style}`, onclick: () => page.run(spec(), task) });
        const specs = Array.isArray(needs) ? () => needs : needs;
        buttons.push(() => {
            const megabytes = specs().filter((s) => !downloaded.has(s)).reduce((sum, s) => sum + s.megabytes, 0);
            button.textContent = label() + (megabytes ? ` (${megabytes} MB)` : '');
            button.disabled = running !== null;
        });
        return button;
    },

    stopButton() {
        const button = h('button', { type: 'button', className: 'btn btn-secondary', hidden: true, onclick: stop }, 'Stop');
        stops.push(button);
        return button;
    }
};

/** A message for the student, as opposed to a fault in the program. */
class Notice extends Error {}
const downloaded = new Set();

function stop() {
    if (!running) return;
    running.stopped = true;
    running.cancel?.();
}

function updateButtons() {
    buttons.forEach((update) => update());
    for (const button of stops) button.hidden = !running;
    $('stop-loading').hidden = !running;
    $('prompt').readOnly = running !== null;
    for (const control of document.querySelectorAll('#model-choice input, #prompt-pills button, #new-seed, #seed')) control.disabled = running !== null;
}

/* ---- activities ---- */

const ACTIVITIES = [
    { id: 'choose', name: 'Pick a token', view: chooseView, prompt: true },
    { id: 'write', name: 'Write step by step', view: writeView, prompt: true },
    { id: 'tries', name: 'Same start, four versions', view: triesView, prompt: true },
    { id: 'examples', name: 'Teach with examples', view: examplesView, noSeed: true },
    { id: 'compare', name: 'Base or instruct?', view: compareView },
    { id: 'surprise', name: 'Surprise', view: surpriseView, noSeed: true }
];
for (const activity of ACTIVITIES) {
    activity.built = activity.view(page);
    $(`${activity.id}-body`).append(activity.built.element);
}
let active = null;

function refresh() {
    updateButtons();
    active?.built.refresh();
}

function show(id, focus = false) {
    const next = ACTIVITIES.find((a) => a.id === id) ?? ACTIVITIES[0];
    if (active && active !== next) stop();
    active = next;
    page.say('');
    for (const a of ACTIVITIES) {
        $(a.id).hidden = a !== next;
        const tab = $(`tab-${a.id}`);
        tab.setAttribute('aria-selected', String(a === next));
        tab.tabIndex = a === next ? 0 : -1;
        if (a === next && focus) tab.focus();
    }
    $('prompt-panel').hidden = !next.prompt;
    $('side').hidden = !next.prompt;
    $('layout').classList.toggle('with-side', Boolean(next.prompt));
    $('seed-line').hidden = Boolean(next.noSeed);
    $('model-choice').hidden = next.id === 'compare';
    refresh();
}

$('tabs').append(...ACTIVITIES.map((a, i) => h('button', { type: 'button', role: 'tab', id: `tab-${a.id}`, 'aria-controls': a.id, onclick: () => go(a.id) }, h('b', {}, String(i + 1)), a.name)));
$('tabs').addEventListener('keydown', (event) => {
    const at = ACTIVITIES.indexOf(active);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: ACTIVITIES.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    go(ACTIVITIES[(to + ACTIVITIES.length) % ACTIVITIES.length].id, true);
});
function go(id, focus) {
    history.replaceState(null, '', `#${id}`);
    show(id, focus);
}
addEventListener('hashchange', () => show(location.hash.slice(1)));

/* ---- shared controls ---- */

const box = $('prompt');
function setPrompt(text) {
    // A space belongs to the token after it, so a space at the end would leave the model with half a token.
    page.prompt = text.replace(/ +$/, '');
    page.say('');
    refresh();
}
box.value = page.prompt;
box.addEventListener('input', () => setPrompt(box.value));
$('prompt-pills').append(pills(EXAMPLES, (text) => { box.value = text; setPrompt(text); }, 'Example texts'));

$('settings').append(settingsPanel(page.settings, () => { if (!running) refresh(); }));

const seed = $('seed');
seed.value = page.seed;
seed.addEventListener('input', () => {
    if (seed.value === '' || !seed.checkValidity()) return; // the box allows whole numbers from 0 to 999999
    page.seed = Number(seed.value);
    refresh();
});
seed.addEventListener('change', () => { seed.value = page.seed; }); // show the one in use if the entry was no good
$('new-seed').addEventListener('click', () => {
    seed.value = Math.floor(Math.random() * 10000);
    seed.dispatchEvent(new Event('input'));
});

$('model-choice').append(...WRITERS.map((spec) => h('label', {}, h('input', { type: 'radio', name: 'model', checked: spec === page.writer, onchange: () => { page.writer = spec; page.say(''); refresh(); } }), h('span', {}, h('b', {}, spec.name), ` ${spec.about.replace(spec.name, '').replace(/^,? /, '')}`))));
$('stop-loading').addEventListener('click', stop);

/* ---- theme, remembered for all demos ---- */

const setTheme = (theme) => {
    document.documentElement.dataset.theme = theme;
    $('theme-icon').textContent = theme === 'dark' ? '\u{1F319}' : '\u2600\uFE0F';
};
const remembered = (() => { try { return localStorage.getItem('theme'); } catch { return null; } })();
setTheme(remembered || 'dark');
$('theme-toggle').addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(theme);
    try { localStorage.setItem('theme', theme); } catch { /* private window */ }
});

show(location.hash.slice(1));
