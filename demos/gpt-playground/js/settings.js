/** The sliders that act on the probabilities, shared by the first three activities. */
import { h } from './draw.js';
import { NEUTRAL } from './sampling.js';

const TOP_K = [1, 2, 3, 5, 10, 20, 50, 100, 0];

const SLIDERS = [
    { name: 'temperature', label: 'Temperature', min: 0, max: 2, step: 0.1, show: (v) => v.toFixed(1),
      help: 'Low: favor likely tokens even more. High: give unlikely ones a chance. 0 always takes the top token (greedy decoding).' },
    { name: 'topK', label: 'Top-k', min: 0, max: TOP_K.length - 1, step: 1, show: (v) => (v ? String(v) : 'off'),
      toValue: (n) => TOP_K[n], toSlider: (v) => TOP_K.indexOf(v), help: 'Keep only the k most likely tokens.' },
    { name: 'topP', label: 'Top-p (nucleus)', min: 0.05, max: 1, step: 0.05, show: (v) => (v < 1 ? v.toFixed(2) : 'off'),
      help: 'Keep the fewest top tokens whose probabilities add up to p.' },
    { name: 'penalty', label: 'Repetition penalty', min: 1, max: 2, step: 0.05, show: (v) => (v > 1 ? v.toFixed(2) : 'off'),
      help: 'Lower the scores of tokens that are already in the text.' }
];

const PRESETS = [
    ['Model’s own', NEUTRAL],
    ['Always the top token', { ...NEUTRAL, temperature: 0 }],
    ['Careful', { temperature: 0.7, topK: 0, topP: 0.9, penalty: 1 }],
    // Hotter than this, or without top-p, small models write word salad rather than anything wild.
    ['Wild', { temperature: 1.3, topK: 0, topP: 0.9, penalty: 1 }]
];

/** @param {(settings: object) => void} onChange */
export function settingsPanel(settings, onChange) {
    const inputs = SLIDERS.map((slider) => {
        const { name, label, min, max, step, help } = slider;
        const output = h('output', { htmlFor: `set-${name}` });
        const input = h('input', { type: 'range', className: 'form-range', id: `set-${name}`, min, max, step, 'aria-describedby': `help-${name}` });
        const show = () => {
            input.value = slider.toSlider ? slider.toSlider(settings[name]) : settings[name];
            output.textContent = slider.show(settings[name]);
            input.setAttribute('aria-valuetext', output.textContent);
        };
        input.addEventListener('input', () => {
            settings[name] = slider.toValue ? slider.toValue(Number(input.value)) : Number(input.value);
            show();
            onChange(settings);
        });
        const element = h('div', { className: 'setting' }, h('label', { htmlFor: `set-${name}` }, label), output, input, h('small', { id: `help-${name}` }, help));
        return { element, show };
    });
    const presets = h('div', { className: 'examples', role: 'group', 'aria-label': 'Ready-made settings' }, PRESETS.map(([name, values]) =>
        h('button', { type: 'button', className: 'pill', onclick: () => { Object.assign(settings, values); inputs.forEach((i) => i.show()); onChange(settings); } }, name)));
    inputs.forEach((i) => i.show());
    return h('div', { className: 'settings' }, h('h3', {}, 'Settings'), presets, inputs.map((i) => i.element));
}

/** The settings in words, for captions. */
export function describe({ temperature, topK, topP, penalty }) {
    const parts = [temperature === 0 ? 'always the top token' : `temperature ${temperature.toFixed(1)}`];
    if (temperature > 0 && topK) parts.push(`top-k ${topK}`);
    if (temperature > 0 && topP < 1) parts.push(`top-p ${topP.toFixed(2)}`);
    if (penalty > 1) parts.push(`repetition penalty ${penalty.toFixed(2)}`);
    return parts.join(', ');
}
