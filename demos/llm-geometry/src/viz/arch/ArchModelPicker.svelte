<script lang="ts">
  import { onMount } from "svelte";
  import { get } from "svelte/store";
  import { archModelId } from "../../lib/explorerStores";
  import { client, type ModelReference } from "../../lib/dataClient";
  import { MODEL_FACTS, plainError } from "./archShared";

  // The four models whose steps were recorded. A pick is checked BEFORE the store
  // changes, so a failed pick leaves the current model in place.
  let { externalError = "" }: { externalError?: string } = $props();

  let models = $state<ModelReference[]>([]);
  let checking = $state(false);
  let error = $state("");

  // The model in use must always be in the menu, also before the list has loaded.
  const options = $derived(
    models.some((m) => m.model_id === $archModelId)
      ? models
      : [{ model_id: $archModelId, display_name: undefined }, ...models],
  );
  const facts = $derived(MODEL_FACTS[$archModelId]);

  onMount(async () => {
    try {
      models = (await client.listModels()).models;
    } catch {
      // The menu still offers the current model, and the diagram reports the problem.
    }
  });

  let checkSeq = 0;
  async function pick(id: string): Promise<void> {
    if (!id || id === get(archModelId)) return;
    const my = ++checkSeq;
    checking = true;
    error = "";
    try {
      await client.resolveModel(id);
      if (my === checkSeq) archModelId.set(id);
    } catch (e) {
      if (my === checkSeq) error = plainError(e);
    } finally {
      if (my === checkSeq) checking = false;
    }
  }

  // The store is the source of truth: after a failed pick the menu goes back to it.
  async function onSelectChange(e: Event & { currentTarget: HTMLSelectElement }): Promise<void> {
    const el = e.currentTarget;
    await pick(el.value);
    el.value = get(archModelId);
  }
</script>

<div class="control" data-testid="arch-model-picker">
  <label for="arch-model">Model</label>
  <select
    id="arch-model"
    value={$archModelId}
    onchange={onSelectChange}
    data-testid="arch-model-select"
    aria-label="Model"
    aria-busy={checking}
  >
    {#each options as m (m.model_id)}
      <option value={m.model_id}>{MODEL_FACTS[m.model_id]?.name ?? m.display_name ?? m.model_id}</option>
    {/each}
  </select>
  {#if facts}<p class="about">{facts.about}</p>{/if}
  {#if error || externalError}
    <p class="err" role="alert" data-testid="arch-error">{error || externalError}</p>
  {/if}
</div>

<style>
  label { font-weight: 600; }
  .about { margin: 0; font-size: 0.9rem; }
  .err { margin: 0; color: var(--bad); }
</style>
