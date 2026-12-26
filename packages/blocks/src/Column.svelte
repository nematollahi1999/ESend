<script lang="ts">
  import type { Snippet } from 'svelte';
  import { mso } from '@mail/core/outlook';
  import { widthsOf } from './layout.ts';
  import { useDesign } from './use-design.ts';

  let {
    children,
    width,
    share,
    align = 'left',
    class: className = '',
  }: {
    children?: Snippet;
    /** In pixels. Or give `share`, for a template that several design systems draw. */
    width?: number;
    /** The part of the row, from 0 to 1. */
    share?: number;
    align?: 'left' | 'center' | 'right';
    class?: string;
  } = $props();

  const design = useDesign();
  const row = widthsOf(design).columns;
  const { base } = design.type;

  // Applies while the columns sit side by side. Stacked on a phone, text stays left.
  const ALIGN = { left: '', center: 'sm:text-center', right: 'sm:text-right' };

  const pixels = () => {
    const wanted = width ?? Math.floor(row * (share ?? 0));
    if (!Number.isInteger(wanted) || wanted <= 0) throw new Error('<Column> needs a width in pixels, or a share of the row.');
    return wanted;
  };

  // Side by side even where the card is narrower than its full width. The widths of one
  // row should total the room for columns or less, or the columns stack.
  const most = () => `sm:max-w-[${Math.min(100, Math.floor((pixels() / row) * 10000) / 100)}%]`;
</script>

{@html mso`<td width="${pixels()}" align="${align}" valign="top">`}
<!-- A size is set again after the row's text-[0px]. -->
<div class={[`inline-block w-full align-top text-[${base.size}px] leading-[${base.line}]`, most()]} style="max-width: {pixels()}px;">
  <div class={['font-sans', ALIGN[align], className]}>{@render children?.()}</div>
</div>
{@html mso`</td>`}
