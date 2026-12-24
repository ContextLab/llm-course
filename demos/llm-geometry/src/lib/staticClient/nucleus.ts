/**
 * Top-k and top-p, applied to one row of scores in place.
 *
 * transformers.js 4.2 accepts `top_p` and ignores it: the step is still a TODO in its
 * `_get_logits_processor`. So generation passes this function in as a processor of its
 * own. It runs after the repetition penalty and the temperature.
 *
 * Keeps the `topK` highest scores, turns those into probabilities, and of them keeps the
 * smallest set of most probable ones that reaches `topP`. Every other score becomes
 * -Infinity, which a softmax turns into probability 0.
 */
export function keepNucleus(scores: Float32Array, topK: number, topP: number): void {
  // The topK best, highest first. Sorting all of up to 151,936 scores for every token
  // would be slow.
  const order: number[] = [];
  for (let i = 0; i < scores.length; i++) {
    if (order.length === topK && !(scores[i] > scores[order[topK - 1]])) continue;
    let at = order.length;
    while (at > 0 && scores[i] > scores[order[at - 1]]) at--;
    order.splice(at, 0, i);
    if (order.length > topK) order.pop();
  }
  const max = scores[order[0]];
  const weights = order.map((i) => Math.exp(scores[i] - max));
  const total = weights.reduce((a, b) => a + b, 0);
  const keep = new Map<number, number>();
  let reached = 0;
  for (let n = 0; n < order.length && reached < topP; n++) {
    keep.set(order[n], scores[order[n]]);
    reached += weights[n] / total;
  }
  scores.fill(-Infinity);
  for (const [i, v] of keep) scores[i] = v;
}
