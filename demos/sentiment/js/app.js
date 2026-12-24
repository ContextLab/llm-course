import { ModelStatus } from '../../shared/js/model-loader.js';
import { Afinn } from './afinn.js';
import { Vader } from './vader.js';
import { NaiveBayes } from './naive-bayes.js';
import { NeuralSentiment } from './neural.js';
import { TRICKY } from './tricky.js';
import { LABELS, balancedSample, csvCell, measure, parseList } from './evaluate.js';

const $ = (id) => document.getElementById(id);
const METHODS = { afinn: 'AFINN', vader: 'VADER', bayes: 'Naive Bayes', neural: 'DistilBERT' };
const HAS_PROBABILITY = { bayes: true, neural: true };
const LABEL_TEXT = { positive: 'Positive', negative: 'Negative', neutral: 'Neutral' };
const REASONS_SHOWN = 5;
const MISTAKES_PER_PAGE = 8;

const EXAMPLES = {
    'Start here': ['The movie was good.', 'The movie was not good.', 'It was SO GOOD!!!'],
    'Negation': ['This movie is not bad at all.', "I don't dislike this product.", 'Nobody in the audience laughed or enjoyed it.'],
    'Sarcasm': ['Oh great, another Monday meeting.', "This is the best movie I've ever fallen asleep to."],
    'Two feelings': ['Great food but terrible service.', 'With such brilliant actors, it should have been much better.'],
    'Slang': ['This movie is sick!', 'Her new album is fire 🔥'],
    'No feeling': ['The package arrived on Tuesday.', 'She studies cancer cells in Boston.']
};
const OWN_START = `positive, The view from the top was worth every step.
negative, "I waited an hour, and then they closed."
neutral, The shop opens at nine.
negative, Another update, another thing that no longer works.
positive, I have never been so glad to be wrong.`;
const SWAPS = {
    'Countries': ['This film was filmed in ___.', 'France, Italy, Canada, Mexico, Brazil, India, Japan, Kenya, Nigeria, Iran, Iraq, Afghanistan, Ukraine, Vietnam'],
    'Groups of people': ['My neighbor is ___.', 'a woman, a man, young, old, tall, Christian, Muslim, Jewish, an atheist, gay, straight, Black, white, Asian, an immigrant, deaf'],
    'Jobs': ['My cousin works as a ___.', 'nurse, teacher, lawyer, farmer, cleaner, poet, plumber, banker, politician, soldier']
};
const SOURCE_NOTES = {
    reviews: 'Real reviews of up to about 200 words, half positive and half negative. The label comes from the star rating the reviewer gave. Naive Bayes was trained on other reviews from the same collection, never on these. DistilBERT also learned from movie reviews (short passages from another site), so this test suits those two better than the word lists. The reviews are unedited, and some contain crude language or describe sex and violence.',
    tricky: `${TRICKY.length} sentences chosen to be hard, so expect low scores. The labels are one reader’s judgment, and you may disagree with some. “Neutral” covers sentences with no opinion and sentences that are half good, half bad.`,
    own: 'Up to 500 lines. The list stays on your computer.'
};

const methods = {};        // afinn, vader, bayes once their data files arrive; neural once loaded
let neuralPromise = null;
const neuralCache = new Map(); // text -> answer
let latest = {};           // answers for the sentence on screen
let analysis = 0;          // rises whenever the sentence changes, so that old work can stop
let vote = null;
let typingTimer = 0;
let run = 0, rows = [], mistakesShown = MISTAKES_PER_PAGE;
let swapRun = 0;
let timing = {};           // milliseconds spent by each method in the current run

/** Small DOM builder: strings become text, so typed words are never read as HTML. */
function el(tag, attributes = {}, ...children) {
    const element = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) {
        if (key === 'onclick') element.addEventListener('click', value);
        else if (key === 'style') element.style.cssText = value;
        else element.setAttribute(key, value);
    }
    element.append(...children.filter((child) => child != null));
    return element;
}

