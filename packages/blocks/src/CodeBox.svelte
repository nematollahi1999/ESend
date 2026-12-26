<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useDesign } from './use-design.ts';

  // A one-time code, large, with a short line under it.
  let { children, caption }: { children?: Snippet; caption?: string } = $props();

  const design = useDesign();
  const box = design.components.codeBox;
  const { code, caption: small } = design.type;
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="mb-[{design.spacing.gap.code}px] w-full rounded-[{design.shape.radius.codeBox}px] border-[{design.shape.border.box}px] border-{box.border} border-dash-line bg-subtle">
  <tbody>
    <tr>
      <td align="center" class="px-[{box.x}px] py-[{box.y}px]">
        <div class="font-mono text-[{code.size}px] font-[{code.weight}] text-brand">{@render children?.()}</div>
        {#if caption}<div class="mt-[{box.captionGap}px] font-sans text-[{small.size}px] font-[{small.weight}] tracking-[{box.captionTracking}px] text-muted">{caption}</div>{/if}
      </td>
    </tr>
  </tbody>
</table>
