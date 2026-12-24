/** The corrections to the recorded diagrams, on the published graphs of all four models. */
import { describe, expect, it } from "vitest";

import type { ArchGraph } from "../../src/lib/dataClient";
import { correctGraph, explainNode, inputsOf } from "../../src/viz/arch/archShared";
import { readStaticJson } from "./staticTestUtils";

const LLAMA_STYLE = [
  "Qwen__Qwen2.5-0.5B-Instruct",
  "HuggingFaceTB__SmolLM2-360M-Instruct",
  "HuggingFaceTB__SmolLM2-135M-Instruct",
];
const load = async (slug: string): Promise<ArchGraph> =>
  correctGraph(await readStaticJson<ArchGraph>(`arch/${slug}/graph.json`));
const into = (g: ArchGraph, id: string): string[] => inputsOf(g, g.nodes.find((n) => n.id === id)!);

describe("the diagram", () => {
  it.each([...LLAMA_STYLE, "gpt2"])("%s: every step but the last leads somewhere", async (slug) => {
    const g = await load(slug);
    const leaving = new Set(g.edges.map((e) => e.from));
    expect(g.nodes.filter((n) => !leaving.has(n.id)).map((n) => n.id)).toEqual(["lm_head"]);
    // All steps are explained, and no name comes straight from the code.
    for (const n of g.nodes) {
      expect(explainNode(n), n.id).not.toBe("A step that was recorded while the model ran.");
      expect(n.label, n.id).not.toMatch(/_|^drop$|fused/);
    }
  });

  it.each(LLAMA_STYLE)("%s: follows modeling_qwen2.py and modeling_llama.py", async (slug) => {
    const g = await load(slug);
    const L = "model.layers.1";
    expect(into(g, "model.rotary_emb")).toEqual([]);
    expect(into(g, `${L}.self_attn.rope`)).toEqual(["rotary position table (cos/sin)", "query projection", "key projection"]);
    expect(into(g, `${L}.self_attn.o_proj`)).toEqual(["value projection", "attention softmax"]);
    expect(into(g, `${L}.residual_add_1`)).toEqual(["residual add #2 (layer 0)", "attention output projection"]);
    expect(into(g, `${L}.mlp.down_proj`)).toEqual(["MLP activation", "MLP up projection"]);
    expect(into(g, `${L}.residual_add_2`)).toEqual(["residual add", "MLP down projection"]);
    expect(into(g, "model.layers.0.residual_add_1")).toEqual(["token embedding", "attention output projection"]);
  });

  it("gpt2: adds the token and position embeddings, and has no other source", async () => {
    const g = await load("gpt2");
    expect(into(g, "transformer.wpe")).toEqual([]);
    expect(into(g, "transformer.drop")).toEqual(["token embedding", "position embedding"]);
    expect(into(g, "transformer.h.0.residual_add_1")).toEqual([
      "dropout after the embeddings",
      "dropout after attention",
    ]);
    expect(into(g, "transformer.h.0.attn.c_proj")).toEqual(["attention softmax"]);
  });
});
