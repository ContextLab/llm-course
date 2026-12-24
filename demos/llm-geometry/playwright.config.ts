import { defineConfig, devices } from "@playwright/test";

// Both projects drive the BUILT site at its real base path (`npm run preview:site`):
//   site    tests/e2e/site.spec.ts, on the processor (WebAssembly).
//   webgpu  tests/e2e/webgpu.spec.ts, with the machine's real graphics card. Headless
//           Chromium has no WebGPU adapter without --enable-unsafe-webgpu. The test
//           skips, and says so, where there is no adapter, as on GitHub's runners.
// Flags that make headless Chromium hand back the machine's REAL GPU adapter instead
// of SwiftShader (measured on macOS arm64 with the harness in the q4f16 investigation):
//   --enable-unsafe-webgpu alone            → google/swiftshader, no shader-f16
//   --enable-unsafe-webgpu --use-angle=metal → apple/metal-3, shader-f16  ✔
// The ANGLE backend name is platform-specific, so it is chosen per platform; where no
// hardware adapter turns up, tests/e2e/webgpu.spec.ts skips loudly rather than
// quietly measuring software.
const isMac: boolean =
  (globalThis as { process?: { platform?: string } }).process?.platform === "darwin";
const WEBGPU_ARGS = [
  "--enable-unsafe-webgpu",
  "--ignore-gpu-blocklist",
  ...(isMac ? ["--use-angle=metal"] : ["--enable-features=Vulkan"]),
];

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 240_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    actionTimeout: 20_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Allow software WebGL in headless Chromium so the Three.js manifold renders.
    launchOptions: { args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  },
  projects: [
    {
      name: "site",
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:4173" },
      testMatch: /site\.spec\.ts/,
    },
    {
      name: "webgpu",
      use: {
        ...devices["Desktop Chrome"],
        baseURL: "http://localhost:4173",
        // See WEBGPU_ARGS. The suite-wide --enable-unsafe-swiftshader is deliberately
        // NOT inherited here: with it, `requestAdapter()` hands back
        // google/swiftshader, and software WebGPU is exactly what this project must
        // not measure.
        launchOptions: { args: WEBGPU_ARGS },
      },
      testMatch: /webgpu\.spec\.ts/,
    },
  ],
  webServer: {
    command: "npm run preview:site",
    url: "http://localhost:4173/llm-course/demos/llm-geometry/",
    timeout: 300_000,
    reuseExistingServer: false,
  },
});
