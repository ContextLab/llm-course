<script lang="ts">
  import { onMount } from "svelte";
  import { archModelId } from "./explorerStores";
  import { onnxRepo } from "./staticClient/arch";
  import type { RuntimeGenerationInfo } from "./staticClient/runtimeTypes";
  import { staticExtras } from "./staticUx";

  // Where the in-browser model stands: not downloaded, downloading, or running, and on
  // what. The runtime reports a plain snapshot, so this looks at it a few times a second.
  let { ready = $bindable(false), busy = false }: { ready?: boolean; busy?: boolean } = $props();

  const sc = staticExtras();
  let info = $state<RuntimeGenerationInfo | null>(sc ? sc.staticRuntimeInfo().generation : null);

  onMount(() => {
    if (!sc) return;
    const t = setInterval(() => {
      info = sc.staticRuntimeInfo().generation;
    }, 300);
    return () => clearInterval(t);
  });

  // The runtime holds one model at a time; a different one has to be loaded again.
  const mine = $derived(info?.onnx_repo === onnxRepo($archModelId));
  const status = $derived(mine ? (info?.status ?? "idle") : "idle");
  $effect(() => {
    ready = status === "ready";
  });

  const mb = (bytes: number): string => (bytes / 1e6).toFixed(0);
  const pct = $derived(
    info && info.total_bytes > 0 ? Math.min(100, (info.loaded_bytes / info.total_bytes) * 100) : 0,
  );
  const text = $derived(
    status === "ready"
      ? busy
        ? "The model is computing in your browser."
        : info?.device === "webgpu"
          ? "The model runs on your graphics card (WebGPU)."
          : "The model runs on your processor. A browser with WebGPU and a suitable graphics card would be faster."
      : status === "loading"
        ? info && info.total_bytes > 0 && pct < 100
          ? `Downloading: ${mb(info.loaded_bytes)} of ${mb(info.total_bytes)} MB. You can keep using the page.`
          : "Preparing the model. This can take a minute."
        : status === "error"
          ? "The model could not be started."
          : busy
            ? "Getting ready."
            : "Your browser keeps the model, so later visits should not download it again.",
  );
</script>

<div class="rt" role="status" data-testid="static-runtime-badge" data-state={status}>
  <span>{text}</span>
  {#if status === "loading"}<progress max="100" value={pct > 0 && pct < 100 ? pct : undefined} aria-label="Download"></progress>{/if}
</div>

<style>
  .rt { font-size: 0.9rem; color: var(--text-dim); display: flex; flex-direction: column; gap: 0.3rem; flex: 1 1 16rem; }
  progress { width: 100%; max-width: 24rem; height: 8px; }
</style>
