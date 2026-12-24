<script lang="ts">
  // A plain message that is not an error: something the page cannot show, and what it can.
  let { message, testid = "notice" }: { message: string; testid?: string } = $props();
</script>

<p class="notice" role="status" data-testid={testid}>{message}</p>

<style>
  .notice {
    margin: 0;
    padding: 0.5rem 0 0.5rem 0.9rem;
    border-left: 4px solid var(--accent-color);
    color: var(--text);
    font-size: 0.95rem;
    max-width: 800px;
  }
</style>
