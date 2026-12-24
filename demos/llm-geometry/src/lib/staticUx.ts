/**
 * Helpers for what this app can and cannot compute in a browser.
 *
 * Nothing silently does nothing and nothing is made up: when a view asks for something
 * that only the published files could answer and they do not, the data client refuses
 * with a message saying what is available instead.
 */

import { client } from "./dataClient";
import { isStaticClient, type StaticClient } from "./staticClient";

/** Example prompts and the state of the in-browser model, beyond the shared client API. */
export function staticExtras(): StaticClient | null {
  return isStaticClient(client) ? client : null;
}

/** True for the "that was not computed ahead of time" refusal. Duck-typed on `.type`. */
export function isStaticMiss(e: unknown): e is { type: string; message: string } {
  return (
    typeof e === "object" &&
    e !== null &&
    (e as { type?: unknown }).type === "StaticModeError" &&
    typeof (e as { message?: unknown }).message === "string"
  );
}
