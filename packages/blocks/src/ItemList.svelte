<script lang="ts">
  import { Each, Var } from '@mail/core/tokens';
  import Cell from './Cell.svelte';
  import Details from './Details.svelte';
  import TableHead from './TableHead.svelte';
  import { isNarrow, type HeadColumn } from './table.ts';

  /** `field` is a field of each entry of the list. */
  type Column = HeadColumn & { field?: string; label: string };

  let {
    items,
    columns,
    title,
    class: className = '',
  }: { items: string; columns: Column[]; title?: string; class?: string } = $props();
</script>

<!-- A table with one row for each entry of a list, such as the lines of an invoice. -->
<Details {title} class={className}>
  <TableHead {columns} />
  <Each {items} as="item">
    <tr>
      {#each columns as column, i (i)}
        <Cell line tone={column.tone} align={column.align} narrow={isNarrow(columns, i)}><Var name={`item.${column.field}`} /></Cell>
      {/each}
    </tr>
  </Each>
</Details>
