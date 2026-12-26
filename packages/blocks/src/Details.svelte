<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useDesign } from './use-design.ts';

  // A bordered table with an optional title. Put rows inside, such as <Detail>.
  let { children, title, class: className = '' }: { children?: Snippet; title?: string; class?: string } = $props();

  const design = useDesign();
  const table = design.components.table;
  const line = design.shape.border.box;
  const caption = design.type.caption;
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class={[`mb-[${design.spacing.gap.table}px] w-full overflow-hidden rounded-[${design.shape.radius.box}px] border-[${line}px] border-line`, className]}>
  <tbody>
    {#if title}
      <tr>
        <td class="border-b-[{line}px] border-head-line bg-tint px-[{table.titleX}px] py-[{table.titleY}px]"><span class="font-sans text-[{caption.size}px] font-[{caption.weight}] text-brand">{title}</span></td>
      </tr>
    {/if}
    <tr>
      <td class="px-[{table.cell}px]">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">
          <tbody>{@render children?.()}</tbody>
        </table>
      </td>
    </tr>
  </tbody>
</table>
