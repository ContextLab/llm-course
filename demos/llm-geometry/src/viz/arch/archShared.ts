// Shared helpers for the Architecture tab (src/viz/arch/**).
import {
  ApiError,
  client,
  type ArchEdge,
  type ArchGeneratedToken,
  type ArchGraph,
  type ArchNode,
  type ArchNodeKind,
} from "../../lib/dataClient";

/**
 * What the menu and the download buttons say about each model.
 * `mb` is the size of onnx/model_quantized.onnx plus tokenizer.json on HuggingFace, in
 * megabytes, read from the HuggingFace API in December 2026. The code that runs the
 * model (about 24 MB) comes on top, once.
 */
export const RUNTIME_MB = 24;
export const MODEL_FACTS: Record<string, { name: string; about: string; mb: number }> = {
  "Qwen/Qwen2.5-0.5B-Instruct": {
    name: "Qwen2.5 0.5B Instruct",
    about: "By Alibaba, 2024. Trained further to follow instructions. The best answers of the four.",
    mb: 519,
  },
  "HuggingFaceTB/SmolLM2-360M-Instruct": {
    name: "SmolLM2 360M Instruct",
    about: "By Hugging Face, 2024. Trained further to follow instructions.",
    mb: 367,
  },
  "HuggingFaceTB/SmolLM2-135M-Instruct": {
    name: "SmolLM2 135M Instruct",
    about: "By Hugging Face, 2024. Trained further to follow instructions. The smallest download.",
    mb: 139,
  },
  gpt2: {
    name: "GPT-2 (small)",
    about:
      "By OpenAI, 2019. A base model: it continues your text and was never trained to answer questions.",
    mb: 282,
  },
};

/** "about 540 MB", for the model and the code that runs it. */
export function downloadSize(modelId: string): string {
  const facts = MODEL_FACTS[modelId];
  return facts ? `about ${Math.round((facts.mb + RUNTIME_MB) / 10) * 10} MB` : "several hundred MB";
}

// ---------------------------------------------------------------------------
// Graph cache, one per model id for the whole visit. Failures are never cached.
// ---------------------------------------------------------------------------

const graphCache = new Map<string, Promise<ArchGraph>>();

export function fetchArchGraph(modelId: string): Promise<ArchGraph> {
  let p = graphCache.get(modelId);
  if (!p) {
    p = client
      .getArchGraph(modelId)
      .then(withMissingEdges)
      .catch((e) => {
        graphCache.delete(modelId); // don't memoize failures
        throw e;
      });
    graphCache.set(modelId, p);
  }
  return p;
}

export function evictArchGraph(modelId: string): void {
  graphCache.delete(modelId);
}

/**
 * Add the few connections that the recording missed.
 *
 * The recorded graph follows tensors from step to step, and it loses them where a step
 * takes several inputs at once. In the Llama-style models (Qwen2.5, SmolLM2) that left
 * the query, key and value projections and the MLP activation with no way out, as if
 * their results were thrown away. The missing lines follow from the models' code
 * (transformers, modeling_qwen2.py and modeling_llama.py): the queries and keys go
 * through the rotary embedding; the attention weights are applied to the values, and the
 * result goes to the output projection; and down_proj(act(gate_proj(x)) * up_proj(x)).
 */
export function withMissingEdges(graph: ArchGraph): ArchGraph {
  const ids = new Set(graph.nodes.map((n) => n.id));
  const leaving = new Set(graph.edges.map((e) => e.from));
  const added: ArchEdge[] = [];
  const link = (from: string, to: string): void => {
    if (ids.has(from) && ids.has(to) && !leaving.has(from)) {
      added.push({ from, to, tensor_shape: ["T", graph.meta.hidden] });
    }
  };
  for (const n of graph.nodes) {
    const m = /^(.*)\.self_attn\.(q_proj|k_proj|v_proj)$/.exec(n.id);
    if (m) link(n.id, `${m[1]}.self_attn.${m[2] === "v_proj" ? "o_proj" : "rope"}`);
    const a = /^(.*)\.mlp\.act_fn$/.exec(n.id);
    if (a) link(n.id, `${a[1]}.mlp.down_proj`);
  }
  return added.length === 0 ? graph : { ...graph, edges: [...graph.edges, ...added] };
}

// ---------------------------------------------------------------------------
// Error messages a student can act on.
// ---------------------------------------------------------------------------

export function plainError(e: unknown): string {
  if (e instanceof ApiError) {
    switch (e.type) {
      case "NetworkError":
      case "HttpError":
        return "A file could not be downloaded. Check your internet connection, then try again.";
      case "NotFoundError":
      case "BadResponse":
        return "A file this page needs is missing or damaged. Reload the page. If that does not help, tell your instructor.";
      default:
        return e.message;
    }
  }
  return e instanceof Error ? e.message : String(e);
}

export function formatCount(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(n);
}

export function paramCount(n: ArchNode): number {
  let total = 0;
  for (const p of n.params) total += p.shape.reduce((a, b) => a * b, 1);
  return total;
}

