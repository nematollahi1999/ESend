<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useDesign } from './use-design.ts';

  // A boxed list of links, with an optional note under a line.
  let { links, note }: { links: { label: string; href: string }[]; note?: Snippet } = $props();

  const design = useDesign();
  const box = design.components.linkList;
  const { list } = design.type;
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="mb-[{design.spacing.gap.block}px] w-full rounded-[{design.shape.radius.box}px] border-[{design.shape.border.box}px] border-line bg-subtle">
  <tbody>
    <tr>
      <td class="p-[{box.padding}px] font-sans text-[{list.size}px] leading-[{list.line}]">
        <ul class="m-0 pl-[{box.indent}px] text-copy">
          {#each links as link, i (i)}<li><a href={link.href} class="text-brand underline">{link.label}</a></li>{/each}
        </ul>
        {@render note?.()}
      </td>
    </tr>
  </tbody>
</table>
