<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useDesign } from './use-design.ts';

  const design = useDesign();
  const { body, small } = design.type;
  const { gap } = design.spacing;
  const usual = `text-[${body.size}px] leading-[${body.line}]`;

  const VARIANTS = {
    body: `mb-[${gap.paragraph}px] ${usual} text-copy`,
    tight: `mb-[${gap.tight}px] ${usual} text-copy`,
    strong: `mb-[${gap.tight}px] ${usual} font-bold text-ink`,
    total: `${usual} font-bold text-ink`,
    small: `mb-[${gap.tight}px] text-[${small.size}px] leading-[${small.line}] text-muted`,
  };

  // `class` replaces the variant's size, colour and spacing.
  let {
    children,
    variant = 'body',
    align = 'left',
    class: className,
  }: { children?: Snippet; variant?: keyof typeof VARIANTS; align?: 'left' | 'center' | 'right'; class?: string } =
    $props();

  const ALIGN = { left: '', center: 'text-center', right: 'text-right' };
</script>

<p class={['m-0 font-sans', className ?? VARIANTS[variant], ALIGN[align]]}>{@render children?.()}</p>
