<script lang="ts">
  import type { Snippet } from 'svelte';

  // A one-time code, large, with a short line under it.
  let { children, caption }: { children?: Snippet; caption?: string } = $props();
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="mb-[35px] w-full rounded-[16px] border border-dashed border-dash-line bg-subtle">
  <tbody>
    <tr>
      <td align="center" class="px-[20px] py-[40px]">
        <div class="font-mono text-[48px] font-bold text-brand">{@render children?.()}</div>
        {#if caption}<div class="mt-[15px] font-sans text-[11px] font-bold tracking-[1px] text-muted">{caption}</div>{/if}
      </td>
    </tr>
  </tbody>
</table>
