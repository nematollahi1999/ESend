<script lang="ts">
  import type { Snippet } from 'svelte';

  const SIZES = {
    1: 'mb-4 text-2xl leading-8',
    2: 'mb-3 text-xl leading-7',
    3: 'mb-2 text-base leading-6',
  };

  // `class` replaces the default size and spacing.
  let { children, level = 1, class: className }: { children?: Snippet; level?: 1 | 2 | 3; class?: string } = $props();
</script>

<svelte:element this={`h${level}`} class={['m-0 font-sans font-bold text-ink', className ?? SIZES[level]]}>
  {@render children?.()}
</svelte:element>
