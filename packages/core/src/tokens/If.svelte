<script lang="ts">
  import type { Snippet } from 'svelte';
  import { assertFieldName } from '../names.ts';

  let {
    field,
    children,
    otherwise,
  }: { field: string; children?: Snippet; otherwise?: Snippet } = $props();
</script>

<!-- The field name is checked by assertFieldName, so it is safe inside {@html}. -->
{@html `<!--tpl:if ${assertFieldName(field)}-->`}
{@render children?.()}
{#if otherwise}
  {@html '<!--tpl:else-->'}
  {@render otherwise()}
{/if}
{@html '<!--tpl:/if-->'}
