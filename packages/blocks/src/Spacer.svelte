<script lang="ts">
  import { useDesign } from './use-design.ts';

  const design = useDesign();
  let { height = design.spacing.scale.s }: { height?: number } = $props();
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">
  <tbody>
    <tr>
      <td {height} style="height: {height}px; font-size: {height}px; line-height: {height}px;">&nbsp;</td>
    </tr>
  </tbody>
</table>
