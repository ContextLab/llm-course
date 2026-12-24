/**
 * A small reconstruction of PARRY (Kenneth Colby, Stanford, 1972), a program that played
 * a man who believes the mob is after him. Colby's program was much larger. This one keeps
 * the idea: three feelings that persist from turn to turn and decide how a topic is answered.
 *
 *   message -> first topic that matches -> update feelings -> pick a line for that mood
 *
 * trace() works out a reply without changing anything; reply() commits it.
 */

import { TOPICS } from './parry-rules.js';

export const FEELINGS = ['anger', 'fear', 'mistrust'];
export const LIMITS = { anger: 20, fear: 20, mistrust: 15 };
export const START = { anger: 5, fear: 8, mistrust: 10 };
export const HOSTILE_ABOVE = { anger: 15, fear: 15, mistrust: 13 };
export const CALM_UP_TO = { anger: 8, fear: 10, mistrust: 10 };

const clamp = (value, feeling) => Math.max(0, Math.min(LIMITS[feeling], value));

/** Which set of lines the feelings select, and the feelings responsible. */
export function moodOf(feelings) {
    const over = limits => FEELINGS.filter(f => feelings[f] > limits[f]);
    const high = over(HOSTILE_ABOVE);
    if (high.length > 0) return { name: 'hostile', because: high };
    const raised = over(CALM_UP_TO);
    if (raised.length > 0) return { name: 'guarded', because: raised };
    return { name: 'calm', because: [] };
}

/** A line and whether the 1972 PARRY said it (see parry-rules.js). */
const line = text => ({ text: text.replace(/^\*/, ''), original: text.startsWith('*') });

export class Parry {
    constructor() { this.reset(); }

    reset() {
        Object.assign(this, START);
        this.turnCount = 0;
        this.lastReply = '';
        this.track = [{ ...START }]; // the feelings after each turn
    }

    getEmotionalState() {
        return { anger: this.anger, fear: this.fear, mistrust: this.mistrust };
    }

    /** Put PARRY in a given state, as if the conversation had led there. */
    setFeelings(feelings) {
        for (const f of FEELINGS) if (Number.isFinite(feelings[f])) this[f] = clamp(Math.round(feelings[f]), f);
        this.track[this.track.length - 1] = this.getEmotionalState();
    }

    trace(input, random = Math.random) {
        const before = this.getEmotionalState();
        const text = String(input).replace(/[\u2018\u2019]/g, "'");
        const tested = [];
        let topic, word = '';
        for (topic of TOPICS) {
            const match = text.match(topic.triggers);
            tested.push(topic.name);
            if (match) { word = match[0].trim(); break; }
        }

        const after = {}, changes = {};
        for (const f of FEELINGS) {
            const effect = topic.effects[f] || 0;
            const settle = effect === 0 ? Math.sign(START[f] - before[f]) : 0;
            after[f] = clamp(before[f] + effect + settle, f);
            changes[f] = { effect, settle, total: after[f] - before[f] };
        }

        const mood = moodOf(after);
        const pools = Object.fromEntries(['calm', 'guarded', 'hostile'].map(name => [name, topic[name].map(line)]));
        const fresh = pools[mood.name].filter(option => option.text !== this.lastReply);
        const options = fresh.length > 0 ? fresh : pools[mood.name];
        const chosen = options[Math.floor(random() * options.length)];
        return {
            input, topic: { name: topic.name, triggers: topic.triggers, effects: topic.effects }, word, tested,
            isDefault: topic === TOPICS[TOPICS.length - 1],
            before, after, changes, mood, pools, chosen, response: chosen.text, turn: this.turnCount + 1
        };
    }

    reply(input) {
        const trace = this.trace(input);
        Object.assign(this, trace.after);
        this.turnCount = trace.turn;
        this.lastReply = trace.response;
        this.track.push({ ...trace.after });
        return trace;
    }

    getResponse(input) {
        return this.reply(input).response;
    }
}
