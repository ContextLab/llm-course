/**
 * Runs one neural bot away from the page, so typing and scrolling stay smooth while it reads and writes.
 * The page's side is remote.js. Messages in: {call, name, detail}. Out: {call, result | error | text} or {status, ...}.
 */
import { NeuralBot } from './neural-bot.js';

let bot = null;

/** Stands in for the status line, which lives in the page. The page shows success and failure itself. */
const status = { ready: () => {}, fail: () => {} };
for (const name of ['start', 'progress', 'retrying']) status[name] = (label, detail) => postMessage({ status: name, label, detail });

const work = {
    load: async key => { bot = new NeuralBot(key); return bot.load(status); },
    reply: (input, call) => bot.reply(input, text => postMessage({ call, text })),
    stop: () => bot?.stop(),
    reset: () => bot?.reset()
};

addEventListener('message', async ({ data: { call, name, detail } }) => {
    try {
        postMessage({ call, result: await work[name](detail, call) });
    } catch (error) {
        console.warn(error);
        postMessage({ call, error: String(error?.message ?? error) });
    }
});
