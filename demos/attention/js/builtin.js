/** The attention maps that come with the page: 24 sentences, computed from each model's reference weights. */
import { AttentionMaps } from './maps.js';
import { SENTENCES } from './sentences.js';

/** Turn a data file into one AttentionMaps per sentence. */
export function unpack(spec, { tokens }, bytes) {
    let start = 0;
    const survey = SENTENCES.map((sentence, i) => {
        const size = spec.layers * spec.heads * tokens[i].length ** 2;
        const maps = new AttentionMaps(spec, tokens[i], bytes.subarray(start, start + size));
        start += size;
        return { sentence, maps };
    });
    if (start !== bytes.length) throw new Error(`The stored attention maps for ${spec.name} are damaged.`);
    return survey;
}

async function get(name) {
    const response = await fetch(new URL(`../data/${name}`, import.meta.url));
    if (!response.ok) throw new Error(`Could not get ${name} (${response.status}).`);
    return response;
}

const pending = new Map();
/** Fetch once; a failed fetch may be tried again. */
function once(key, load) {
    if (!pending.has(key)) pending.set(key, load().catch((error) => { pending.delete(key); throw error; }));
    return pending.get(key);
}

/** @returns {Promise<{survey: object[], off: number[][]}>} `off`: how far the small download strays from the reference, per head */
export const builtIn = (spec) => once(spec.key, async () => {
    const [info, bytes] = await Promise.all([
        get(`${spec.key}.json`).then((r) => r.json()),
        get(`${spec.key}.u8`).then((r) => r.arrayBuffer())
    ]);
    return { survey: unpack(spec, info, new Uint8Array(bytes)), off: info.off };
});

export const gapResults = () => once('gaps', () => get('gaps.json').then((r) => r.json()));
