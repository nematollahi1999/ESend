<!-- The social links as a block of their own, in the card. -->
<script lang="ts">
  import SocialLinks from './SocialLinks.svelte';
  import { useDesign } from './use-design.ts';

  let { align = 'center' }: { align?: 'left' | 'center' | 'right' } = $props();

  const design = useDesign();
  const room = design.spacing.gap.block;
  const links = design.brand.footer?.social ?? [];
  // A line as tall as a picture adds no room of its own.
  const tall = design.components.footer.icon;
</script>

{#if links.length}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full">
    <tbody>
      <tr>
        <td {align} class="pb-[{room}px] font-sans leading-[{tall}px]"><SocialLinks /></td>
      </tr>
    </tbody>
  </table>
{/if}
