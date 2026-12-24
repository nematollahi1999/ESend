<script lang="ts">
  import type { Snippet } from 'svelte';

  const TONES = {
    normal: 'font-sans text-ink',
    bold: 'font-sans font-bold text-ink',
    mono: 'font-mono text-ink',
    'mono-bold': 'font-mono font-bold text-ink',
    good: 'font-sans font-bold text-brand',
    warning: 'font-sans font-bold text-warning',
  };

  let {
    children,
    label,
    tone = 'normal',
    href,
    first = false,
  }: {
    children?: Snippet;
    label: string;
    tone?: keyof typeof TONES;
    /** Makes the value a link. */
    href?: string;
    /** The first row of a table has no line above it. */
    first?: boolean;
  } = $props();

  const line = () => (first ? '' : 'border-t border-row-line');
</script>

<tr>
  <td width="35%" valign="top" class={['w-[35%] p-[10px] font-sans text-[12px] text-muted', line()]}>{label}</td>
  <td valign="top" class={['p-[10px] text-[12px]', TONES[tone], line()]} style="word-break: break-word;">
    {#if href}<a {href} class="font-sans font-bold text-brand no-underline">{@render children?.()}</a>{:else}{@render children?.()}{/if}
  </td>
</tr>
