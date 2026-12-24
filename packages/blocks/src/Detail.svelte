<script lang="ts">
  import type { Snippet } from 'svelte';
  import Cell from './Cell.svelte';
  import type { CellTone } from './table.ts';

  // One row of a label and its value, inside <Details>.
  let {
    children,
    label,
    tone = 'normal',
    href,
    first = false,
  }: {
    children?: Snippet;
    label: string;
    tone?: CellTone;
    /** Makes the value a link. */
    href?: string;
    /** The first row of a table has no line above it. */
    first?: boolean;
  } = $props();
</script>

<tr>
  <Cell narrow tone="label" line={!first}>{label}</Cell>
  <Cell {tone} {href} line={!first}>{@render children?.()}</Cell>
</tr>
