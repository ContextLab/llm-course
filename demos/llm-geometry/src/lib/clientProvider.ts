/**
 * The app-wide data client. This copy of the app has no server: everything is
 * read from the published files in public/static-data, read from HuggingFace, or
 * computed in the browser. `createClient` (the HTTP client of the original
 * project) is kept in dataClient.ts because its return type is the interface that
 * the browser client implements.
 */
/// <reference types="vite/client" />

import type { Client } from "./dataClient";
import { createStaticClient } from "./staticClient";

export const client: Client = createStaticClient();
