/** Draws the step-by-step traces of PARRY, A.L.I.C.E., and the neural bots. (ELIZA's come from ../eliza/.) */

import { h } from '../../eliza/js/eliza-breakdown-renderer.js';
import { FEELINGS, LIMITS, START, HOSTILE_ABOVE, CALM_UP_TO, moodOf } from './parry.js';

const signed = n => (n > 0 ? `+${n}` : String(n).replace('-', '\u2212'));
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const percent = p => (p >= 0.995 ? '>99%' : p < 0.01 ? '<1%' : `${Math.round(p * 100)}%`);
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

function stages() {
    let count = 0;
    return (title, explanation, ...body) => h('section', { class: 'stage' },
        h('h4', {}, h('span', { class: 'stage-num' }, String(++count)), title),
        explanation ? h('p', {}, explanation) : null, ...body);
}
const textBox = text => h('div', { class: 'text-box' }, text);
const responseStage = (stage, name, text, note) => stage(`${name} says`, note, h('div', { class: 'response' }, text));

// ----- PARRY ---------------------------------------------------------------------------

export function parryWhy(trace) {
    const moved = FEELINGS.filter(f => trace.changes[f].total !== 0).map(f => `${f} ${signed(trace.changes[f].total)}`).join(', ');
    return `${trace.isDefault ? 'No topic matched' : `"${trace.word}" set off "${trace.topic.name}"`}. ${moved ? `${capital(moved)}. ` : 'No change in his feelings. '}Mood: ${trace.mood.name}.`;
}

const moodReason = (feelings, mood) => {
    if (mood.name === 'calm') return `Nothing is raised: anger is at most ${CALM_UP_TO.anger}, fear at most ${CALM_UP_TO.fear}, and mistrust at most ${CALM_UP_TO.mistrust}.`;
    const limits = mood.name === 'hostile' ? HOSTILE_ABOVE : CALM_UP_TO;
    return `${capital(new Intl.ListFormat('en-US').format(mood.because.map(f => `${f} (${feelings[f]}) is above ${limits[f]}`)))}.`;
};

export function parryStages(trace) {
    const stage = stages();
    const row = (name, i) => h('li', { class: i === trace.tested.length - 1 ? 'on' : null }, i === trace.tested.length - 1 ? '✓ ' : '✗ ', name);
    const effects = FEELINGS.map(f => {
        const { effect, settle, total } = trace.changes[f];
        const reason = effect !== 0 ? `this topic: ${signed(effect)}${total !== effect ? ` (stays within 0 to ${LIMITS[f]})` : ''}`
            : settle !== 0 ? `not touched, so 1 point back toward ${START[f]}` : `not touched, already at ${START[f]}`;
        return h('tr', {}, h('th', { scope: 'row' }, capital(f)), h('td', {}, String(trace.before[f])),
            h('td', { class: total > 0 ? 'up' : total < 0 ? 'down' : null }, total === 0 ? 'no change' : signed(total)),
            h('td', {}, h('strong', {}, String(trace.after[f]))), h('td', { class: 'reason' }, reason));
    });
    const pool = name => h('div', { class: `pool${name === trace.mood.name ? ' on' : ''}` },
        h('h5', {}, capital(name), name === trace.mood.name ? h('small', {}, ' his mood now') : null),
        h('ul', {}, trace.pools[name].map(option => h('li', { class: name === trace.mood.name && option.text === trace.response ? 'chosen' : null },
            option.text, option.original ? h('span', { class: 'tag', title: 'PARRY said this in his 1972 conversation with ELIZA (RFC 439)' }, '1972') : null))));

    return [
        stage('Find the topic', trace.isDefault
            ? 'PARRY checks his topics in order. None of their trigger words are in your message.'
            : ['PARRY checks his topics in order and stops at the first one with a trigger word in your message: ', h('strong', {}, `"${trace.word}"`), ' belongs to ', h('strong', {}, trace.topic.name), '.'],
        h('details', {}, h('summary', {}, `Show the ${plural(trace.tested.length, 'topic')} he checked`), h('ol', { class: 'checked' }, trace.tested.map(row))),
        trace.isDefault ? null : h('details', {}, h('summary', {}, 'Show the trigger pattern'), h('code', { class: 'pattern' }, trace.topic.triggers.source))),
        stage('Update his feelings', 'The topic pushes some feelings up or down. A feeling that the topic does not touch moves 1 point back toward where it started, so PARRY calms down slowly.',
            h('div', { class: 'table-scroll' }, h('table', { class: 'facts feelings' },
                h('thead', {}, h('tr', {}, ['Feeling', 'Before', 'Change', 'After', 'Why'].map(t => h('th', { scope: 'col' }, t)))),
                h('tbody', {}, effects)))),
        stage('Find his mood', [h('strong', {}, `${capital(trace.mood.name)}. `), moodReason(trace.after, trace.mood)]),
        stage('Pick a line', 'Each topic has three sets of lines, one per mood. PARRY picks at random from the set for his mood, but does not say the same thing twice in a row.',
            h('div', { class: 'pools' }, ['calm', 'guarded', 'hostile'].map(pool))),
        responseStage(stage, 'PARRY', trace.response)
    ];
}

