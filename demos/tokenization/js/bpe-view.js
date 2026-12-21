/** The "How BPE works" view: learn merges from a text, or replay GPT-2's merges on one. */
import { ModelStatus } from '../../shared/js/model-loader.js';
import { load, showSpaces, splitIntoCharacters, readable, countCharacters, firstCharacters } from './tokenizers.js';
import { Trainer, Encoder, rankMerges, CHAR_TO_BYTE } from './bpe.js';
import { TRAINING, ENCODING } from './examples.js';
import { $, el, say, chooser, chips } from './ui.js';

const LIMIT = { train: 5000, encode: 300 };
const PAIRS_SHOWN = 8;
const number = (n) => n.toLocaleString('en-US');

export function initBpe() {
    let mode = 'train';
    let rule = 'bpe';
    let run = null; // a Trainer or an Encoder
    let gpt2 = null;
    let ranks = null;
    let timer = null;
    const texts = { train: TRAINING[0].text, encode: ENCODING[0].text };
    const status = new ModelStatus($('bpe-status'), { onRetry: start });

    /** Pieces of GPT-2's vocabulary are byte codes; show what they stand for. */
    const show = (text) => {
        if (mode === 'train') return showSpaces(text);
        const isBytes = Array.from(text).every((c) => CHAR_TO_BYTE.has(c)) && text !== '<|endoftext|>';
        return isBytes ? readable({ parts: splitIntoCharacters([text])[0] }) : text;
    };
    const token = (text, extra = '') => el('span', { className: `token plain${extra}` }, show(text));

    async function start() {
        stop();
        const typed = $('bpe-input').value;
        texts[mode] = typed;
        const text = firstCharacters(typed, LIMIT[mode]);
        say($('bpe-message'), typed.length > text.length ? `Only the first ${number(LIMIT[mode])} characters are used here.` : '');
        run = null;
        if (mode === 'encode' && !gpt2) {
            status.render('loading', 'Downloading GPT-2’s tokenizer (2.1 MB, only needed once)…');
            draw();
            try {
                gpt2 = await load('gpt2');
                ranks = rankMerges(gpt2.merges);
                status.element.replaceChildren();
            } catch (error) {
                status.fail('GPT-2’s tokenizer', error);
                return;
            }
            return start(); // the text or the mode may have changed while waiting
        }
        if (mode === 'train') status.element.replaceChildren();
        run = mode === 'train' ? new Trainer(text, rule) : new Encoder(text, ranks);
        draw();
    }

    /* ---------- Controls ---------- */

    function step() {
        if (!run?.step()) stop();
        draw();
    }
    function stop() {
        clearInterval(timer);
        timer = null;
        $('bpe-play').textContent = 'Play';
    }
    $('bpe-step').addEventListener('click', () => { stop(); step(); });
    $('bpe-back').addEventListener('click', () => { stop(); run?.back(); draw(); });
    $('bpe-end').addEventListener('click', () => { stop(); while (run?.step()); draw(); });
    $('bpe-restart').addEventListener('click', start);
    $('bpe-play').addEventListener('click', () => {
        if (timer) return stop();
        timer = setInterval(step, 900);
        $('bpe-play').textContent = 'Pause';
        step();
    });
    $('bpe-input').addEventListener('input', start);
    $('new-word').addEventListener('input', drawNewWord);

    const markMode = chooser($('bpe-mode'), 'mode', setMode);
    const markRule = chooser($('rule'), 'rule', (value) => { rule = value; markRule(rule); start(); });

    function setMode(value) {
        mode = value;
        markMode(mode);
        const train = mode === 'train';
        $('bpe-intro').textContent = train
            ? 'How a vocabulary is made. Start with single characters, find the best pair of neighbors, join it everywhere, and repeat. Real tokenizers do this on billions of words; here you can watch it on a few.'
            : 'How a finished tokenizer cuts new text. GPT-2 learned 50,000 merges, in order. To cut a text, split it into bytes and keep applying whichever possible merge was learned first. No counting happens at this stage.';
        $('bpe-label').textContent = train ? 'Training text' : 'Text to cut up';
        $('rule-field').hidden = !train;
        $('try-word').hidden = !train;
        $('trees-section').hidden = train;
        $('bpe-words-title').textContent = train ? 'The words so far' : 'The text so far';
        $('bpe-pairs-title').textContent = train ? 'Pairs to choose from' : 'Possible merges';
        chips($('bpe-examples'), train ? TRAINING : ENCODING, (item) => {
            $('bpe-input').value = item.text;
            if (item.word) $('new-word').value = item.word;
            start();
        });
        $('bpe-input').value = texts[mode];
        start();
    }

    /* ---------- Drawing ---------- */

    function draw() {
        const best = run?.best;
        const empty = !run || !(run.words || run.chunks).length;
        for (const id of ['bpe-step', 'bpe-play', 'bpe-end']) $(id).disabled = !best;
        $('bpe-back').disabled = $('bpe-restart').disabled = !run?.merges.length;
        if (!best) stop();
        drawNow(empty);
        drawWords();
        drawPairs();
        $('bpe-merges').replaceChildren(...(run?.merges || []).map((m) => el('li', {}, token(m.a), ' + ', token(m.b), ' → ', token(m.joined),
            el('small', {}, mode === 'train' ? ` seen ${number(m.count)} times` : ` GPT-2’s merge number ${number(m.rank)}`))));
        if (!run?.merges.length) $('bpe-merges').replaceChildren(el('li', { className: 'none' }, 'None yet.'));
        if (mode === 'train') drawNewWord();
        else drawTrees();
    }

    function drawNow(empty) {
        const node = $('bpe-now');
        node.hidden = !run;
        if (!run) return;
        const best = run.best;
        const last = run.merges.at(-1);
        const parts = [];
        if (empty) parts.push('Type some text above to begin.');
        else if (last) parts.push(`Merge ${run.merges.length}: joined `, token(last.a), ' and ', token(last.b), ' into ', token(last.joined), '. ');
        else parts.push(mode === 'train' ? 'Every word is still in single characters. ' : 'Every chunk is still in single bytes. ');
        if (!empty && best) {
            parts.push('Next: ', token(best.a), ' + ', token(best.b));
            if (mode === 'encode') parts.push(`, because GPT-2 learned it earlier (number ${number(best.rank)}) than any other pair here.`);
            else {
                parts.push(rule === 'bpe' ? `, the most frequent pair (${number(best.count)} times).` : `, the pair with the highest score (${best.score.toPrecision(2)}).`);
                if (run.tied > 1) parts.push(` ${run.tied} pairs are tied; the one that comes first in the text wins.`);
            }
        } else if (!empty && mode === 'train') {
            parts.push(run.merges.length ? 'Done: ' : 'Nothing to learn: ', 'no pair of neighbors occurs more than once, so there is no pattern left to learn.');
        } else if (!empty) {
            parts.push(...compareWithGpt2());
        }
        node.replaceChildren(...parts);
    }

    /** The check that this really is the algorithm: ask the tokenizer itself for the same text. */
    function compareWithGpt2() {
        const ours = run.tokens.map((t) => gpt2.vocabulary.get(t));
        const text = firstCharacters($('bpe-input').value, LIMIT.encode);
        const theirs = gpt2.encode(text).map((p) => p.id);
        const same = ours.length === theirs.length && ours.every((id, i) => id === theirs[i]);
        return [same
            ? `Done: GPT-2 has no merge for any pair that is left. Asked separately, the real GPT-2 tokenizer gives the same ${theirs.length === 1 ? 'token' : `${theirs.length} tokens`}: ${theirs.join(', ')}.`
            : `Done, but the real GPT-2 tokenizer gives something else: ${theirs.join(', ')}. Please report this as a bug.`];
    }

    function drawWords() {
        const best = run?.best;
        const newest = run?.merges.at(-1)?.joined;
        const rows = (run?.words || run?.chunks || []).slice(0, 80).map(({ pieces, count }) => {
            const row = el('div', { className: 'word' });
            pieces.forEach((piece, i) => {
                const next = best && ((piece.text === best.a && pieces[i + 1]?.text === best.b) || (piece.text === best.b && pieces[i - 1]?.text === best.a));
                row.append(token(piece.text, `${piece.text === newest ? ' new' : ''}${next ? ' next' : ''}`));
            });
            if (mode === 'train') row.append(el('small', {}, `× ${count}`));
            return row;
        });
        $('bpe-words').replaceChildren(...rows);
        const hidden = (run?.words || run?.chunks || []).length - rows.length;
        const text = firstCharacters($('bpe-input').value, LIMIT[mode]);
        $('bpe-numbers').textContent = !run || !rows.length ? '' : (hidden > 0 ? `${number(hidden)} more not shown. ` : '') + (mode === 'train'
            ? `Vocabulary: ${number(run.vocabulary.size)} pieces (${number(run.alphabet.size)} characters + ${number(run.vocabulary.size - run.alphabet.size)} merged). The text now takes ${number(run.tokenCount)} tokens.${rule === 'bpe' ? ' ␣ is the space in front of a word, so the very first word, which has none, is listed separately.' : ' ## marks pieces that continue a word.'}`
            : `${number(run.tokenCount)} tokens for ${number(countCharacters(text))} characters. Merges never cross the gaps between chunks.`);
    }

    function drawPairs() {
        const table = $('bpe-pairs');
        if (!run) return table.replaceChildren();
        const train = mode === 'train';
        const wordpiece = train && rule === 'wordpiece';
        const heads = ['Pair', 'Becomes', ...(train ? ['Times'] : ['Learned as number']), ...(wordpiece ? ['Score'] : [])];
        const rows = run.pairs.slice(0, PAIRS_SHOWN).map((p, i) => el('tr', { className: i === 0 && run.best ? 'winner' : '' },
            el('td', {}, token(p.a), ' ', token(p.b)), el('td', {}, token(p.joined)),
            el('td', {}, train ? number(p.count) : p.rank ? number(p.rank) : 'never'),
            ...(wordpiece ? [el('td', {}, p.score.toPrecision(2))] : [])));
        const more = run.pairs.length - rows.length;
        const caption = [
            ...(wordpiece ? ['Score = times the pair occurs ÷ (times the first piece occurs × times the second occurs). '] : []),
            ...(rows.length ? (more > 0 ? [`${number(more)} more pairs not shown.`] : []) : ['No pairs left.'])
        ].join('');
        return table.replaceChildren(el('caption', {}, caption), ...(rows.length ? [el('thead', {}, el('tr', {}, ...heads.map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, ...rows)] : []));
    }

    function drawNewWord() {
        const word = $('new-word').value;
        const known = run && word.trim() ? run.encode(word) : [];
        $('new-word-result').replaceChildren(...known.map((t) => token(t.text, t.unknown ? ' unknown' : '')));
        const seen = run?.words?.some((w) => w.word.trim() === word.trim());
        $('new-word-note').textContent = !word.trim() ? 'Type a word.'
            : known.some((t) => t.unknown) ? 'The marked piece contains a character that is not in the training text, so this small vocabulary cannot write it. GPT-2 avoids this by starting from all 256 bytes.'
                : !run?.merges.length ? 'Nothing has been learned yet, so the word is cut into single characters. Press “Next merge” or “Run to the end” and watch this change.'
                    : `${known.length} token${known.length === 1 ? '' : 's'}. ${seen ? 'This word is in the training text.' : 'This word is not in the training text, but its pieces are.'}`;
    }

    function drawTrees() {
        const branch = (piece) => el('li', {}, token(piece.text), ...(piece.left ? [el('ul', {}, branch(piece.left), branch(piece.right))] : []));
        const roots = (run?.chunks || []).flatMap((c) => c.pieces).slice(0, 40);
        $('trees').replaceChildren(...roots.map((piece) => el('ul', { className: 'tree' }, branch(piece))));
    }

    markRule(rule);
    $('new-word').value = TRAINING[0].word;
    let opened = false;
    const open = () => { if (!opened) { opened = true; setMode(mode); } };
    return {
        open,
        demonstrate() {
            opened = true;
            rule = 'bpe';
            markRule(rule);
            texts.train = TRAINING[0].text;
            $('new-word').value = TRAINING[0].word;
            setMode('train');
        }
    };
}
