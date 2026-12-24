import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

// Drives the BUILT site at its real base path, as a student would. Everything here is
// real: the engines run in the browser, weights and models come from Hugging Face.
// The page must also stay silent in the console and never scroll sideways.

const BASE = "/llm-course/demos/llm-geometry/";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(HERE, "../../public/static-data");
const GOOSE = path.join(HERE, "../fixtures/original/real-mother-goose.txt");
const DEFAULT_SLUG = "Qwen__Qwen2.5-0.5B-Instruct";

const readJson = <T,>(rel: string): T => JSON.parse(readFileSync(path.join(DATA, rel), "utf8")) as T;

const problems: string[] = [];
test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on("console", (m) => {
    // Headless Chromium draws WebGL in software and comments on it; the page cannot help that.
    if (m.type() === "error") problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(String(e)));
});
test.afterEach(() => {
  expect(problems, "errors in the browser console").toEqual([]);
});

const tab = (page: Page, name: string) => page.getByTestId(`tab-${name}`).click();
const seg = (page: Page, id: string, value: string) =>
  page.getByTestId(id).locator(`[data-value="${value}"]`).click();
async function slide(page: Page, id: string, value: string): Promise<void> {
  await page.getByTestId(id).fill(value);
}
async function noSidewaysScroll(page: Page): Promise<void> {
  const [doc, win] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(doc).toBeLessThanOrEqual(win);
}

for (const width of [1280, 390]) {
  test(`every tab opens and fits at ${width} px, in both themes`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(BASE);
    await expect(page.getByRole("heading", { level: 1, name: "LLM geometry" })).toBeVisible();
    for (const theme of ["dark", "light"]) {
      const now = await page.locator("html").getAttribute("data-theme");
      if ((now === "light") !== (theme === "light")) await page.getByTestId("theme-toggle").click();
      for (const name of ["architecture", "geometry", "lexicon", "info"]) {
        await tab(page, name);
        await expect(page.getByTestId(`tab-${name}`)).toHaveAttribute("aria-current", "page");
        await page.waitForTimeout(700);
        await noSidewaysScroll(page);
      }
    }
    // The choice is the one the other course demos read.
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
}

test("the page says nothing about servers or builds", async ({ page }) => {
  await page.goto(BASE);
  for (const name of ["architecture", "geometry", "lexicon", "info"]) {
    await tab(page, name);
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    const text = await page.locator("body").innerText();
    expect(text, name).not.toMatch(
      /backend|static (build|demo|site)|full stack|uvicorn|issue #|§|FR-\d|undefined|NaN|\[object/i,
    );
    // Course text has no em dashes; the originals of the nursery rhymes may.
    if (name !== "lexicon") expect(text, name).not.toContain("—");
  }
});

// --- Architecture ---------------------------------------------------------------

test("architecture: the steps the lecture slide names, recorded prompts, exact weights", async ({ page }) => {
  const graph = readJson<{ nodes: { id: string; kind: string; params: unknown[] }[] }>(
    `arch/${DEFAULT_SLUG}/graph.json`,
  );
  const traces = readJson<{ traces: { n: number; prompt: string }[] }>(
    `arch/${DEFAULT_SLUG}/traces/index.json`,
  ).traces;
  await page.goto(BASE);
  const diagram = page.getByTestId("arch-diagram");
  await expect(diagram.locator('[data-testid^="diagram-node-"]').first()).toBeVisible();

  // slides/week5/lecture15.md: in the diagram for Layer 0, click "pre-attention norm" and "residual add".
  const inspector = page.getByTestId("arch-inspector");
  await expect(diagram).toContainText("pre-attention norm");
  await page.getByTestId("diagram-node-model.layers.0.input_layernorm").click();
  await expect(inspector).toContainText("pre-attention norm");
  await page.getByTestId("diagram-node-model.layers.0.residual_add_1").click();
  await expect(inspector).toContainText("residual add");
  // "What does it add together?" can be read off the panel, and the diagram marks both lines.
  await expect(page.getByTestId("arch-inputs")).toContainText("token embedding; attention output projection.");
  await expect(diagram.locator(".edge.into")).toHaveCount(2);

  // The keyboard opens a step too.
  await page.getByTestId("diagram-node-model.layers.0.self_attn.q_proj").focus();
  await page.keyboard.press("Enter");
  await expect(inspector).toContainText("query projection");

  // Tabbing on to a box far away in the diagram ends with that box on the screen.
  await page.keyboard.press("Escape");
  await page.getByTestId("diagram-group-layer_23").focus();
  await page.keyboard.press("Tab");
  await page.waitForTimeout(1500); // a smooth scroll of the browser would have ended by now
  await expect(page.getByTestId("diagram-collapsed-layer_1")).toBeFocused();
  await expect(page.getByTestId("diagram-collapsed-layer_1")).toBeInViewport({ ratio: 1 });
  await diagram.getByRole("button", { name: "Reset" }).click(); // back to the top of the diagram

  // The zoom reads the exact weights from Hugging Face.
  let hub = false;
  page.on("request", (r) => {
    if (r.url().includes("huggingface.co")) hub = true;
  });
  const embedding = graph.nodes.find((n) => n.kind === "embedding" && n.params.length > 0)!;
  await page.getByTestId(`diagram-node-${embedding.id}`).click();
  await expect(page.getByTestId("arch-viewmeta")).toContainText("Overview.");
  // The picture shows in full. (A flex column once squeezed it to 0 px on a phone.)
  expect((await inspector.locator(".stage").boundingBox())!.height).toBeGreaterThan(250);
  await inspector.getByRole("button", { name: "Show exact values" }).click();
  await expect(inspector.getByRole("button", { name: "Back to the overview" })).toBeVisible({ timeout: 120_000 });
  await expect.poll(() => hub).toBe(true);

  // Every recorded prompt is offered, and choosing one loads its recording.
  const examples = page.getByTestId("arch-trace-presets");
  for (const t of traces) await expect(examples.locator("option", { hasText: t.prompt })).toHaveCount(1);
  await examples.selectOption(String(traces[1].n));
  await expect(page.getByTestId("arch-trace-strip")).toBeVisible();
  await expect(page.getByTestId("arch-topk-label")).toBeVisible();
});

test("architecture: on a phone, a step and its panel are both in view", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(BASE);
  const inspector = page.getByTestId("arch-inspector");
  // The second one starts in the lower part, which the panel covers.
  for (const id of ["input_layernorm", "residual_add_1"]) {
    const step = page.getByTestId(`diagram-node-model.layers.0.${id}`);
    await step.tap();
    await expect(inspector).toBeVisible();
    await expect
      .poll(async () => (await inspector.boundingBox())!.y - (await step.boundingBox())!.y - (await step.boundingBox())!.height)
      .toBeGreaterThan(0);
    await page.getByRole("button", { name: "Close", exact: true }).tap(); // nothing lies over it
    await expect(inspector).toHaveCount(0);
  }
  await context.close();
});

