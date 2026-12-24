<script lang="ts">
  import type { Snippet } from 'svelte';

  // A bordered table with an optional title. Put rows inside, such as <Detail>.
  let { children, title, class: className = '' }: { children?: Snippet; title?: string; class?: string } = $props();
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class={['mb-[25px] w-full overflow-hidden rounded-[12px] border border-line', className]}>
  <tbody>
    {#if title}
      <tr>
        <td class="border-b border-head-line bg-tint px-[20px] py-[10px]"><span class="font-sans text-[11px] font-bold text-brand">{title}</span></td>
      </tr>
    {/if}
    <tr>
      <td class="px-[10px]">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">
          <tbody>{@render children?.()}</tbody>
        </table>
      </td>
    </tr>
  </tbody>
</table>