const COLORS = { anger: 'var(--feel-anger)', fear: 'var(--feel-fear)', mistrust: 'var(--feel-mistrust)' };
const svg = (tag, props, ...children) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(props)) el.setAttribute(name, value);
    el.append(...children.flat());
    return el;
};

/** PARRY's feelings: sliders that show (and can change) them, and a chart of the last turns. */
export class ParryState {
    constructor(parry, onChange) {
        this.parry = parry;
        this.sliders = {};
        this.mood = h('p', { class: 'mood', 'aria-live': 'polite' });
        this.chart = h('div', { class: 'chart' });
        this.element = h('div', { class: 'state-box' },
            h('h4', {}, 'PARRY\'s feelings now'),
            h('p', { class: 'hint' }, 'Drag a slider to put him in a different mood, then send the same message again.'),
            FEELINGS.map(f => {
                const output = h('output', {});
                const input = h('input', { type: 'range', min: 0, max: LIMITS[f], step: 1, 'aria-label': `${capital(f)}, 0 to ${LIMITS[f]}`,
                    oninput: () => { parry.setFeelings({ [f]: Number(input.value) }); this.update(); onChange?.(); } });
                input.style.setProperty('accent-color', COLORS[f]);
                this.sliders[f] = { input, output };
                return h('div', { class: 'feeling' }, h('span', { class: 'feeling-name' }, h('i', { class: `swatch ${f}` }), capital(f)), input, output);
            }),
            this.mood, this.chart);
        this.update();
    }

    update() {
        const feelings = this.parry.getEmotionalState();
        for (const f of FEELINGS) {
            this.sliders[f].input.value = feelings[f];
            this.sliders[f].output.textContent = `${feelings[f]} of ${LIMITS[f]}`;
        }
        const mood = moodOf(feelings);
        this.mood.replaceChildren('Mood: ', h('strong', {}, mood.name), `. ${moodReason(feelings, mood)}`);
        this.drawChart();
    }

    drawChart() {
        const all = this.parry.track;
        const points = all.slice(-16);
        this.chart.replaceChildren();
        if (points.length < 2) return;
        const first = all.length - points.length;
        const W = 560, H = 150, left = 36, right = 12, top = 8, bottom = 24;
        const x = i => left + (i / (points.length - 1)) * (W - left - right);
        const y = v => top + (1 - v / 20) * (H - top - bottom);
        const grid = [0, 5, 10, 15, 20].map(v => [
            svg('line', { x1: left, x2: W - right, y1: y(v), y2: y(v), class: 'grid' }),
            svg('text', { x: left - 6, y: y(v) + 4, 'text-anchor': 'end' }, String(v))]).flat();
        const ticks = points.map((_, i) => svg('text', { x: x(i), y: H - 6, 'text-anchor': 'middle' }, first + i === 0 ? 'start' : String(first + i)));
        const lines = FEELINGS.map(f => svg('g', { style: `--line: ${COLORS[f]}` },
            svg('polyline', { points: points.map((p, i) => `${x(i)},${y(p[f])}`).join(' ') }),
            points.map((p, i) => svg('circle', { cx: x(i), cy: y(p[f]), r: 4 }, svg('title', {}, `${first + i === 0 ? 'Start' : `Message ${first + i}`}: ${f} ${p[f]}`)))));
        const drawing = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'PARRY\'s feelings after each message' }, grid, ticks, lines);
        this.chart.append(h('p', { class: 'hint' }, 'After each message (colors as above):'), drawing);
    }
}

// ----- A.L.I.C.E. --------------------------------------------------------------------------

const walk = (node, visit) => { visit(node); for (const e of node.events) if (e.type === 'srai') walk(e.node, visit); };

function aliceRules(trace) {
    let count = 0;
    for (const node of trace.nodes) walk(node, n => { if (n.match) count++; });
    return count;
}

export function aliceWhy(trace) {
    const first = trace.nodes[0];
    if (!first?.match) return 'There were no words to match.';
    const count = aliceRules(trace);
    const nothing = first.match.pattern === '*' && !first.match.that;
    return `${nothing ? 'Only the catch-all rule * matched, so she changed the subject.' : `The best match was the rule ${first.match.pattern}.`} ${count === 1 ? 'One rule in all.' : `${count} rules in all.`}`;
}