test("architecture: quick changes of model end on the last one", async ({ page }) => {
  await page.goto(BASE);
  const select = page.getByTestId("arch-model-select");
  await expect(page.getByTestId("arch-meta")).toContainText("896");
  for (const id of ["gpt2", "HuggingFaceTB/SmolLM2-360M-Instruct", "HuggingFaceTB/SmolLM2-135M-Instruct", "gpt2"]) {
    await select.selectOption(id);
  }
  await expect(page.getByTestId("arch-stale-note")).toHaveCount(0);
  await expect(page.getByTestId("arch-meta")).toContainText("768");
  await expect(page.getByTestId("arch-meta")).toContainText("50,257");
  await expect(page.getByTestId("arch-diagram")).toContainText("position embedding");
});

test("architecture: a real reply in the browser", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto(BASE);
  await page.getByTestId("arch-model-select").selectOption("HuggingFaceTB/SmolLM2-135M-Instruct");
  const prompt = page.getByTestId("arch-prompt");
  await prompt.fill("   ");
  await expect(page.getByTestId("arch-generate")).toBeDisabled();
  await prompt.fill("Say hello \u{1F44B} in one short sentence.");
  await page.getByTestId("arch-generate").click();
  const token = page.getByTestId("arch-reply").locator(".tok").first();
  await expect(token).toBeAttached({ timeout: 280_000 });
  await expect(token).toHaveAttribute("aria-label", /%/);
  await expect(page.getByTestId("static-runtime-badge").first()).toContainText(/processor|graphics card/);
  // A prompt that is too long is refused with a reason.
  await prompt.fill("the cat sat on the mat and looked at the dog ".repeat(300));
  await expect(page.getByTestId("arch-generate")).toBeEnabled({ timeout: 120_000 });
  await page.getByTestId("arch-generate").click();
  await expect(page.getByTestId("arch-error").first()).toContainText(/256/);
});

test("architecture: a failed download says what to do", async ({ page }) => {
  await page.goto(BASE);
  await expect(page.getByTestId("arch-meta")).toBeVisible();
  await page.route("**/static-data/arch/gpt2/**", (r) => r.abort());
  await page.getByTestId("arch-model-select").selectOption("gpt2");
  await expect(page.getByTestId("arch-error").first()).toContainText("Check your internet connection");
  // The browser logs the blocked files itself. Nothing else may be there.
  expect(problems.filter((p) => !/net::ERR_FAILED/.test(p))).toEqual([]);
  problems.length = 0;
});

