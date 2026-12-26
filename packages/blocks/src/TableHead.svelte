<script lang="ts">
  import { ALIGNS, isNarrow, type HeadColumn } from './table.ts';
  import { useDesign } from './use-design.ts';

  const design = useDesign();
  const line = design.shape.border.box;

  // The heading row of a table.
  let { columns }: { columns: HeadColumn[] } = $props();
</script>

<tr>
  {#each columns as column, i (i)}
    <th
      scope="col"
      {...isNarrow(columns, i) ? { width: '35%' } : {}}
      align={column.align ?? 'left'}
      class={[isNarrow(columns, i) && 'w-[35%]', `align-bottom border-b-[${line}px] border-line p-[${design.components.table.cell}px] font-sans text-[${design.type.table.size}px] font-bold text-ink`, ALIGNS[column.align ?? 'left']]}>{column.label}</th>
  {/each}
</tr>