function ruleTree(node, isTop) {
    if (!node.match) return h('div', { class: 'rule' }, `No rule matches "${node.normalized}".`);
    const { match } = node;
    const facts = [];
    node.stars.forEach((words, i) => facts.push(['*', node.stars.length > 1 ? `wildcard ${i + 1} caught ` : 'wildcard caught ', `"${words}"`]));
    if (match.that) node.thatStars.forEach(words => facts.push(['*', 'wildcard in <that> caught ', `"${words}"`]));
    for (const e of node.events) {
        if (e.type === 'random') facts.push(['?', 'picked at random: ', `answer ${e.pick} of ${e.count}`]);
        if (e.type === 'get') facts.push(['x', `looked up ${e.name}: `, e.value === null ? 'never set, so she uses a default' : `"${e.value || ''}"`]);
        if (e.type === 'set') facts.push(['x', `stored ${e.name} = `, `"${e.value}"`]);
        if (e.type === 'bot') facts.push(['x', `her own ${e.name}: `, `"${e.value ?? ''}"`]);
    }
    const children = node.events.filter(e => e.type === 'srai');
    return h('div', { class: 'rule' },
        h('div', { class: 'rule-input' }, isTop ? 'Sentence: ' : 'Redirected to: ', h('strong', {}, node.normalized)),
        h('div', {}, 'Best match: ', h('code', { class: 'pattern-chip' }, match.pattern),
            match.that ? [' if she just said ', h('code', { class: 'pattern-chip' }, match.that)] : null,
            h('small', {}, ` in ${match.file}`)),
        h('pre', { class: 'aiml' }, match.template),
        facts.length ? h('ul', { class: 'facts-list' }, facts.map(([, label, value]) => h('li', {}, label, h('strong', {}, value)))) : null,
        node.others.length ? h('details', {}, h('summary', {}, `Other rules that match, next best first`),
            h('ul', { class: 'facts-list' }, node.others.map(o => h('li', {}, h('code', {}, o.pattern), o.that ? [' if she just said ', h('code', {}, o.that)] : null)))) : null,
        children.length ? h('div', { class: 'children' }, children.map(e => ruleTree(e.node, false))) : null,
        h('div', { class: 'rule-output' }, node.output ? ['Gives: ', h('strong', {}, node.output)] : 'Gives nothing to say.'));
}

export function aliceStages(trace, total) {
    const stage = stages();
    const changed = Object.keys(trace.after).filter(name => trace.after[name] !== trace.before[name]);
    const count = aliceRules(trace);
    return [
        stage('Normalize', 'Spell out contractions, split the input into sentences, drop the punctuation, and switch to capital letters.',
            textBox(trace.input || '(nothing)'), h('div', { class: 'arrow' }, '↓'),
            trace.nodes.length ? trace.nodes.map(node => textBox(node.normalized)) : textBox('(no words)')),
        stage('Match a rule and fill in its template', [
            `Out of ${total.toLocaleString('en-US')} rules, find the best match for each sentence. At every word, a rule with `, h('code', {}, '_'), ' beats one with the word itself, which beats one with ', h('code', {}, '*'),
            '. Both wildcards stand for one or more words. A template with ', h('code', {}, '<srai>'), ' sends new text back to the start of this step, and ', h('code', {}, '<sr/>'), ' sends what the wildcard caught.',
            count > 1 ? ` This reply used ${count} rules.` : ''],
        trace.nodes.map(node => ruleTree(node, true)),
        trace.limited ? h('p', { class: 'notice' }, 'These rules kept redirecting to each other, so the demo stopped them.') : null),
        stage('Remember', changed.length ? 'The templates stored new values. Later rules can look them up.' : 'The templates stored nothing new. She still remembers her last sentence, because some rules look at it.',
            changed.length ? h('ul', { class: 'facts-list' }, changed.map(name => h('li', {}, h('code', {}, name), ' = ', h('strong', {}, `"${trace.after[name]}"`)))) : null),
        responseStage(stage, 'A.L.I.C.E.', trace.response, !trace.raw ? 'The rules produced no words, so this demo filled in this line.' : trace.raw !== trace.response ? 'This demo also tidies the spaces, punctuation, and first letter where templates were joined.' : null)
    ];
}

