<!-- The visual builder. It is outside the site's layout and brings its own styles, so
     links between the two load a new page. -->
<script lang="ts">
  import App from '@mail/builder/App.svelte';
  import '@mail/builder/app.css';
  import { onMount } from 'svelte';
  import { webHost } from '#lib/builder-host.ts';

  // The builder reads the part of the address after #, which only the browser has.
  let mounted = $state(false);
  onMount(() => void (mounted = true));
</script>

<svelte:head><title>Email builder</title></svelte:head>

{#if mounted}
  <App host={webHost} />
{:else}
  <noscript><p>The email builder needs JavaScript.</p></noscript>
{/if}
