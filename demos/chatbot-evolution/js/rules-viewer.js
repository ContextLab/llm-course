/** A searchable list of A.L.I.C.E.'s rules. */

import { h } from '../../eliza/js/eliza-breakdown-renderer.js';

const PAGE = 25;

export class RulesViewer {
    /** @param {(text: string) => void} say called with a pattern the visitor wants to try */
    constructor(container, alice, say) {
        Object.assign(this, { container, alice, say, page: 0, found: [] });
        this.search = h('input', { type: 'search', class: 'text-input', placeholder: 'Search patterns and answers, such as ROBOT', 'aria-label': 'Search the rules', maxlength: 100, oninput: () => this.filter() });
        this.where = h('select', { class: 'select-input', 'aria-label': 'Where to search', onchange: () => this.filter() },
            h('option', { value: 'pattern' }, 'in patterns'), h('option', { value: 'template' }, 'in answers'));
        this.file = h('select', { class: 'select-input', 'aria-label': 'File', onchange: () => this.filter() },
            h('option', { value: '' }, 'All files'), alice.files.map((name, i) => h('option', { value: i }, name)));
        this.count = h('p', { class: 'status-line', role: 'status' });
        this.list = h('div', { class: 'rules-list' });
        this.pager = h('div', { class: 'pager' });
        container.replaceChildren(
            h('p', { class: 'hint' }, 'These are the rules A.L.I.C.E. runs on in this demo, in her own language, AIML. Many only redirect to another rule with <srai>.'),
            h('div', { class: 'input-row wrap' }, this.search, this.where, this.file), this.count, this.list, this.pager);
        this.filter();
    }

    filter() {
        const query = this.search.value.trim().toUpperCase();
        const column = this.where.value === 'pattern' ? 0 : 1;
        const { rules } = this.alice;
        this.found = [];
        for (let i = 0; i < rules.length; i++) {
            if (this.file.value !== '' && rules[i][2] !== Number(this.file.value)) continue;
            if (query && !(column === 0 ? rules[i][0] : rules[i][1].toUpperCase()).includes(query)) continue;
            this.found.push(i);
        }
        // An exact match first, then patterns that start with the search.
        if (query && column === 0) {
            const score = i => (rules[i][0] === query ? 0 : rules[i][0].startsWith(`${query} `) ? 1 : 2);
            this.found.sort((a, b) => score(a) - score(b));
        }
        this.page = 0;
        this.draw();
    }

    draw() {
        const pages = Math.max(1, Math.ceil(this.found.length / PAGE));
        this.count.textContent = this.found.length === 0 ? 'No rules match. Try a shorter search.'
            : `${this.found.length.toLocaleString('en-US')} of ${this.alice.rules.length.toLocaleString('en-US')} rules`;
        this.list.replaceChildren(...this.found.slice(this.page * PAGE, (this.page + 1) * PAGE).map(index => {
            const { pattern, that, template, file } = this.alice.describe(index);
            const plain = !/[*_]/.test(pattern) && !that;
            return h('div', { class: 'rule' },
                h('div', { class: 'rule-head' }, h('code', { class: 'pattern-chip' }, pattern), that ? [h('span', {}, 'if she just said'), h('code', { class: 'pattern-chip' }, that)] : null,
                    h('small', {}, file), plain ? h('button', { type: 'button', class: 'link-btn', onclick: () => this.say(pattern) }, 'Say it') : null),
                h('pre', { class: 'aiml' }, template));
        }));
        const go = step => () => { this.page += step; this.draw(); this.count.scrollIntoView({ block: 'center' }); };
        this.pager.replaceChildren(...(pages === 1 ? [] : [
            h('button', { type: 'button', class: 'btn btn-secondary btn-sm', disabled: this.page === 0, onclick: go(-1) }, 'Previous'),
            h('span', {}, `Page ${this.page + 1} of ${pages.toLocaleString('en-US')}`),
            h('button', { type: 'button', class: 'btn btn-secondary btn-sm', disabled: this.page >= pages - 1, onclick: go(1) }, 'Next')]));
    }
}
