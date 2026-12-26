<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useDesign } from './use-design.ts';

  // The note under a LinkList.
  let { children, title, href, linkLabel }: { children?: Snippet; title?: string; href?: string; linkLabel?: string } = $props();

  const design = useDesign();
  const space = design.components.linkList.noteGap;
</script>

<div class={[`mt-[${space}px] border-t-[${design.shape.border.box}px] border-line pt-[${space}px] text-[${design.type.small.size}px] text-muted`, design.type.small.weight !== 400 && `font-[${design.type.small.weight}]`]}>
  {#if title}<strong>{title}</strong>{' '}{/if}{@render children?.()}{#if href && linkLabel}<br /><a {href} class="text-brand underline">{linkLabel}</a>{/if}
</div>
