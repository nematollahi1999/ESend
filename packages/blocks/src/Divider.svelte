<script lang="ts">
  import { useDesign } from './use-design.ts';

  const design = useDesign();
  const divider = design.components.divider;
  let { class: className = `py-[${divider.y}px]` }: { class?: string } = $props();
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">
  <tbody>
    <tr>
      <td class={className}>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">
          <tbody>
            <tr>
              <td class="border-t-[{divider.thickness}px] border-line text-[0px] leading-[0px]">&nbsp;</td>
            </tr>
          </tbody>
        </table>
      </td>
    </tr>
  </tbody>
</table>
