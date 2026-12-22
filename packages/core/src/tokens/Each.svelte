<script lang="ts">
  import type { Snippet } from 'svelte';
  import { assertFieldName, assertLoopVariable } from '../names.ts';

  let { items, as, children }: { items: string; as: string; children?: Snippet } = $props();
</script>

<!-- Both names are checked, so they are safe inside {@html}. -->
{@html `<!--tpl:each ${assertFieldName(items)} ${assertLoopVariable(as)}-->`}
{@render children?.()}
{@html '<!--tpl:/each-->'}
