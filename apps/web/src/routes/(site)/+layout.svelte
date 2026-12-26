<script lang="ts">
  import type { Snippet } from 'svelte';
  import '#lib/ui/web.css';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();
</script>

<header class="top">
  <a href="/">Email templates</a>
  {#if data.person}
    <form method="post" action="/sign-out">
      <span>{data.person.email}</span>
      <button type="submit">Sign out</button>
    </form>
  {/if}
</header>

{@render children()}
