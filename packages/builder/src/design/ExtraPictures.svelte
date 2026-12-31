<!-- Two optional pictures of the header: one behind it, one under it. -->
<script lang="ts">
  import { Input } from '$lib/components/ui/input/index.js';
  import type { Draft } from './draft.svelte.ts';
  import FieldError from './FieldError.svelte';
  import PictureField from './PictureField.svelte';

  let { draft }: { draft: Draft } = $props();

  const brand = $derived(draft.system.brand);
  const used = (ref: string) => JSON.stringify(brand).includes(ref);

  const PICTURES = [
    {
      key: 'backdrop',
      label: 'Picture behind the header',
      start: { width: 700, offsetY: 0 },
      sizes: [['width', 'Width (px)', 100, 4000], ['offsetY', 'Moved up or down (px)', -4000, 4000]],
    },
    {
      key: 'divider',
      label: 'Line picture under the header',
      start: { width: 600, height: 4 },
      sizes: [['width', 'Width (px)', 8, 900], ['height', 'Height (px)', 1, 100]],
    },
  ] as const;
</script>

{#each PICTURES as picture (picture.key)}
  {const current = $derived(brand[picture.key] as Record<string, unknown> | undefined)}
  <div class="flex min-w-0 flex-col gap-4 rounded-lg border bg-muted/30 p-3">
    <PictureField
      workspace={draft.workspace}
      bases={draft.imageBases}
      label={picture.label}
      value={current?.src as string | undefined}
      {used}
      path={`brand.${picture.key}.src`}
      error={draft.problems.get(`brand.${picture.key}.src`)}
      onchange={(src) => (!src ? draft.set(`brand.${picture.key}`, undefined) : current ? draft.set(`brand.${picture.key}.src`, src) : draft.set(`brand.${picture.key}`, { src, ...picture.start }))}
    />
    {#if current}
      <div class="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] items-start gap-3">
        {#each picture.sizes as [key, label, min, max] (key)}
          {const error = $derived(draft.problems.get(`brand.${picture.key}.${key}`) ?? '')}
          <label class="flex min-w-0 flex-col gap-1.5" data-path={`brand.${picture.key}.${key}`}>
            <span class="text-sm font-medium">{label}</span>
            <Input type="number" {min} {max} class="bg-background tabular-nums" value={current[key] as number} aria-invalid={error ? true : undefined} onchange={(event) => event.currentTarget.value !== '' && draft.set(`brand.${picture.key}.${key}`, event.currentTarget.valueAsNumber)} />
            {#if error}<FieldError message={error} />{/if}
          </label>
        {/each}
      </div>
    {/if}
  </div>
{/each}
