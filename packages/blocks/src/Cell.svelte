<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ALIGNS, TONES, type CellAlign, type CellTone } from './table.ts';
  import { useDesign } from './use-design.ts';

  const design = useDesign();

  let {
    children,
    tone = 'normal',
    align = 'left',
    href,
    line = false,
    narrow = false,
  }: {
    children?: Snippet;
    tone?: CellTone;
    align?: CellAlign;
    /** Makes the words a link. */
    href?: string;
    /** A line above the cell. */
    line?: boolean;
    narrow?: boolean;
  } = $props();
</script>

<!-- A long word, such as an address, may break so that the table fits a phone. Not in a
     centred or right-aligned column: those hold counts and prices, which must stay whole. -->
<td
  width={narrow ? '35%' : undefined}
  valign="top"
  align={align === 'left' ? undefined : align}
  class={[narrow && 'w-[35%]', `p-[${design.components.table.cell}px] text-[${design.type.table.size}px]`, TONES[tone], align !== 'left' && ALIGNS[align], line && `border-t-[${design.shape.border.box}px] border-row-line`]}
  style={tone === 'label' || align !== 'left' ? undefined : 'word-break: break-word;'}>
  {#if href}<a {href} class="font-sans font-bold text-brand no-underline">{@render children?.()}</a>{:else}{@render children?.()}{/if}
</td>
