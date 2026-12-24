<script lang="ts">
  import { ALIGNS, isNarrow, type HeadColumn } from './table.ts';

  // The heading row of a table.
  let { columns }: { columns: HeadColumn[] } = $props();
</script>

<tr>
  {#each columns as column, i (i)}
    <th
      scope="col"
      {...isNarrow(columns, i) ? { width: '35%' } : {}}
      align={column.align ?? 'left'}
      class={[isNarrow(columns, i) && 'w-[35%]', 'align-bottom border-b border-line p-[10px] font-sans text-[12px] font-bold text-ink', ALIGNS[column.align ?? 'left']]}>{column.label}</th>
  {/each}
</tr>
