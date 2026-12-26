<!-- The band of colour behind the header of every email. -->
<script lang="ts">
  import type { DesignFieldInfo } from '@mail/core/design-fields';
  import Control from './Control.svelte';
  import type { Draft } from './draft.svelte.ts';

  let { draft }: { draft: Draft } = $props();

  const band = $derived(draft.system.brand.banner);

  const COLOURS = [
    ['from', 'First colour'],
    ['to', 'Second colour'],
    ['words', 'Words on the band'],
  ] as const;
  const info = (key: string, label: string): DesignFieldInfo => ({ path: `brand.banner.${key}`, group: 'colors', section: 'Header band', label, kind: 'color' });

  // It starts from the workspace's own colours.
  function turn(on: boolean) {
    const { ink, brand } = draft.system.colors;
    draft.set('brand.banner', on ? { from: ink, to: brand, words: '#ffffff' } : undefined);
  }
</script>

<div class="card-block">
  <label class="choice"><input type="checkbox" checked={!!band} onchange={(event) => turn(event.currentTarget.checked)} /> Colour behind the header</label>
  <p class="hint">Shades from the first colour to the second. Classic Outlook shows the first one only. Check that your logo can be seen on it.</p>
  {#if band}
    {#each COLOURS as [key, label] (key)}
      <Control info={info(key, label)} value={band[key]} error={draft.problems.get(`brand.banner.${key}`)} onchange={(value) => draft.set(`brand.banner.${key}`, value)} />
    {/each}
  {/if}
</div>