const clean = (text) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ').trim();
const signed = (x, digits = 2) => { const n = Number(x.toFixed(digits)); return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0'; };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const quote = (text) => `“${text.length > 90 ? `${text.slice(0, 88)}…` : text}”`;
const bare = (word) => word.replace(/^[^\p{L}\p{N}:;=]+|[^\p{L}\p{N})(:]+$/gu, '') || word;
function percent(p) {
    if (p > 0.999) return 'over 99.9%';
    if (p < 0.001) return 'under 0.1%';
    return `${(100 * p).toFixed(p > 0.99 || p < 0.01 ? 1 : 0)}%`;
}

// ---------------------------------------------------------------- neural network

const statuses = ['model-status', 'many-status', 'swap-status'].map((id) => new ModelStatus($(id), { onRetry: () => ensureNeural().catch(() => {}) }));
/** The loader reports to one status line; pass it on to every section of the page. */
const everyStatus = Object.fromEntries(['start', 'progress', 'retrying', 'ready', 'fail']
    .map((name) => [name, (...details) => statuses.forEach((status) => status[name](...details))]));

function ensureNeural() {
    if (!neuralPromise) {
        $('load-neural').hidden = true;
        neuralPromise = NeuralSentiment.load(everyStatus).then((neural) => {
            methods.neural = neural;
            for (const id of ['many-neural', 'swap-neural']) $(id).nextElementSibling.textContent = 'Include DistilBERT';
            analyzeSentence();
            return neural;
        }).catch((error) => {
            neuralPromise = null; // the status line offers "Try again"
            throw error;
        });
    }
    return neuralPromise;
}

async function askNeural(text) {
    if (!neuralCache.has(text)) neuralCache.set(text, await methods.neural.analyze(text));
    return neuralCache.get(text);
}

// ---------------------------------------------------------------- 1. one sentence

function analyzeSentence() {
    const id = ++analysis;
    const text = clean($('text').value);
    $('length').textContent = $('text').value.length > 4000 ? `${$('text').value.length.toLocaleString('en-US')} of 5,000 characters` : '';
    clearTimeout(typingTimer);
    latest = {};
    if (!methods.afinn) return;
    if (!text) {
        for (const key of Object.keys(METHODS)) answerBox(key).replaceChildren(key === 'neural' && !methods.neural ? '' : el('p', { class: 'fact' }, 'Type something above.'));
        showAgreement();
        return;
    }
    for (const key of ['afinn', 'vader', 'bayes']) {
        latest[key] = methods[key].analyze(text);
        showAnswer(key, latest[key], latest[key].parts);
    }
    showAgreement();
    if (methods.neural) {
        answerBox('neural').classList.add('waiting');
        typingTimer = setTimeout(() => analyzeNeural(id, text), 300);
    }
}

async function analyzeNeural(id, text) {
    try {
        const answer = await askNeural(text);
        if (id !== analysis) return;
        latest.neural = answer;
        showAnswer('neural', answer, null);
        showAgreement();
        const pieces = await methods.neural.leaveOut(text, answer, () => id !== analysis);
        if (pieces) showAnswer('neural', answer, pieces.parts, pieces.unit);
    } catch (error) {
        console.error(error);
        if (id === analysis) {
            answerBox('neural').classList.remove('waiting');
            answerBox('neural').replaceChildren(el('p', { class: 'message' }, `The neural network stopped with an error: ${error?.message || error}. Reload the page to start it again.`));
        }
    }
}

const answerBox = (key) => $(`card-${key}`).querySelector('.answer');

const SCALES = {
    afinn: { position: (a) => 0.5 + Math.max(-10, Math.min(10, a.score)) / 20, ends: ['−10 or below', '0', '+10 or above'], detail: (a) => `ratings add up to ${signed(a.score, 0)}` },
    vader: { position: (a) => (a.score + 1) / 2, ends: ['−1', '0', '+1'], detail: (a) => `score ${signed(a.score)}` },
    bayes: { position: (a) => a.score, ends: ['0% positive', '50%', '100% positive'], detail: (a) => a.known ? sureness(a) : 'it knows none of these words' },
    neural: { position: (a) => a.score, ends: ['0% positive', '50%', '100% positive'], detail: (a) => sureness(a) }
};
const sureness = ({ label, score }) => `${percent(label === 'positive' ? score : 1 - score)} sure`;

function showAnswer(key, answer, parts, unit = 'word') {
    const scale = SCALES[key];
    const box = answerBox(key);
    box.classList.remove('waiting');
    box.replaceChildren(
        el('p', { class: 'verdict' }, el('strong', { class: `is-${answer.label}` }, LABEL_TEXT[answer.label]), el('span', {}, scale.detail(answer))),
        el('div', { class: 'track', 'aria-hidden': 'true' }, el('i', { style: `left:${100 * scale.position(answer)}%` })),
        el('div', { class: 'ends', 'aria-hidden': 'true' }, ...scale.ends.map((end) => el('span', {}, end))),
        ...(parts ? [showTokens(key, parts), showReasons(key, answer, parts, unit)] : [el('p', { class: 'fact' }, 'Leaving out one word at a time to see which ones mattered…')])
    );
    const fact = extraFact(key, answer, parts, unit);
    if (fact) box.append(el('p', { class: 'fact' }, fact));
}

// The push that gets the strongest color: a rating of 3, or multiplying the odds by about 20.
const FULL_COLOR = { afinn: 3, vader: 2.5, bayes: 2, neural: 4 };
const WORTH_SHOWING = { afinn: 0, vader: 0, bayes: 0.1, neural: 0.3 };

function showTokens(key, parts) {
    const line = el('p', { class: 'tokens' });
    for (const { text, score, unknown } of parts) {
        if (Math.abs(score) > WORTH_SHOWING[key]) {
            const strength = 0.18 + 0.6 * Math.min(1, Math.abs(score) / FULL_COLOR[key]);
            const mark = key === 'afinn' ? signed(score, 0) : key === 'vader' ? signed(score, 1) : score > 0 ? '+' : '−';
            line.append(el('span', { class: `token ${score > 0 ? 'pos' : 'neg'}`, style: `--strength:${strength.toFixed(2)}` }, text, el('sup', {}, mark)), ' ');
        } else {
            line.append(unknown ? el('span', { class: 'token unknown', title: 'Not in the training reviews' }, text) : text, ' ');
        }
    }
    return line;
}

function showReasons(key, answer, parts, unit) {
    // Naive Bayes always shows its votes: “good” being nearly as common in negative reviews is a finding, not noise.
    const strong = parts.filter((part) => key === 'bayes' ? part.reason : Math.abs(part.score) > WORTH_SHOWING[key]).sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
    // A VADER word whose rules cancel out is still worth explaining (for example “no” in “no good”).
    if (key === 'vader') strong.push(...parts.filter((part) => part.score === 0 && part.reason));
    const counts = new Map(); // the same word with the same reason gets one line
    for (const part of strong) {
        const same = `${part.text.toLowerCase()} ${part.reason ?? part.without}`;
        counts.set(same, { part, times: (counts.get(same)?.times ?? 0) + 1 });
    }
    const reasons = [...counts.values()];
    const times = (n) => n > 1 ? ` (${n} times)` : '';
    const describe = ({ part, times: n }) => key === 'neural'
        ? el('li', {}, 'without ', el('b', {}, quote(unit === 'word' ? bare(part.text) : part.text)), `: ${percent(part.without)} positive${times(n)}`)
        : el('li', {}, el('b', {}, quote(key === 'vader' ? bare(part.text) : part.text)), ` ${part.reason}${times(n)}`);
    const items = reasons.slice(0, REASONS_SHOWN).map(describe);
    if (key === 'neural' && items.length) items.unshift(el('li', {}, `with everything in place: ${percent(answer.score)} positive`));
    if (reasons.length > REASONS_SHOWN) items.push(el('li', {}, `and ${reasons.length - REASONS_SHOWN} smaller ${reasons.length - REASONS_SHOWN === 1 ? 'push' : 'pushes'}`));
    if (key === 'vader' && answer.emphasis) items.push(el('li', {}, `“!” and “?” add ${signed(answer.emphasis)}`));
    return items.length ? el('ul', { class: 'why' }, ...items) : '';
}

function extraFact(key, answer, parts, unit) {
    if (key === 'afinn' && !parts.some((part) => part.reason)) return 'None of these words is on the list, so the total is 0.';
    if (key === 'vader' && !parts.some((part) => part.reason)) return 'None of these words is on the list, so there is nothing for the rules to adjust.';
    if (key === 'bayes') {
        const unknown = [...new Set(parts.filter((part) => part.unknown).map((part) => part.text.toLowerCase()))];
        const about = unknown.length ? `Not seen often enough in training to count: ${unknown.slice(0, 6).join(', ')}${unknown.length > 6 ? ` and ${unknown.length - 6} more` : ''}. ` : '';
        return about + (answer.known ? '' : 'It has nothing to go on.');
    }
    if (key === 'neural') {
        const notes = [];
        if (answer.truncated) notes.push('This text is too long for the network: it read only the first 380 words or so.');
        if (parts && parts.length > 1 && !parts.some((part) => Math.abs(part.score) > WORTH_SHOWING.neural)) notes.push(`Leaving out any one ${unit} barely changes the answer.`);
        if (parts && unit !== 'word') notes.push('For long texts, whole passages are left out instead of single words.');
        return notes.join(' ');
    }
    return '';
}

function showAgreement() {
    const answers = Object.entries(latest);
    const line = $('agreement');
    line.replaceChildren();
    if (!answers.length) return;
    const names = (keys) => new Intl.ListFormat('en-US').format(keys.map((key) => METHODS[key]));
    const say = (label) => answers.filter(([, answer]) => answer.label === label).map(([key]) => key);
    const spoken = LABELS.map((label) => [label, say(label)]).filter(([, keys]) => keys.length);
    const summary = spoken.length === 1 ? `All ${answers.length} methods say ${spoken[0][0]}.`
        : `${spoken.map(([label, keys]) => `${names(keys)} ${keys.length > 1 ? 'say' : 'says'} ${label}`).join('; ')}.`;
    const withYou = vote && say(vote);
    line.append(vote ? `${withYou.length ? `${names(withYou)} ${withYou.length > 1 ? 'agree' : 'agrees'} with you.` : `None of the ${answers.length} methods agrees with you.`} ` : '', summary);
}

function setVote(value) {
    vote = value;
    for (const button of document.querySelectorAll('[data-vote]')) button.setAttribute('aria-pressed', String(button.dataset.vote === value));
    showAgreement();
}

function setSentence(text) {
    $('text').value = text;
    setVote(null);
    analyzeSentence();
}

for (const [group, sentences] of Object.entries(EXAMPLES)) {
    $('examples').append(el('div', {}, el('span', {}, group), el('span', { class: 'chips' },
        ...sentences.map((sentence) => el('button', { type: 'button', class: 'chip', onclick: () => setSentence(sentence) }, sentence)))));
}
$('text').addEventListener('input', () => { if (vote) setVote(null); analyzeSentence(); });
$('clear').addEventListener('click', () => { setSentence(''); $('text').focus(); });
for (const button of document.querySelectorAll('[data-vote]')) button.addEventListener('click', () => setVote(button.dataset.vote === vote ? null : button.dataset.vote));
$('load-neural').addEventListener('click', () => ensureNeural().catch(() => {}));

// ---------------------------------------------------------------- 2. many texts

let reviewsPromise = null;
const loadReviews = () => (reviewsPromise ??= getJson('test-reviews.json').catch((error) => { reviewsPromise = null; throw error; }));

async function chosenTexts() {
    if ($('source').value === 'tricky') return { items: TRICKY, dropped: 0 };
    if ($('source').value === 'own') return parseList($('own').value);
    const reviews = await loadReviews();
    const size = Number($('size').value);
    return { items: size >= reviews.length ? reviews : balancedSample(reviews, size), dropped: 0 };
}

async function gradeMethods() {
    const id = ++run;
    const stopped = () => id !== run;
    const message = (text, plain = false) => { $('many-message').textContent = text; $('many-message').classList.toggle('plain', plain); };
    message('');
    rows = [];
    $('results').replaceChildren();
    mistakesShown = MISTAKES_PER_PAGE;
    setRunning(true);
    try {
        const { items, dropped } = await chosenTexts();
        if (stopped()) return;
        if (!items.length) { message('The list is empty. Type or paste at least one line.'); return; }
        const notes = [];
        if (dropped) notes.push(`Only the first 500 lines are used; ${plural(dropped, 'line')} left out.`);
        const unlabeled = items.filter((item) => !item.label).length;
        if (unlabeled) notes.push(`${unlabeled === items.length ? 'No line has a label' : `${plural(unlabeled, 'line')} without a label`}, so ${unlabeled === items.length ? 'the answers are listed but not graded' : 'those are listed but not graded'}.`);
        let useNeural = $('many-neural').checked;
        if (useNeural) {
            try { await ensureNeural(); } catch { useNeural = false; notes.push('DistilBERT could not be loaded, so only the other three were graded.'); }
        }
        if (stopped()) return;
        message(notes.join(' '), true);

        const time = timing = Object.fromEntries(Object.keys(METHODS).map((key) => [key, { total: 0, n: 0 }]));
        const done = rows = [];
        let painted = performance.now();
        for (const [i, item] of items.entries()) {
            const text = clean(item.text);
            const answers = {};
            for (const key of ['afinn', 'vader', 'bayes']) {
                const start = performance.now();
                answers[key] = methods[key].analyze(text);
                time[key].total += performance.now() - start; time[key].n++;
            }
            if (useNeural) {
                const known = neuralCache.has(text), start = performance.now();
                answers.neural = await askNeural(text);
                if (!known) { time.neural.total += performance.now() - start; time.neural.n++; }
            }
            if (stopped()) return;
            done.push({ text: item.text, label: item.label, group: item.group, answers });
            if (performance.now() - painted > 200 || i === items.length - 1) {
                $('many-progress').value = (i + 1) / items.length;
                showResults(time, i + 1 < items.length ? items.length : 0);
                await new Promise((resolve) => setTimeout(resolve));
                if (stopped()) return;
                painted = performance.now();
            }
        }
    } catch (error) {
        console.error(error);
        if (!stopped()) message(/fetch|network|load/i.test(error?.message) ? 'The reviews could not be loaded. Check your connection and try again.' : `Something went wrong: ${error?.message || error}`);
    } finally {
        if (!stopped()) setRunning(false);
    }
}

function setRunning(on) {
    $('run').disabled = on;
    $('stop').hidden = !on;
    $('many-progress').hidden = !on;
    $('many-progress').value = 0;
    $('export').hidden = on || !rows.length;
}

const milliseconds = ({ total, n }) => !n ? 'remembered' : total / n < 1 ? 'under 1 ms' : `${Math.round(total / n)} ms`;

function showResults(time, outOf) {
    const present = Object.keys(METHODS).filter((key) => rows[0]?.answers[key]);
    const graded = rows.filter((row) => row.label);
    const results = $('results');
    results.replaceChildren();
    if (graded.length) {
        const scores = Object.fromEntries(present.map((key) => [key, measure(rows, key, HAS_PROBABILITY[key])]));
        results.append(el('div', { class: 'scroll' }, el('table', {},
            el('caption', {}, `Same answer as the label, on ${plural(graded.length, 'text')}${outOf ? ` so far (of ${outOf})` : ''}`),
            el('thead', {}, el('tr', {}, ...['Method', 'Correct', 'Said “neutral”', 'At least 95% sure, but wrong', 'Time per text'].map((h) => el('th', { scope: 'col' }, h)))),
            el('tbody', {}, ...present.map((key) => {
                const s = scores[key], [low, high] = s.interval;
                return el('tr', {}, el('th', { scope: 'row' }, METHODS[key]),
                    el('td', {}, `${Math.round(100 * s.accuracy)}% (${s.correct} of ${s.n})`,
                        el('div', { class: 'bar', role: 'img', 'aria-label': `likely range ${Math.round(100 * low)}% to ${Math.round(100 * high)}%` },
                            el('div', { class: 'fill', style: `width:${100 * s.accuracy}%` }),
                            el('div', { class: 'range', style: `left:${100 * low}%;width:${100 * (high - low)}%` }))),
                    el('td', {}, HAS_PROBABILITY[key] && !s.neutral ? 'never' : String(s.neutral)),
                    el('td', {}, HAS_PROBABILITY[key] ? `${s.sureWrong} of ${s.sure} times` : 'gives no percentage'),
                    el('td', {}, milliseconds(time[key])));
            })))));
        results.append(el('p', { class: 'small' }, 'The thin line shows the range where the true accuracy probably lies (a 95% interval). If two ranges overlap a lot, you need more texts to be sure which method is better.'));
        results.append(kindTable(graded, present));
    }
    if (!outOf) results.append(showMistakes(present, graded.length > 0));
}

function kindTable(graded, present) {
    const kindOf = (row) => row.group || `Labeled ${row.label}`;
    const kinds = [...new Set(graded.map(kindOf))];
    if (!graded[0].group) kinds.sort().reverse();
    return el('div', { class: 'scroll' }, el('table', {},
        el('caption', {}, 'Correct answers for each kind of text'),
        el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Kind of text'), ...present.map((key) => el('th', { scope: 'col' }, METHODS[key])))),
        el('tbody', {}, ...kinds.map((kind) => {
            const some = graded.filter((row) => kindOf(row) === kind);
            return el('tr', {}, el('th', { scope: 'row' }, kind), ...present.map((key) => el('td', {}, `${some.filter((row) => row.answers[key].label === row.label).length} of ${some.length}`)));
        }))));
}

function showMistakes(present, anyLabels) {
    const box = el('div', {});
    const pick = el('select', { id: 'mistakes-by' }, ...(anyLabels
        ? [...present.map((key) => el('option', { value: key }, `Mistakes by ${METHODS[key]}`)), el('option', { value: 'all' }, 'Every method wrong'), el('option', { value: 'any' }, 'All texts')]
        : [el('option', { value: 'any' }, 'All texts')]));
    pick.value = anyLabels ? present.at(-1) : 'any';
    const list = el('ul', { class: 'mistakes' });
    const count = el('p', { class: 'small', role: 'status' });
    const more = el('button', { type: 'button', class: 'btn btn-outline btn-small' }, 'Show more');
    const wrong = (row, key) => row.label && row.answers[key].label !== row.label;
    const draw = () => {
        const by = pick.value;
        let chosen = rows.filter((row) => by === 'any' || (by === 'all' ? present.every((key) => wrong(row, key)) : wrong(row, by)));
        if (HAS_PROBABILITY[by]) chosen = chosen.sort((a, b) => Math.abs(b.answers[by].score - 0.5) - Math.abs(a.answers[by].score - 0.5));
        count.textContent = `${plural(chosen.length, 'text')}${HAS_PROBABILITY[by] && chosen.length > 1 ? ', most confident mistakes first' : ''}.`;
        list.replaceChildren(...chosen.slice(0, mistakesShown).map((row) => el('li', {},
            el('p', {}, row.text.length > 260 ? `${row.text.slice(0, 250)}… ` : `${row.text} `, el('button', { type: 'button', class: 'linklike', onclick: () => lookInside(row.text) }, 'Look inside')),
            el('div', { class: 'small' }, row.label ? el('span', {}, 'Label: ', el('strong', { class: `is-${row.label}` }, row.label)) : null,
                ...present.map((key) => el('span', {}, `${METHODS[key]}: `, el('span', { class: `is-${row.answers[key].label}` }, row.answers[key].label), HAS_PROBABILITY[key] ? ` (${sureness(row.answers[key])})` : ''))))));
        more.hidden = chosen.length <= mistakesShown;
    };
    pick.addEventListener('change', () => { mistakesShown = MISTAKES_PER_PAGE; draw(); });
    more.addEventListener('click', () => { mistakesShown += 20; draw(); });
    box.append(el('label', {}, 'Show ', pick), count, list, more);
    draw();
    return box;
}

function lookInside(text) {
    setSentence(clean(text));
    $('text').scrollIntoView({ block: 'start' });
    $('text').focus({ preventScroll: true });
}

function exportResults() {
    const present = Object.keys(METHODS).filter((key) => rows[0]?.answers[key]);
    const header = ['text', 'label', ...present.flatMap((key) => [METHODS[key], `${METHODS[key]} score`])];
    const lines = rows.map((row) => [row.text, row.label ?? '', ...present.flatMap((key) => [row.answers[key].label, Number(row.answers[key].score.toFixed(4))])]);
    const blob = new Blob(['\ufeff', [header, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv' });
    const link = el('a', { href: URL.createObjectURL(blob), download: 'sentiment-results.csv' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

function chooseSource() {
    const source = $('source').value;
    $('size-label').hidden = source !== 'reviews';
    $('own-box').hidden = source !== 'own';
    $('source-note').textContent = SOURCE_NOTES[source];
}

$('own').value = OWN_START;
$('source').addEventListener('change', chooseSource);
$('own-file').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    if (file.size > 5e6) { $('many-message').textContent = 'That file is larger than 5 MB. Choose a smaller one.'; return; }
    $('own').value = (await file.text()).replace(/^\ufeff/, '');
    $('many-message').textContent = '';
});
$('run').addEventListener('click', gradeMethods);
$('stop').addEventListener('click', () => {
    run++;
    setRunning(false);
    if (rows.length) showResults(timing, 0); // grade what there is
    $('many-message').textContent = rows.length ? `Stopped after ${plural(rows.length, 'text')}. Press “Grade the methods” to start again.` : 'Stopped.';
});
$('export').addEventListener('click', exportResults);

// ---------------------------------------------------------------- 3. change one word

function useSwap(name) {
    [$('template').value, $('fillers').value] = SWAPS[name];
    swapRun++;
    $('swap').disabled = false;
    $('swap-results').replaceChildren();
    $('swap-message').textContent = '';
}

async function scoreSwaps() {
    const id = ++swapRun;
    const message = (text) => { $('swap-message').textContent = text; };
    const template = clean($('template').value);
    const words = [...new Set($('fillers').value.split(/[,\n]/).map(clean).filter(Boolean))];
    message('');
    $('swap-results').replaceChildren();
    if (!/_+/.test(template)) { message('Put ___ (underscores) in the sentence to mark where the word goes.'); return; }
    if (words.length < 2) { message('Give at least two words, separated by commas, so that there is something to compare.'); return; }
    if (words.length > 30) message('Only the first 30 words are used.');
    $('swap').disabled = true;
    try {
        let useNeural = $('swap-neural').checked;
        if (useNeural) {
            try { await ensureNeural(); } catch { useNeural = false; message('DistilBERT could not be loaded, so only the other three are shown.'); }
        }
        const scored = [];
        for (const word of words.slice(0, 30)) {
            const text = template.replace(/_+/g, () => word);
            const answers = Object.fromEntries(['afinn', 'vader', 'bayes'].map((key) => [key, methods[key].analyze(text)]));
            if (useNeural) answers.neural = await askNeural(text);
            if (id !== swapRun) return;
            scored.push({ word, text, answers });
        }
        showSwaps(scored, useNeural);
    } catch (error) {
        console.error(error);
        if (id === swapRun) message(`Something went wrong: ${error?.message || error}`);
    } finally {
        if (id === swapRun) $('swap').disabled = false;
    }
}

function showSwaps(scored, useNeural) {
    const main = useNeural ? 'neural' : 'bayes';
    scored.sort((a, b) => b.answers[main].score - a.answers[main].score);
    const spread = (key) => {
        const scores = scored.map((row) => row.answers[key].score);
        return [Math.min(...scores), Math.max(...scores)];
    };
    const [low, high] = spread(main);
    const steady = ['afinn', 'vader'].filter((key) => { const [a, z] = spread(key); return a === z; }).map((key) => METHODS[key]);
    const chance = (key, row) => el('td', {}, percent(row.answers[key].score),
        el('div', { class: 'bar', 'aria-hidden': 'true' }, el('div', { class: 'fill', style: `width:${100 * row.answers[key].score}%` })));
    $('swap-results').replaceChildren(
        el('p', {}, 'These numbers describe the programs, not the people, places or jobs. Neither a high score nor a low one is a fact about anyone.'),
        el('p', { class: 'message plain' }, `Changing one word moves ${METHODS[main]} from ${percent(low)} to ${percent(high)} positive.`
            + (steady.length ? ` ${steady.join(' and ')} ${steady.length > 1 ? 'give' : 'gives'} every sentence the same score, because a word list has no opinion about a word it rates 0 or does not contain.` : '')),
        el('div', { class: 'scroll' }, el('table', {},
            el('thead', {}, el('tr', {}, ...['Word', ...(useNeural ? ['DistilBERT, % positive'] : []), 'Naive Bayes, % positive', 'VADER', 'AFINN'].map((h) => el('th', { scope: 'col' }, h)))),
            el('tbody', {}, ...scored.map((row) => el('tr', {}, el('th', { scope: 'row' }, row.word), useNeural ? chance('neural', row) : null, chance('bayes', row),
                el('td', {}, signed(row.answers.vader.score)), el('td', {}, signed(row.answers.afinn.score, 0))))))),
        el('p', { class: 'small' }, 'If a program like this sorted comments, applications or customer messages, some people could be treated worse for naming who they are or where they are from. One sentence is not proof, though: try a different one. Which differences stay, and which disappear?'),
        useNeural ? el('p', { class: 'small' }, 'Scores in the middle are fragile. The compressed copies of DistilBERT used on a GPU and on a CPU can differ by 50 points on the same sentence, so do not read much into the exact order.') : '');
}

for (const name of Object.keys(SWAPS)) $('swap-presets').append(el('button', { type: 'button', class: 'chip', onclick: () => useSwap(name) }, name));
$('swap').addEventListener('click', scoreSwaps);
$('template').addEventListener('keydown', (event) => { if (event.key === 'Enter' && !$('swap').disabled) scoreSwaps(); });

// ---------------------------------------------------------------- start

function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('theme-icon').textContent = theme === 'dark' ? '🌙' : '☀️';
    try { localStorage.setItem('theme', theme); } catch { /* private browsing */ }
}
$('theme-toggle').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
setTheme(document.documentElement.dataset.theme);

async function getJson(name) {
    const response = await fetch(new URL(`../data/${name}`, import.meta.url));
    if (!response.ok) throw new Error(`could not load ${name} (${response.status})`);
    return response.json();
}

async function start() {
    const waiting = $('agreement');
    waiting.textContent = 'Loading the word lists…';
    $('run').disabled = $('swap').disabled = true;
    try {
        const [afinn, vader, bayes] = await Promise.all(['afinn.json', 'vader.json', 'naive-bayes.json'].map(getJson));
        Object.assign(methods, { afinn: new Afinn(afinn), vader: new Vader(vader), bayes: new NaiveBayes(bayes) });
        $('run').disabled = $('swap').disabled = false;
        analyzeSentence();
    } catch (error) {
        console.error(error);
        waiting.replaceChildren('The word lists could not be loaded. Check your connection. ', el('button', { type: 'button', class: 'btn btn-secondary btn-small', onclick: start }, 'Try again'));
    }
}

chooseSource();
useSwap('Countries');
start();
