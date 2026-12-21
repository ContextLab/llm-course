/**
 * Runs the network away from the page, so typing and scrolling stay smooth while it computes.
 * The page starts one worker per model and ends it to free the memory.
 */
import { loadModel } from '../../shared/js/model-loader.js';
import { runModel } from './masked-lm.js';

let parts = null;

/** Stands in for the status line, which lives in the page. */
const status = { ready: () => {}, fail: () => {} };
for (const name of ['start', 'progress', 'retrying']) status[name] = (label, detail) => postMessage({ status: name, label, detail });

const work = {
    async load({ spec, device }) {
        let used = null;
        parts = await loadModel('AutoModelForMaskedLM', spec.id, {
            label: spec.name, dtype: spec.dtype, device, status: { ...status, ready: (_, d) => { used = d; } }
        });
        return used;
    },
    predict: ({ ids, positions }) => runModel(parts, ids, positions)
};

addEventListener('message', async ({ data: { call, name, detail } }) => {
    try {
        const result = await work[name](detail);
        postMessage({ call, result }, { transfer: Array.isArray(result) ? result.map((r) => r.buffer) : [] });
    } catch (error) {
        console.warn(error);
        postMessage({ call, error: String(error?.message ?? error) });
    }
});