/**
 * The tooltip for one token of a reply, at the temperature it was DRAWN AT.
 *
 * `temperature` is an argument and not read from the slider, because the slider
 * describes the next reply and the tooltip describes the one on screen.
 *
 * The two probabilities come from different distributions, and the text says so:
 * `t.prob` is the chosen token's probability at that temperature (100% when the
 * temperature is 0), while `t.topk.probs` is always the model's plain softmax.
 */
export function tokenTip(t: ArchGeneratedToken, temperature: number): string {
  const alts = t.topk.texts
    .map((s, i) => `${JSON.stringify(s)} ${(t.topk.probs[i] * 100).toFixed(1)}%`)
    .join(", ");
  const note = t.note
    ? "\nThe two top choices were almost tied, and the check that produced these numbers ranked them the other way round."
    : "";
  const chosen =
    temperature === 0
      ? "greedy pick (chosen with certainty)"
      : `chance of being drawn at T=${temperature.toFixed(2)}: ${(t.prob * 100).toFixed(1)}%`;
  return `${chosen}\nthe model's top 5 before temperature: ${alts}${note}`;
}

/** What each kind of step does, in a sentence or two. */
export const KIND_EXPLAINER: Record<ArchNodeKind, string> = {
  embedding:
    "A table with one row of numbers (a vector) for each token in the vocabulary. The step looks up the row of each token in the text.",
  linear:
    "Multiplies the vector of each token by a matrix of learned weights. Some models also add a learned vector, the bias.",
  layernorm:
    "Layer normalization. For each token, it subtracts the mean of the vector's numbers and divides by their standard deviation, so the numbers keep a similar size from layer to layer. Then it multiplies by a learned weight and adds a learned bias, one of each per position in the vector. “Pre-attention” means that it runs just before the attention step.",
  rmsnorm:
    "RMS normalization, a simpler form of layer normalization. For each token, it divides the vector by its root mean square (the typical size of its numbers), so they keep a similar size from layer to layer. Then it multiplies by a learned weight, one per position in the vector. Unlike layer normalization, it does not subtract the mean. “Pre-attention” means that it runs just before the attention step.",
  rope:
    "Rotary position embedding. It takes the numbers of each query and key in pairs and turns each pair by an angle that grows with the token's position. The match between a query and a key then depends on how far apart the two tokens are. Nothing here is learned.",
  attention_softmax:
    "Turns the scores between queries and keys into weights. For each token, the weights on itself and on the earlier tokens are positive and add up to 1. Later tokens get weight 0 (the causal mask). Nothing here is learned.",
  residual_add:
    "Adds the output of the block to what went into it: x + block(x). The original vector is kept and the block only adds a change, so information and training signals can pass through many layers. The vector that runs through all the layers this way is called the residual stream. Nothing here is learned.",
  activation:
    "Applies a curved function (GELU or SiLU) to each number separately. Without it, two matrix multiplications in a row would do no more than a single one. Nothing here is learned.",
  mlp: "The feed-forward block. It works on each token separately: it makes the vector longer, applies a curved function, and makes it short again.",
  lm_head:
    "Turns the last vector of each token into one score (a logit) for every token in the vocabulary. A softmax over the scores gives the probabilities of the next token.",
  other: "A step that was recorded while the model ran.",
};

/** The same, for steps whose label says more than their kind. */
const LABEL_EXPLAINER: [RegExp, string][] = [
  [
    /drop/i,
    "Dropout. During training, it sets a random share of the numbers to 0, so that the model cannot rely on any single one. It is switched off when the model is used, so here the numbers pass through unchanged.",
  ],
  [
    /position table/,
    "Prepares the angles for the rotary position embedding: a cosine and a sine for each position. Nothing here is learned.",
  ],
  [
    /^position embedding/,
    "A table with one learned vector for each position in the text. GPT-2 adds it to the token embedding, so that the model knows the word order. The newer models rotate the queries and keys instead.",
  ],
  [
    /^QKV/,
    "Computes the query, key and value of each token in one go: one learned matrix whose result is cut into three.",
  ],
  [/^query/, "Computes the query of each token, with a learned matrix: what this token is looking for in the others."],
  [/^key/, "Computes the key of each token, with a learned matrix: what this token offers to be matched with."],
  [/^value/, "Computes the value of each token, with a learned matrix: the information it hands on when another token attends to it."],
  [
    /gate projection/,
    "Computes a set of gates with a learned matrix. After the activation, the gates multiply the output of the up projection, number by number, so they decide how much of each number passes.",
  ],
  [/up projection/, "Makes the vector of each token several times longer, with a learned matrix."],
  [/down projection/, "Brings the vector back to its normal length, with a learned matrix."],
  [
    /output projection/,
    "Mixes the results and returns a vector of the normal length, with a learned matrix. In the attention block it combines the heads.",
  ],
];

export function explainNode(n: ArchNode): string {
  if (n.kind === "linear" || n.kind === "other" || n.kind === "rope" || n.kind === "embedding") {
    for (const [pattern, text] of LABEL_EXPLAINER) if (pattern.test(n.label)) return text;
  }
  return KIND_EXPLAINER[n.kind];
}
