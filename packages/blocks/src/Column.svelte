<script lang="ts">
  import type { Snippet } from 'svelte';
  import { mso } from '@mail/core/outlook';

  let { children, width, class: className = '' }: { children?: Snippet; width: number; class?: string } = $props();

  const pixels = () => {
    if (!Number.isInteger(width) || width <= 0) throw new Error('<Column> needs a width in pixels.');
    return width;
  };
</script>

{@html mso`<td width="${pixels()}" valign="top">`}
<div class="inline-block w-full align-top text-base" style="max-width: {width}px;">
  <div class={['font-sans', className]}>{@render children?.()}</div>
</div>
{@html mso`</td>`}
