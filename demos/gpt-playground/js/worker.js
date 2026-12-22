/** Runs the network away from the page, so that the page stays responsive. One worker holds one model. */
import { loadModel, unloadModel } from '../../shared/js/model-loader.js';
import { Network } from './network.js';

let network = null;

/** Stands in for the status line, which lives in the page. */
const status = { ready() {}, fail() {} };
for (const name of ['start', 'progress', 'retrying']) status[name] = (label, detail) => postMessage({ status: name, label, detail });

const work = {
    async load({ id, name, dtype, device, options }) {
        let used = null;
        const open = async (on) => new Network(await loadModel('AutoModelForCausalLM', id, { label: name, dtype, device: on, options, status: { ...status, ready: (_, d) => { used = d; } } }));
        network = await open(device);
        if (used === 'webgpu' && !(await network.works())) {
            console.warn(`${id} gives no usable numbers on this graphics card; using the processor.`);
            await unloadModel(id);
            network = await open('wasm');
        }
        return used;
    },
    next: (rows) => network.next(rows),
    judge: ({ ids, from }) => network.judge(ids, from)
};

let queue = Promise.resolve(); // one call at a time: they share the model's memory of earlier tokens
addEventListener('message', ({ data: { call, name, detail } }) => {
    queue = queue.then(async () => {
        try {
            const result = await work[name](detail);
            postMessage({ call, result }, { transfer: name === 'next' ? result.map((r) => r.buffer) : [] });
        } catch (error) {
            console.warn(error);
            postMessage({ call, error: String(error?.message ?? error) });
        }
    });
});
