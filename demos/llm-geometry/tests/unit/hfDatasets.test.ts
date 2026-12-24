/**
 * HuggingFace datasets in the browser (feature 004, FR-411) — against the REAL
 * datasets-server, no mocks. This is the service the static build reads corpora
 * from, so if its shape or CORS policy changes, this test is how we find out.
 */

import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";

import { fetchDatasetText, listSplits } from "../../src/lib/staticClient/hfDatasets";
import { itOnline, patiently } from "./online";

const DATASET = "roneneldan/TinyStories";

describe("HuggingFace dataset viewer (real service)", () => {
  itOnline("lists real config/split pairs", async () => {
    const splits = await listSplits(DATASET);
    expect(splits.length).toBeGreaterThan(0);
    expect(splits.every((s) => s.dataset === DATASET && s.config && s.split)).toBe(true);
    expect(splits.some((s) => s.split === "train")).toBe(true);
  });

  itOnline("reads real rows and joins them like the backend does", async () => {
    const seen: string[] = [];
    const result = await fetchDatasetText(DATASET, {
      maxSamples: 20,
      onProgress: (_f, m) => seen.push(m),
    });
    expect(result.dataset).toBe(DATASET);
    expect(result.split).toBeTruthy();
    expect(result.column).toBe("text"); // TinyStories' text column
    expect(result.rows).toBeGreaterThan(0);
    expect(result.rows).toBeLessThanOrEqual(20);
    expect(result.text.length).toBeGreaterThan(200);
    expect(result.text).toContain("\n\n"); // records joined, backend convention
    expect(seen.length).toBeGreaterThan(0); // progress really reported
  });

  itOnline("surfaces a useful error for a dataset that does not exist", async () => {
    // The message is checked too: a rate limit has the same type, and must not pass here.
    const error = await listSplits("this-org-does-not-exist-zzz/neither-does-this").then(
      () => null,
      (e: unknown) => e as Error,
    );
    if (error && !/does not exist/.test(error.message)) throw error;
    expect(error).toMatchObject({ type: "InvalidParamError" });
  });

  it("rejects an empty dataset id before touching the network", async () => {
    await expect(listSplits("   ")).rejects.toMatchObject({ type: "InvalidParamError" });
  });
});

describe("transient upstream failures", () => {
  // The real client over real HTTP, against a small server on this computer that fails on
  // purpose: Hugging Face cannot be asked to. A reader who names a dataset during a blip
  // should get their rows, not an error they cannot act on.
  const okBody = {
    splits: [{ dataset: "d", config: "default", split: "train" }],
  };
  let server: Server | null = null;
  let calls = 0;
  afterEach(() => server?.close());

  /** Answers call number n with `answer(n)`, and sends the client's requests there. */
  async function serve(answer: (n: number) => [number, unknown]): Promise<typeof fetch> {
    calls = 0;
    server = createServer((_req, res) => {
      const [status, body] = answer(++calls);
      res.writeHead(status, { "content-type": "application/json", connection: "close" });
      res.end(JSON.stringify(body));
    });
    await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
    const { port } = server.address() as { port: number };
    return (input) => {
      const { pathname, search } = new URL(String(input));
      return fetch(`http://127.0.0.1:${port}${pathname}${search}`);
    };
  }

  it("retries a 502 and succeeds when the service recovers", async () => {
    const flaky = await serve((n) => (n < 3 ? [502, { error: "Bad Gateway" }] : [200, okBody]));
    const splits = await listSplits("roneneldan/TinyStories", flaky);
    expect(calls).toBe(3);
    expect(splits).toEqual(okBody.splits);
  });

  it("retries a 429 the same way", async () => {
    const limited = await serve((n) => (n < 2 ? [429, { error: "Too Many Requests" }] : [200, okBody]));
    await listSplits("roneneldan/TinyStories", limited);
    expect(calls).toBe(2);
  });

  it("does NOT retry a 404 — an unknown dataset is a real answer", async () => {
    const missing = await serve(() => [404, { error: "Dataset not found" }]);
    await expect(listSplits("nobody/does-not-exist", missing)).rejects.toThrow(/not found/i);
    // One attempt only: retrying would delay an error the user must see to act on.
    expect(calls).toBe(1);
  });

  it(
    "gives up loudly after exhausting retries, reporting the real status",
    async () => {
      const down = await serve(() => [503, { error: "Service Unavailable" }]);
      await expect(listSplits("roneneldan/TinyStories", down)).rejects.toThrow(/Unavailable/i);
      expect(calls).toBe(4); // initial + 3 retries
    },
    // The full backoff is 500 + 1500 + 4000 = 6 s of REAL waiting, past vitest's 5 s
    // default. Waiting it out is the point: this asserts the policy actually gives up
    // rather than retrying forever, so the delays must not be shortened away.
    15_000,
  );

  it("the tests' own patience fails in the end, and never hides a wrong result", async () => {
    const fails = async (message: string): Promise<number> => {
      let runs = 0;
      const error = await patiently(async () => {
        runs += 1;
        throw new Error(message);
      }, [1, 1]).then(() => null, (e: unknown) => e as Error);
      expect(error?.message).toBe(message);
      return runs;
    };
    expect(await fails("HuggingFace dataset service: HTTP 429")).toBe(3);
    expect(await fails("expected 3 to be 4")).toBe(1);
  });
});
