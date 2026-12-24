<script lang="ts">
  import type { Snippet } from 'svelte';

  // A boxed list of links, with an optional note under a line.
  let { links, note }: { links: { label: string; href: string }[]; note?: Snippet } = $props();
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="mb-[30px] w-full rounded-[12px] border border-line bg-subtle">
  <tbody>
    <tr>
      <td class="p-[20px] font-sans text-[14px] leading-[1.8]">
        <ul class="m-0 pl-[20px] text-copy">
          {#each links as link, i (i)}<li><a href={link.href} class="text-brand underline">{link.label}</a></li>{/each}
        </ul>
        {@render note?.()}
      </td>
    </tr>
  </tbody>
</table>
