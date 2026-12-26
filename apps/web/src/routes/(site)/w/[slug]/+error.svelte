<script lang="ts">
  import { page } from '$app/state';
</script>

<svelte:head><title>{page.error?.message}</title></svelte:head>

<main class="page">
  <div class="card">
    <h1>{page.error?.message}</h1>
    {#if page.error?.id}<p class="hint">Quote {page.error.id} if you report this.</p>{/if}
    <p><a href="/">Your workspaces</a></p>
  </div>
</main>
