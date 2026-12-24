<script lang="ts">
  import type { Snippet } from 'svelte';

  // The note under a LinkList.
  let { children, title, href, linkLabel }: { children?: Snippet; title?: string; href?: string; linkLabel?: string } = $props();
</script>

<div class="mt-[15px] border-t border-line pt-[15px] text-[13px] text-muted">
  {#if title}<strong>{title}</strong>{' '}{/if}{@render children?.()}{#if href && linkLabel}<br /><a {href} class="text-brand underline">{linkLabel}</a>{/if}
</div>
