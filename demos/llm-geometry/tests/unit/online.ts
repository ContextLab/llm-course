/**
 * Tests against the real Hugging Face services. No mocks and no skipping: when the
 * service says it is busy (429) or fails on its side (5xx), the test waits and runs again
 * from the start, and it FAILS if that does not help. GitHub's runners share addresses,
 * so a 429 there usually has nothing to do with this project. Anything else, such as a
 * wrong number or no network at all, fails at once or after the same waits.
 */
import { it } from "vitest";

const WAITS_MS = [5_000, 15_000, 30_000, 60_000];
const BUSY = /\b429\b|\b50[0-4]\b|too many requests|fetch failed|could not reach/i;

/** A word that marks a busy answer, looked for in the error and in what caused it. */
export function isBusy(e: unknown): boolean {
  const cause = e instanceof Error ? (e as { cause?: unknown }).cause : undefined;
  return BUSY.test(String(e)) || (cause !== undefined && isBusy(cause));
}

export async function patiently(run: () => Promise<void>, waits: readonly number[] = WAITS_MS): Promise<void> {
  for (const [i, wait] of waits.entries()) {
    try {
      return await run();
    } catch (e) {
      if (!isBusy(e)) throw e;
      console.warn(`Hugging Face is busy (${String(e).slice(0, 120)}). Try ${i + 2} in ${wait / 1000} s.`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  return run();
}

export function itOnline(name: string, run: () => Promise<void>): void {
  it(name, () => patiently(run), 300_000);
}
