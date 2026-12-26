<!-- The brand name, in two colours when the design system asks for it. Not a block of its own. -->
<script lang="ts">
  import { useDesign } from './use-design.ts';

  const { brand } = useDesign();
  const accent = () => (brand.accent && brand.name.endsWith(brand.accent) ? brand.accent : '');
</script>

{#if accent()}<span class="text-name">{brand.name.slice(0, -accent().length)}</span><span class="text-brand">{accent()}</span>{:else}<span class="text-brand">{brand.name}</span>{/if}
