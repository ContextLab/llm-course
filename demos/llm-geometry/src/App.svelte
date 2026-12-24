<script lang="ts">
  import ArchitectureExplorer from "./viz/arch/ArchitectureExplorer.svelte";
  import GeometryLab from "./viz/geo/GeometryLab.svelte";
  import LexiconLab from "./viz/lex/LexiconLab.svelte";
  import InfoTab from "./viz/info/InfoTab.svelte";
  import Tooltip from "./lib/Tooltip.svelte";
  import { theme, toggleTheme } from "./lib/theme";
  import {
    cancelNavigation,
    confirmNavigation,
    pendingNavigation,
    view,
    type View,
  } from "./lib/stores";

  // Three demos plus a reference tab, each owning its own controls.
  const tabs: { id: View; label: string }[] = [
    { id: "architecture", label: "Architecture" },
    { id: "geometry", label: "Geometry" },
    { id: "lexicon", label: "Lexicon" },
    { id: "info", label: "Info" },
  ];

  /**
   * A navigation the shell is holding because it would destroy work in the tab showing
   * (`lib/stores.ts`). Switching tabs unmounts the current one, so a
   * Lexicon Lab run in flight is terminated — silently, until this asked first.
   */
  const held = $derived($pendingNavigation);
  const heldLabel = $derived(
    held === null ? "" : held.work.map((w) => w.label).join(", "),
  );
  const heldTarget = $derived(
    held === null ? "" : (tabs.find((t) => t.id === held.target)?.label ?? held.target),
  );
  /** Holds the Lexicon tab's model while another tab is open. */
  const lexSession: { saved?: unknown } = {};
</script>

<nav class="demo-nav" aria-label="Site">
  <a href="../" class="back-link">← Home</a>
  <button
    class="theme-toggle"
    data-testid="theme-toggle"
    aria-label={$theme === "dark" ? "Switch to the light theme" : "Switch to the dark theme"}
    onclick={toggleTheme}
  ><span aria-hidden="true">{$theme === "dark" ? "\u{1F319}" : "\u2600\uFE0F"}</span></button>
</nav>

<main class="page">
  <header class="intro">
    <h1>LLM geometry</h1>
    <p>
      Look inside transformers of three sizes. <b>Architecture</b> shows every step that four
      real language models take to pick their next word. <b>Geometry</b> and <b>Lexicon</b> use
      models small enough to draw, change and train in your browser. <b>Info</b> explains the
      terms, the equations and what is simplified.
    </p>
  </header>

  <details class="demo-guide" data-testid="guide" open>
    <summary>Try this</summary>
    <ol>
      TODO
    </ol>
  </details>

  <!-- `aria-current="page"` rather than a tablist: these buttons are the app's only
       navigation, each view has its own URL, and Back/Forward move between them. -->
  <nav class="tabs" data-testid="view-tabs" aria-label="Parts of this demo">
    {#each tabs as t (t.id)}
      <button
        class:active={$view === t.id}
        aria-current={$view === t.id ? "page" : undefined}
        onclick={() => view.set(t.id)}
        data-testid={`tab-${t.id}`}
      >{t.label}</button>
    {/each}
  </nav>

  <!-- Switching tabs unmounts the tab you are leaving, so anything running in it ends.
       Not a modal: the reader can keep watching the run while they decide, and doing
       nothing keeps the work. -->
  {#if held !== null}
    <div class="navhold" role="alertdialog" aria-labelledby="navhold-msg" data-testid="nav-hold">
      <p class="navhold-msg" id="navhold-msg">
        Leaving this tab stops <b>{heldLabel}</b>, and it cannot be continued later. Go to
        <b>{heldTarget}</b> anyway?
      </p>
      <div class="navhold-acts">
        <button class="navhold-stay" data-testid="nav-hold-stay" onclick={cancelNavigation}>
          Stay and let it finish
        </button>
        <button class="navhold-go" data-testid="nav-hold-discard" onclick={confirmNavigation}>
          Stop it and go to {heldTarget}
        </button>
      </div>
    </div>
  {/if}

  <div class="view">
    {#if $view === "architecture"}
      <ArchitectureExplorer />
    {:else if $view === "geometry"}
      <GeometryLab />
    {:else if $view === "lexicon"}
      <LexiconLab session={lexSession} />
    {:else}
      <InfoTab />
    {/if}
  </div>
</main>

<Tooltip />

<style>
  .view { min-width: 0; }
  .intro b { color: var(--text); }
  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: var(--spacing-xs);
    margin: var(--spacing-lg) 0;
    border-bottom: 1px solid var(--divider-color);
  }
  .tabs button {
    background: transparent;
    color: var(--text-dim);
    border-radius: var(--radius-md) var(--radius-md) 0 0;
    border-bottom: 3px solid transparent;
    padding: 0.6rem 1.1rem;
  }
  .tabs button:hover { color: var(--text); background: var(--bg-elev); }
  .tabs button.active { color: var(--link); border-bottom-color: var(--link); }
  @media (max-width: 480px) {
    .tabs button { padding: 0.6rem 0.6rem; font-size: 0.95rem; }
  }
  .navhold {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-md);
    flex-wrap: wrap;
    margin-bottom: var(--spacing-md);
    padding: var(--spacing-md);
    background: var(--bg-elev);
    border: 1px solid var(--border);
    border-left: 4px solid var(--warn);
    border-radius: var(--radius-md);
  }
  .navhold-msg { margin: 0; color: var(--text); }
  .navhold-acts { display: flex; gap: var(--spacing-sm); flex-wrap: wrap; }
  .navhold-go { background: var(--bg-elev-2); color: var(--text); border: 1px solid var(--divider-color); }
</style>
