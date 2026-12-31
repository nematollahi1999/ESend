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

<label class="flex w-fit items-center gap-2 text-sm font-medium">
  <input type="checkbox" class="size-4 shrink-0 accent-foreground" checked={!!band} onchange={(event) => turn(event.currentTarget.checked)} /> Colour behind the header
</label>
<p class="-mt-2 text-xs text-muted-foreground">Shades from the first colour to the second. Classic Outlook shows the first one only. Check that your logo can be seen on it.</p>
{#if band}
  <div class="grid grid-cols-[repeat(auto-fill,minmax(min(8.5rem,100%),1fr))] items-start gap-x-3 gap-y-4">
    {#each COLOURS as [key, label] (key)}
      <Control info={info(key, label)} value={band[key]} error={draft.problems.get(`brand.banner.${key}`)} onchange={(value) => draft.set(`brand.banner.${key}`, value)} />
    {/each}
  </div>
{/if}