test("architecture: the experiment reports only what 8-bit weights can support", async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto(BASE);
  await page.getByTestId("arch-model-select").selectOption("gpt2");
  await page.getByTestId("arch-vac-run").click();
  await expect(page.getByTestId("arch-vac-table")).toBeVisible({ timeout: 560_000 });
  await expect(page.getByTestId("arch-vac-error")).toHaveCount(0);
  // Refused: made-up minus swapped, the loss of one version, and each excerpt.
  await expect(page.getByTestId("arch-vac-refused-unknown_form")).toContainText("Do not subtract");
  await expect(page.getByTestId("arch-vac-row-english")).not.toContainText(/nats/);
  // Reported: both differences with their sampling error, and the rounding margin in words.
  await expect(page.getByTestId("arch-vac-wrong_content")).toContainText(/\d\.\d\d ± \d\.\d\d nats/);
  await expect(page.getByTestId("arch-vac-total")).toContainText(/\d\.\d\d ± \d\.\d\d nats/);
  const note = page.getByTestId("arch-vac-quantization-note");
  await expect(note).toContainText("about 0.2 nats");
  await expect(note).toContainText("older version of these texts");
  // The page's own figure lies within that margin of the full-precision one it quotes (0.69).
  const nats = Number((await page.getByTestId("arch-vac-wrong_content").locator("b").innerText()).trim());
  expect(Math.abs(nats - 0.6904)).toBeLessThan(0.2);
});

// --- Geometry -------------------------------------------------------------------

test("geometry: prompts, layers, edits and the way back", async ({ page }) => {
  await page.goto(BASE);
  await tab(page, "geometry");
  await expect(page.getByTestId("geo-canvas")).toBeVisible();
  await expect(page.getByTestId("geo-attention").locator(".bars")).toBeVisible();
  const prompt = page.getByTestId("geo-prompt");
  for (const text of ["", "\u{1F407}\u{1F407}", "ALICE!!! 你好", "alice ".repeat(400), "the queen said"]) {
    await prompt.fill(text);
    await page.waitForTimeout(500);
    await noSidewaysScroll(page);
  }
  await seg(page, "geo-mode", "force");
  await expect(page.getByTestId("geo-residual-badge")).toBeVisible();
  await page.getByTestId("geo-antisymmetrize").click();
  await seg(page, "geo-mode", "next_next");
  for (const layer of ["0", "2", "1", "3", "0"]) await seg(page, "geo-attention-layer", layer);

  await page.getByTestId("geo-matrix").selectOption("W_Q");
  await page.getByTestId("geo-preset").selectOption("zero");
  await page.getByTestId("geo-apply").click();
  await expect(page.getByTestId("geo-active-model")).toContainText(/edited/);
  // The model it was edited from is one click away.
  await page.getByTestId("geo-reset").click();
  await expect(page.getByTestId("geo-active-model")).not.toContainText(/edited/);
});

test("geometry: fine-tuning runs, and a saved file loads again", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto(BASE);
  await tab(page, "geometry");
  const box = page.getByTestId("geo-finetune");
  await page.getByTestId("geo-finetune-text").fill("alice went down the rabbit hole and found a very tiny door in the wall");
  const start = box.getByRole("button", { name: /fine-tune/i });
  await start.click();
  await expect(page.getByTestId("geo-finetune-loss")).toBeVisible({ timeout: 180_000 });
  await expect(page.getByTestId("geo-finetune-loss")).toContainText(/\d\.\d+.*\d\.\d+/s);

  const download = page.waitForEvent("download");
  await page.getByTestId("geo-save-model").click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.llmgeo\.json$/);
  const saved = (await file.path())!;
  await page.getByTestId("geo-load-model-input").setInputFiles(saved);
  await expect(page.getByTestId("geo-io-note")).toBeVisible();
  await page.getByTestId("geo-load-model-input").setInputFiles({
    name: "x.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"a":1}'),
  });
  await expect(page.getByTestId("geo-io-error")).toContainText("not a model file saved from this tab");
});

/**
 * A model trained here has a word list of its own: its token 17 is another word than the
 * original model's token 17. The tab keeps the model across a reload in sessionStorage,
 * and once kept only the weights, so a file saved after a reload paired them with the
 * wrong words. One pass over the text is enough: this is about the file, not the loss.
 */
