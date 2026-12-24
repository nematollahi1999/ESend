<script lang="ts">
  import type { Snippet } from 'svelte';

  const VARIANTS = {
    body: 'mb-4 text-base leading-6 text-ink',
    strong: 'mb-4 text-base leading-6 font-bold text-ink',
    total: 'text-base leading-6 font-bold text-ink',
    small: 'mb-4 text-sm leading-5 text-muted',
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
