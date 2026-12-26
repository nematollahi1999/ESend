<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useDesign } from './use-design.ts';

  const design = useDesign();
  const { section, phoneX } = design.spacing;

  // `class` replaces the default spacing.
  let { children, class: className = `px-[${section.x}px] pb-[${section.bottom}px] max-sm:px-[${phoneX}px]` }: { children?: Snippet; class?: string } =
    $props();
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">
  <tbody>
    <tr>
      <td class={['font-sans', className]}>{@render children?.()}</td>
    </tr>
  </tbody>
</table>
