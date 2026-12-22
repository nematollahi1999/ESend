<script lang="ts">
  import type { Snippet } from 'svelte';
  import { mso } from '@mail/core/outlook';

  let {
    children,
    width,
    align = 'left',
    class: className = '',
  }: { children?: Snippet; width: number; align?: 'left' | 'center' | 'right'; class?: string } = $props();

  // Applies while the columns sit side by side. Stacked on a phone, text stays left.
  const ALIGN = { left: '', center: 'sm:text-center', right: 'sm:text-right' };

  const pixels = () => {
    if (!Number.isInteger(width) || width <= 0) throw new Error('<Column> needs a width in pixels.');
    return width;
  };
</script>

{@html mso`<td width="${pixels()}" align="${align}" valign="top">`}
<div class="inline-block w-full align-top text-base" style="max-width: {width}px;">
  <div class={['font-sans', ALIGN[align], className]}>{@render children?.()}</div>
</div>
{@html mso`</td>`}
