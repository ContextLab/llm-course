import { defineConfig, type Plugin } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";

/**
 * Serve the ONNX runtime's WASM from OUR origin instead of cdn.jsdelivr.net.
 *
 * transformers.js defaults `env.backends.onnx.wasm.wasmPaths` to a jsdelivr URL, so the
 * deployed site's headline feature — in-browser generation — silently depended on a
 * third party serving a pinned prerelease. This copies the exact same files out of the
 * installed `onnxruntime-web` (byte-identical: the installed version is the one
 * transformers.js pins) and serves them at `<base>ort/`, in dev and in the build.
 */
function selfHostOnnxRuntime(): Plugin {
  // Resolved by path, not require.resolve: onnxruntime-web's `exports` map blocks
  // "./package.json", so resolution throws. Absent (it arrives via
  // @huggingface/transformers) ⇒ skip, and the runtime falls back to its CDN default
  // rather than breaking the build.
  const candidates = [
    path.resolve(process.cwd(), "node_modules/onnxruntime-web/dist"),
    path.resolve(process.cwd(), "node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist"),
  ];
  const distDir = candidates.find((d) => existsSync(d)) ?? "";
  // The one build the page loads, with WebGPU and without (checked by watching the
  // requests of both). The package has five; the others are about 25 MB each.
  const NEEDED = new Set(["ort-wasm-simd-threaded.asyncify.wasm", "ort-wasm-simd-threaded.asyncify.mjs"]);
  const wanted = (f: string) => NEEDED.has(f);
  return {
    name: "self-host-onnxruntime",
    configureServer(server) {
      if (!distDir) return;
      server.middlewares.use((req, res, next) => {
        const m = /\/ort\/([\w.-]+)$/.exec(req.url ?? "");
        if (!m || !wanted(m[1])) return next();
        try {
          const body = readFileSync(path.join(distDir, m[1]));
          res.setHeader(
            "content-type",
            m[1].endsWith(".wasm") ? "application/wasm" : "text/javascript",
          );
          res.end(body);
        } catch {
          next();
        }
      });
    },
    writeBundle(options) {
      if (!distDir) return;
      const out = path.join(options.dir ?? "dist", "ort");
      mkdirSync(out, { recursive: true });
      for (const f of readdirSync(distDir)) {
        if (wanted(f)) cpSync(path.join(distDir, f), path.join(out, f));
      }
      // Vite also emits a copy of the .wasm next to the bundle. Nothing asks for it,
      // because transformersRuntime.ts points wasmPaths at ort/.
      const assets = path.join(options.dir ?? "dist", "assets");
      for (const f of existsSync(assets) ? readdirSync(assets) : []) {
        if (/^ort-wasm.*\.wasm$/.test(f)) rmSync(path.join(assets, f));
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  // The course site serves the demo at /llm-course/demos/llm-geometry/, which the
  // workflow passes in as PAGES_BASE. (globalThis avoids needing @types/node here.)
  base: (globalThis as { process?: { env?: Record<string, string> } }).process?.env?.PAGES_BASE || "/",
  plugins: [svelte(), selfHostOnnxRuntime()],
  // Under vitest (mode "test"), resolve Svelte's browser build (client-side
  // mount/effects); without this the "default" condition picks svelte/index-server,
  // whose mount() throws server_context_required in component tests.
  resolve: mode === "test" ? { conditions: ["browser"] } : undefined,
  server: {
    port: 5173,
    // The colors and page styles come from demos/shared, one folder up.
    fs: { allow: [".."] },
  },
  test: {
    environment: "jsdom",
    include: ["tests/unit/**/*.test.ts"],
    globals: true,
  },
}));
