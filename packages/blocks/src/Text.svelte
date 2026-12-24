<script lang="ts">
  import type { Snippet } from 'svelte';

  const VARIANTS = {
    body: 'mb-[35px] text-[15px] leading-[1.6] text-copy',
    tight: 'mb-[16px] text-[15px] leading-[1.6] text-copy',
    strong: 'mb-[16px] text-[15px] leading-[1.6] font-bold text-ink',
    total: 'text-[15px] leading-[1.6] font-bold text-ink',
    small: 'mb-[16px] text-[13px] leading-[1.6] text-muted',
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
