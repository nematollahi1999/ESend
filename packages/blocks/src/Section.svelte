<script lang="ts">
  import type { Snippet } from 'svelte';

  // `class` replaces the default spacing.
  let { children, class: className = 'px-[40px] pb-[45px] max-sm:px-[20px]' }: { children?: Snippet; class?: string } = $props();
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">
  <tbody>
    <tr>
      <td class={['font-sans', className]}>{@render children?.()}</td>
    </tr>
  </tbody>
</table>
