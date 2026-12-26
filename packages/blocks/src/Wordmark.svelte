<!-- The brand name, in two colours when the design system asks for it. Not a block of its own. -->
<script lang="ts">
  import { useDesign } from './use-design.ts';

  // `color` writes the whole name in it, such as on a band of colour.
  let { color }: { color?: string } = $props();

  const { brand } = useDesign();
  const accent = () => (brand.accent && brand.name.endsWith(brand.accent) ? brand.accent : '');
</script>

{#if color}<span style="color: {color};">{brand.name}</span>{:else if accent()}<span class="text-name">{brand.name.slice(0, -accent().length)}</span><span class="text-brand">{accent()}</span>{:else}<span class="text-brand">{brand.name}</span>{/if}
