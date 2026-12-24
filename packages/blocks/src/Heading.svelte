<script lang="ts">
  import type { Snippet } from 'svelte';

  const SIZES = {
    1: 'mb-[12px] text-[28px]',
    2: 'mb-[12px] text-[20px]',
    3: 'mb-[15px] text-[16px]',
  };

  // `class` replaces the default size and spacing.
  let {
    children,
    level = 1,
    align = 'left',
    class: className,
  }: { children?: Snippet; level?: 1 | 2 | 3; align?: 'left' | 'center' | 'right'; class?: string } = $props();

  const ALIGN = { left: '', center: 'text-center', right: 'text-right' };
</script>

<svelte:element this={`h${level}`} class={['m-0 font-sans font-bold text-ink', className ?? SIZES[level], ALIGN[align]]}>
  {@render children?.()}
</svelte:element>
