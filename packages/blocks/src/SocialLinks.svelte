<!-- The social links of the design system, drawn in its style. Used by the footer and by
     the Social block, so that both look the same. -->
<script lang="ts">
  import { useDesign } from './use-design.ts';

  const design = useDesign();
  const links = design.brand.footer?.social ?? [];
  const style = design.components.social;
  const picture = design.components.footer.icon;
  const size = design.type.footer.size;
  const line = design.shape.border.button;
  const around = Math.round(style.gap / 2);
  // Only sideways, so that the line stays as tall as the pictures.
  const picturePlace = ['inline-block align-middle text-muted', around > 0 && `mx-[${around}px]`];
  const paint = style.style === 'filled' ? 'bg-brand text-on-brand' : `border-[${line}px] border-brand text-brand`;
  const button = [`inline-block m-[${around}px] rounded-[${style.radius}px] px-[${style.x}px] py-[${style.y}px] text-[${size}px] leading-[${size}px] no-underline`, paint];
</script>

{#each links as link (link.url)}{#if style.style !== 'icons'}<a href={link.url} class={button}>{link.label}</a>{:else if link.icon}<a href={link.url} class={picturePlace}><img src={link.icon} alt={link.label} width={picture} class="border-0" style="width: {picture}px;" /></a>{:else}<a href={link.url} class="inline-block align-middle m-[{around}px] text-muted text-[{size}px]">{link.label}</a>{/if}{' '}{/each}