test("geometry: a model trained here keeps its own words across a reload", async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto(BASE);
  await tab(page, "geometry");
  await page.getByTestId("geo-train").scrollIntoViewIfNeeded();
  await page.getByTestId("geo-train-text").fill("alice met the rabbit");
  await expect(page.getByTestId("geo-train-stats")).toHaveClass(/short/);
  await expect(page.getByTestId("geo-train-run")).toBeDisabled();
  await page.getByTestId("geo-train-text").fill(readFileSync(GOOSE, "utf8"));
  await slide(page, "geo-train-epochs", "1");
  await page.getByTestId("geo-train-run").click();
  await expect(page.getByTestId("geo-train-result")).toBeVisible({ timeout: 480_000 });

  const save = async (): Promise<{ weights_token: string; words: string[] }> => {
    const download = page.waitForEvent("download", { timeout: 120_000 });
    await page.getByTestId("geo-save-model").click();
    const b = JSON.parse(readFileSync((await (await download).path())!, "utf8")) as {
      weights_token: string;
      vocab: string;
    };
    return { weights_token: b.weights_token, words: (JSON.parse(b.vocab) as { words: string[] }).words };
  };
  const before = await save();
  expect(before.words).not.toContain("alice");
  await page.reload();
  // The address remembers the tab.
  await expect(page.getByTestId("tab-geometry")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("geo-attention").locator(".bars")).toBeVisible();
  const after = await save();
  expect(after.weights_token).toBe(before.weights_token);
  expect(after.words).toEqual(before.words);
});

// --- Lexicon --------------------------------------------------------------------

test("lexicon: train, write, step, edit, save, and keep the model on another tab", async ({ page }) => {
  test.setTimeout(400_000);
  await page.goto(BASE);
  await tab(page, "lexicon");
  await expect(page.getByTestId("lex-spectrum-untrained")).toBeVisible();
  await seg(page, "lex-budget-size", "pre_primer");
  await slide(page, "lex-steps", "100");
  await page.getByTestId("lex-train-run").click();
  // Leaving would stop the run, so the page asks first.
  await tab(page, "info");
  await expect(page.getByTestId("nav-hold")).toContainText("a training run on the Lexicon tab");
  await page.getByTestId("nav-hold-stay").click();
  await expect(page.getByTestId("lex-train-done")).toBeVisible({ timeout: 300_000 });
  await tab(page, "info");
  await tab(page, "lexicon");
  await expect(page.getByTestId("lex-active-model")).toContainText("trained for 100 steps");

  await page.getByTestId("lex-generate").click();
  await expect(page.getByTestId("lex-output")).toContainText("list of 40");
  for (const text of ["", "\u{1F41D} bee", "little ".repeat(200), "the little"]) {
    await page.getByTestId("lex-forward-prompt").fill(text);
  }
  for (let i = 0; i < 5; i++) await page.getByTestId("lex-forward-next").click();
  await expect(page.getByTestId("lex-forward-next")).toBeDisabled();
  await expect(page.getByTestId("lex-forward-lens-label")).toContainText("(exact)");
  await page.getByTestId("lex-forward-play").dblclick();
  await noSidewaysScroll(page);
});

test("lexicon: replacing words changes nothing for a model that starts from zero", async ({ page }) => {
  await page.goto(BASE);
  await tab(page, "lexicon");
  await slide(page, "lex-vacancy-p", "1");
  await page.getByTestId("lex-vacancy-demo-run").click();
  await expect(page.getByTestId("lex-vacancy-demo-delta")).toContainText("exactly the same", { timeout: 60_000 });
  await seg(page, "lex-vacancy-condition", "inconsistent");
  await page.getByTestId("lex-vacancy-demo-run").click();
  await expect(page.getByTestId("lex-vacancy-demo-delta")).toContainText("differ", { timeout: 60_000 });
  // Swapping half of the words is refused with a reason and ways out.
  await seg(page, "lex-vacancy-condition", "consistent");
  await seg(page, "lex-vacancy-mint", "swap");
  await slide(page, "lex-vacancy-p", "0.5");
  await expect(page.getByTestId("lex-vacancy-refusal")).toContainText("only at 0% or 100%");
  await page.getByRole("button", { name: "Replace 100%" }).click();
  await expect(page.getByTestId("lex-vacancy-refusal")).toHaveCount(0);
});

// --- Info -----------------------------------------------------------------------

test("info: the list of sections moves the reading position", async ({ page }) => {
  await page.goto(BASE);
  await tab(page, "info");
  await page.getByRole("button", { name: "Known limits" }).click();
  await expect(page.locator("#limits")).toBeFocused();
  await expect(page.locator("#limits")).toBeInViewport();
  await page.getByRole("button", { name: "Geometry tab" }).click();
  await expect(page.getByTestId("tab-geometry")).toHaveAttribute("aria-current", "page");
});
