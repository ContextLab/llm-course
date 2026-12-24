import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { keepNucleus } from "../../src/lib/staticClient/nucleus";

const kept = (scores: Float32Array): number[] =>
  Array.from(scores.keys()).filter((i) => scores[i] !== -Infinity);
const logits = (probs: number[]): Float32Array => Float32Array.from(probs, Math.log);

describe("top-k and top-p, as the Info tab describes them", () => {
  it("keeps the smallest set of most probable tokens that reaches 90%", () => {
    const scores = logits([0.05, 0.5, 0.06, 0.3, 0.09]);
    const before = Float32Array.from(scores);
    keepNucleus(scores, 50, 0.9);
    // 0.5 + 0.3 = 0.80 and 0.09 makes 0.89, so 0.06 is needed too.
    expect(kept(scores)).toEqual([1, 2, 3, 4]);
    for (const i of kept(scores)) expect(scores[i]).toBe(before[i]);
  });

  it("always keeps the best token, even when it reaches the limit alone", () => {
    const scores = logits([0.01, 0.98, 0.01]);
    keepNucleus(scores, 50, 0.9);
    expect(kept(scores)).toEqual([1]);
  });

  it("drops all but the k best first, and measures the 90% among those", () => {
    // 1,000 equal scores: 50 stay, and 45 of them make up 90%.
    const flat = new Float32Array(1000);
    keepNucleus(flat, 50, 0.9);
    expect(Math.abs(kept(flat).length - 45)).toBeLessThanOrEqual(1);
    // The k best are found wherever they are.
    const ramp = Float32Array.from({ length: 1000 }, (_, i) => ((i * 337) % 1000) / 1e6);
    const best = Array.from(ramp.keys()).sort((a, b) => ramp[b] - ramp[a]);
    keepNucleus(ramp, 50, 1);
    expect(new Set(kept(ramp))).toEqual(new Set(best.slice(0, 50)));
  });

  it("is still needed: the installed transformers.js does not apply top_p itself", () => {
    // When this fails, the library has caught up, and the page can go back to `top_p`.
    const source = readFileSync(
      "node_modules/@huggingface/transformers/src/models/modeling_utils.js",
      "utf-8",
    );
    expect(source).toMatch(/\/\/\s+processors\.push\(new TopPLogitsWarper/);
  });
});
