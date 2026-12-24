/** The "Vocabulary" view: search everything that a tokenizer can produce. */
import { ModelStatus } from '../../shared/js/model-loader.js';
import { TOKENIZERS, load } from './tokenizers.js';
import { $, el, say, chooser, chips } from './ui.js';

const PAGE = 50;
const number = (n) => n.toLocaleString('en-US');

const ABOUT = {
    gpt2: 'IDs 0 to 255 are the 256 single bytes. After that the entries are in the order in which training created them, so low numbers are very common strings (256 is “␣t”). Its only special token, <|endoftext|>, marks the border between two documents.',
    bert: 'Only lowercase, because this version of BERT ignores capitals. Its special tokens: [CLS] opens every text, [SEP] ends or separates texts, [MASK] hides a word that the model has to guess, [PAD] fills up short texts, [UNK] stands for anything the vocabulary cannot write. 994 more entries, [unused0] to [unused993], were left free for later use.',
    t5: 'Roughly sorted by how common a piece is. T5 learned English, French, German and Romanian, so pieces of all four are here. Special tokens: </s> ends a text, <pad> fills up short ones, <unk> stands for anything unknown, and <extra_id_0> to <extra_id_99> mark gaps that the model has to fill.',
    gpt4o: 'About four times as many entries as GPT-2, many of them in languages other than English. The longest entries are mostly runs of spaces, dashes and stars from code. Among the long Chinese entries are lottery advertisements and some adult content: spam that was common in the web pages the vocabulary was built from.',
    qwen3: 'Many entries are Chinese. Its special tokens do much more than GPT-2’s single one: they mark who is speaking in a chat (<|im_start|>), pictures, tool calls, and the model’s own reasoning (<think>).'
};
const TYPES = {
    all: 'All entries', start: 'Starts a word', inside: 'Continues a word, or a symbol', fragment: 'Part of a character', special: 'Special tokens', placeholder: 'Unused'
};
const TYPE_NAMES = { start: 'starts a word', inside: 'continues a word, or a symbol', fragment: 'part of a character', special: 'special token', placeholder: 'unused' };
const SEARCHES = ['the', ' the', 'straw', 'ization', '2024', '中', '🍕', 'SolidGoldMagikarp'];
const NOTES = {
    solidgoldmagikarp: 'SolidGoldMagikarp is the name of a Reddit user who posted so often that GPT-2’s tokenizer training gave the name its own entry. The text that the model itself was trained on seems to have hardly contained it, so the model never learned what it means, and models with this vocabulary reacted strangely to it. People now call such entries “glitch tokens”.'
};

export function initVocabulary() {
    let key = 'gpt2';
    let tokenizer = null;
    let results = [];
    let page = 0;
    const status = new ModelStatus($('vocabulary-status'), { onRetry: () => choose(key) });

    $('vocabulary-picker').replaceChildren(...TOKENIZERS.map((info) => {
        const button = el('button', { type: 'button', className: 'chip' }, info.name, el('small', {}, ` ${info.year}`));
        button.dataset.key = info.key;
        return button;
    }));
    const mark = chooser($('vocabulary-picker'), 'key', choose);
    $('vocabulary-type').append(...Object.entries(TYPES).map(([value, label]) => el('option', { value }, label)));
    chips($('vocabulary-examples'), SEARCHES.map((query) => ({ label: query.replace(' ', '␣'), query })), ({ query }) => {
        $('vocabulary-search').value = query;
        $('vocabulary-type').value = 'all';
        search();
    });

    async function choose(next) {
        key = next;
        mark(key);
        tokenizer = null;
        const info = TOKENIZERS.find((t) => t.key === key);
        status.render('loading', `Getting the ${info.name} vocabulary (${info.megabytes} MB, only downloaded once)…`);
        search();
        try {
            const result = await load(key);
            if (key !== next) return; // another one was chosen in the meantime
            tokenizer = result;
            status.element.replaceChildren();
        } catch (error) {
            if (key === next) status.fail(`The ${info.name} vocabulary`, error);
        }
        if (key === next) search();
    }

    function search() {
        page = 0;
        const query = $('vocabulary-search').value;
        const types = tokenizer ? new Set(tokenizer.entries.map((e) => e.type)) : null;
        for (const option of $('vocabulary-type').options) option.hidden = option.disabled = Boolean(types) && option.value !== 'all' && !types.has(option.value);
        if ($('vocabulary-type').selectedOptions[0]?.disabled) $('vocabulary-type').value = 'all';
        const type = $('vocabulary-type').value;
        const order = $('vocabulary-order').value;
        results = tokenizer ? tokenizer.search({ query, type, order }) : [];
        say($('vocabulary-about'), NOTES[query.trim().toLowerCase()] || ABOUT[key]);
        if (!tokenizer) $('vocabulary-count').textContent = '';
        else {
            const name = tokenizer.info.name, all = number(tokenizer.vocabulary.size);
            $('vocabulary-count').textContent = results.length
                ? `${number(results.length)} of ${name}’s ${all} entries.`
                : `None of ${name}’s ${all} entries matches “${query}”. The tokenizer can still handle it, by putting it together from smaller pieces${tokenizer.info.bytes ? '' : ' if it knows all the characters'}.`;
        }
        draw();
    }

    function draw() {
        const rows = results.slice(page * PAGE, (page + 1) * PAGE);
        const pages = Math.max(1, Math.ceil(results.length / PAGE));
        $('vocabulary-table').replaceChildren(...(rows.length ? [
            el('thead', {}, el('tr', {}, ...['ID', 'Text', 'Entry as stored', 'What it is', 'Length'].map((h) => el('th', { scope: 'col' }, h)))),
            el('tbody', {}, ...rows.map((e) => el('tr', {},
                el('td', {}, String(e.id)), el('td', {}, el('span', { className: `token plain${e.type === 'special' ? ' special' : ''}` }, e.text)),
                el('td', {}, el('code', {}, e.raw)), el('td', {}, TYPE_NAMES[e.type]), el('td', {}, String(e.length)))))
        ] : []));
        $('vocabulary-page').textContent = results.length ? `Page ${number(page + 1)} of ${number(pages)}` : '';
        $('vocabulary-prev').disabled = page === 0;
        $('vocabulary-next').disabled = page + 1 >= pages;
    }

    $('vocabulary-search').addEventListener('input', search);
    $('vocabulary-type').addEventListener('change', search);
    $('vocabulary-order').addEventListener('change', search);
    $('vocabulary-prev').addEventListener('click', () => { page--; draw(); });
    $('vocabulary-next').addEventListener('click', () => { page++; draw(); });

    return {
        open() { if (!tokenizer) choose(key); },
        show(next, query) {
            $('vocabulary-search').value = query;
            $('vocabulary-type').value = 'all';
            choose(next);
        }
    };
}
