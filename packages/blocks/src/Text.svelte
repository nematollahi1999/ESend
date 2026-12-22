<script lang="ts">
  import type { Snippet } from 'svelte';

  // `class` replaces the default size, colour and spacing.
  let { children, class: className = 'mb-4 text-base leading-6 text-ink' }: { children?: Snippet; class?: string } = $props();
</script>

<p class={['m-0 font-sans', className]}>{@render children?.()}</p>
