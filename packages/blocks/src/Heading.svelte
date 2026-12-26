<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useDesign } from './use-design.ts';

  const design = useDesign();
  const { h1, h2, h3 } = design.type;
  const { gap } = design.spacing;

  const sized = (below: number, text: typeof h1) =>
    `mb-[${below}px] text-[${text.size}px] font-[${text.weight}]${text.line === undefined ? '' : ` leading-[${text.line}]`}`;
  const SIZES = { 1: sized(gap.heading, h1), 2: sized(gap.heading, h2), 3: sized(gap.subheading, h3) };

  // `class` replaces the default size, weight and spacing.
  let {
    children,
    level = 1,
    align = 'left',
    class: className,
  }: { children?: Snippet; level?: 1 | 2 | 3; align?: 'left' | 'center' | 'right'; class?: string } = $props();

  const ALIGN = { left: '', center: 'text-center', right: 'text-right' };
</script>

<svelte:element this={`h${level}`} class={['m-0 font-heading text-ink', className ?? SIZES[level], ALIGN[align]]}>
  {@render children?.()}
</svelte:element>
