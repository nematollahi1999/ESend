<script lang="ts">
  import type { Snippet } from 'svelte';
  import Section from './Section.svelte';
  import { useTheme } from './theme.ts';

  let { children }: { children?: Snippet } = $props();

  const theme = useTheme();
</script>

<Section class="border-t border-line px-6 py-4 sm:px-8">
  <div class="font-sans text-xs leading-5 text-muted">
    {#if children}{@render children()}{:else}{theme.brandName}{/if}
  </div>
</Section>