/** What A.L.I.C.E. knows at the moment. */
export function aliceState(alice) {
    const value = text => h('strong', {}, text);
    const { variables } = alice;
    const names = Object.keys(variables);
    return h('div', { class: 'state-box' }, h('h4', {}, 'What A.L.I.C.E. remembers now'),
        h('dl', { class: 'context' },
            h('dt', {}, 'Your name'), h('dd', {}, value(variables.name || 'not set')),
            h('dt', {}, 'Topic'), h('dd', {}, value(variables.topic || 'not set')),
            h('dt', {}, 'Her last sentence (', h('code', {}, 'that'), ')'), h('dd', {}, value(alice.lastSentence().join(' ') || 'nothing yet'))),
        names.length ? h('details', {}, h('summary', {}, `All ${plural(names.length, 'variable')}`),
            h('ul', { class: 'facts-list' }, names.map(name => h('li', {}, h('code', {}, name), ' = ', value(`"${variables[name]}"`))))) : null);
}

// ----- Neural bots ------------------------------------------------------------------------------

const special = text => /^(<\|.*\|>|<\/?s>|__\w+__)$/.test(text);
/** Some characters, such as emoji, take several tokens, and one alone cannot be shown. */
const shown = text => (special(text) ? '(end)' : text.includes('\uFFFD') ? '(part of a character)' : text.replace(/\n/g, '⏎') || '(empty)');

export function neuralWhy(trace) {
    const words = trace.tokens.filter(t => !special(t.text));
    if (words.length === 0) return 'Its first choice was to end the reply.';
    const least = words.reduce((a, b) => (b.probability < a.probability ? b : a));
    return `Wrote ${plural(words.length, 'token')}, always the most probable one. Least sure of "${shown(least.text).trim()}" (${percent(least.probability)}).`;
}

export function neuralStages(trace, bot) {
    const stage = stages();
    const detail = h('div', { class: 'candidates', 'aria-live': 'polite' });
    const buttons = [];
    const show = i => {
        const token = trace.tokens[i];
        buttons.forEach((button, j) => button.setAttribute('aria-pressed', String(i === j)));
        const before = trace.tokens.slice(Math.max(0, i - 8), i).map(t => t.text).join(bot.id === 'blenderbot' ? ' ' : '');
        detail.replaceChildren(
            h('p', {}, before ? ['After ', h('strong', {}, `"${i > 8 ? '… ' : ''}${before.trim()}"`), `, ${bot.name}'s five most probable next tokens were:`] : `${bot.name}'s five most probable first tokens were:`),
            h('ol', {}, token.candidates.map(c => h('li', { class: c.id === token.id ? 'on' : null },
                h('code', {}, shown(c.text)), h('span', { class: 'bar' }, h('i', { style: `width:${Math.max(0.5, c.probability * 100)}%` })), h('span', { class: 'value' }, percent(c.probability))))));
    };
    trace.tokens.forEach((token, i) => buttons.push(h('button', {
        type: 'button', class: 'token', 'aria-pressed': 'false', style: `--sure:${Math.round(token.probability * 100)}%`,
        title: `${percent(token.probability)}: click to see the other candidates`, onclick: () => show(i)
    }, shown(token.text), h('small', {}, percent(token.probability)))));
    if (trace.tokens.length) {
        const least = trace.tokens.reduce((best, t, i) => (t.probability < trace.tokens[best].probability ? i : best), 0);
        show(least);
    }
    const ending = { end: 'It stopped because the most probable next token was the one that means "end".', stopped: 'You stopped it.', limit: 'It was cut off here: this demo limits the length of a reply.' }[trace.finished];
    return [
        stage('What the model read', bot.id === 'smollm'
            ? [`${bot.name} has no memory between messages. Every time, it reads the whole conversation from the top (${plural(trace.promptTokens, 'token')} here), as one text with markers for who is speaking. The system message at the top is its standard one; you never typed it.`]
            : [`${bot.name} has no memory between messages. Every time, it reads the last three messages, one per line (${plural(trace.promptTokens, 'token')} here).`],
        trace.forgotten ? h('p', { class: 'notice' }, `The conversation was too long, so the oldest ${plural(trace.forgotten, 'message')} had to be left out. The model cannot know what was in ${trace.forgotten === 1 ? 'it' : 'them'}.`) : null,
        textBox(trace.prompt)),
        stage('Word by word', 'A token is a word or a piece of one. For each token, the model gives every token it knows a probability, and this demo takes the most probable. Fuller bars mean it was surer. Being sure is not the same as being right. Click a token to see what else it could have written. So that it does not go in circles, the demo first makes tokens that are already in the text less likely; the percentages are what is left after that.',
            h('div', { class: 'tokens' }, buttons), detail),
        responseStage(stage, bot.name, trace.response, `${plural(trace.tokens.length, 'token')} in ${trace.seconds.toFixed(1)} seconds on your device. ${ending}`)
    ];
}
