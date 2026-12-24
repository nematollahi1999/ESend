<script lang="ts">
  import { Each, Var } from '@mail/core/tokens';

  interface ListColumn {
    /** A field of each list item. */
    field: string;
    label: string;
    align?: 'left' | 'center' | 'right';
  }

  let {
    items,
    columns,
    class: className = '',
  }: { items: string; columns: ListColumn[]; class?: string } = $props();

  const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };
</script>

<!-- The box around the lines of an invoice. -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class={['mb-[30px] w-full', className]}>
  <tbody>
    <tr>
      <td class="rounded-[12px] border border-line bg-subtle p-[20px]">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse font-sans text-[13px] text-ink">
          <thead>
            <tr>
              {#each columns as column, i (column.field)}
                <th
                  align={column.align ?? 'left'}
                  class={['border-b-2 border-line py-2 font-bold', ALIGN[column.align ?? 'left'], i < columns.length - 1 && 'pr-3']}>{column.label}</th>
              {/each}
            </tr>
          </thead>
          <tbody>
            <Each {items} as="item">
              <tr>
                {#each columns as column, i (column.field)}
                  <td
                    align={column.align ?? 'left'}
                    class={['border-b border-line py-2 align-top', ALIGN[column.align ?? 'left'], i < columns.length - 1 && 'pr-3']}><Var name={`item.${column.field}`} /></td>
                {/each}
              </tr>
            </Each>
          </tbody>
        </table>
      </td>
    </tr>
  </tbody>
</table>
