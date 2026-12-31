<!-- Ready-made choices, such as corners. Choosing one sets its values; each can be adjusted after. -->
<script lang="ts">
  import { fontStack, type FontName } from '@mail/core/design-system';
  import { PRESETS, type Preset } from '@mail/core/presets';
  import type { Draft } from './draft.svelte.ts';
  import { matches } from './values.ts';

  let { draft, kind }: { draft: Draft; kind: keyof typeof PRESETS } = $props();

  const group = $derived(PRESETS[kind]);
  const radius = (preset: Preset) => Math.min(14, preset.changes.shape?.radius?.button ?? 0);
  const room = (preset: Preset) => Math.round((preset.changes.spacing?.gap?.paragraph ?? 0) / 8);
  const family = (preset: Preset) => fontStack((preset.changes.fonts?.heading ?? []) as FontName[]);
</script>

<fieldset class="min-w-0">
  <legend class="mb-2.5 font-heading text-sm font-semibold">{group.label}</legend>
  <div class="grid grid-cols-[repeat(auto-fill,minmax(min(9.5rem,100%),1fr))] gap-3">
    {#each Object.entries(group.options) as [id, preset] (id)}
      <label class="flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-[border-color,box-shadow] hover:border-ring/60 has-checked:border-foreground has-checked:ring-1 has-checked:ring-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
        <span class="grid h-16 place-items-center border-b bg-muted/60" aria-hidden="true">
          {#if kind === 'shape'}
            <i class="block h-7 w-17 bg-primary" style:border-radius={`${radius(preset)}px`}></i>
          {:else if kind === 'density'}
            <span class="flex w-3/5 flex-col" style:gap={`${room(preset)}px`}>
              <i class="block h-1.5 w-3/5 rounded-full bg-primary"></i><i class="block h-1.5 rounded-full bg-foreground/15"></i><i class="block h-1.5 rounded-full bg-foreground/15"></i>
            </span>
          {:else}
            <span class="text-3xl" style:font-family={family(preset)}>Ag</span>
          {/if}
        </span>
        <span class="flex items-start gap-2.5 p-3">
          <input type="radio" class="mt-0.5 size-4 shrink-0 accent-foreground" name={`preset-${kind}`} checked={matches(draft.system, preset.changes)} onchange={() => draft.apply(preset.changes)} />
          <span class="grid min-w-0 gap-0.5">
            <strong class="text-sm font-semibold">{preset.label}</strong>
            <span class="text-xs text-muted-foreground">{preset.about}</span>
          </span>
        </span>
      </label>
    {/each}
  </div>
</fieldset>
