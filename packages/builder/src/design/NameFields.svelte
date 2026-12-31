<!-- What the brand is called and where its name leads. -->
<script lang="ts">
  import type { Draft } from './draft.svelte.ts';
  import Panel from './Panel.svelte';
  import TextField from './TextField.svelte';

  let { draft, accent = false }: { draft: Draft; accent?: boolean } = $props();

  const brand = $derived(draft.system.brand);
</script>

<Panel title="Name and address">
  <TextField
    label="Brand name"
    value={brand.name}
    maxlength={100}
    hint="Shown at the top and in the footer of every email."
    error={draft.problems.get('brand.name')}
    path="brand.name"
    onchange={(value) => draft.set('brand.name', value)}
  />
  {#if accent}
    <TextField
      label="End of the name to write in the brand colour"
      value={brand.accent}
      hint={brand.accent && !brand.name.endsWith(brand.accent)
        ? 'The name does not end with this, so it has no effect.'
        : 'Such as "Cloud" in "OperaCloud". Left empty, the whole name is in the brand colour.'}
      error={draft.problems.get('brand.accent')}
      path="brand.accent"
      onchange={(value) => draft.set('brand.accent', value || undefined)}
    />
  {/if}
  <TextField
    label="Home address"
    type="url"
    value={brand.homeUrl}
    placeholder="https://"
    hint="Where the logo and name lead when clicked."
    error={draft.problems.get('brand.homeUrl')}
    path="brand.homeUrl"
    onchange={(value) => draft.set('brand.homeUrl', value.trim() || undefined)}
  />
</Panel>
