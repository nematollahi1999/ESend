<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ALIGNS, TONES, type CellAlign, type CellTone } from './table.ts';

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

<td
  width={narrow ? '35%' : undefined}
  valign="top"
  align={align === 'left' ? undefined : align}
  class={[narrow && 'w-[35%]', 'p-[10px] text-[12px]', TONES[tone], align !== 'left' && ALIGNS[align], line && 'border-t border-row-line']}
  style={tone === 'label' ? undefined : 'word-break: break-word;'}>
  {#if href}<a {href} class="font-sans font-bold text-brand no-underline">{@render children?.()}</a>{:else}{@render children?.()}{/if}
</td>
