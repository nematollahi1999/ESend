<script lang="ts">
  import Image from './Image.svelte';
  import Section from './Section.svelte';
  import { useTheme } from './theme.ts';

  let { title }: { title?: string } = $props();

  const theme = useTheme();
</script>

<Section class="border-b border-line px-6 py-5 sm:px-8">
  {#if theme.logo}
    <Image src={theme.logo.src} alt={theme.logo.alt} width={theme.logo.width} />
  {:else}
    <p class="m-0 font-sans text-xl leading-7 font-bold text-brand">{title ?? theme.brandName}</p>
  {/if}
</Section>
