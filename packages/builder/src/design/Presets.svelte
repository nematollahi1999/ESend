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

<fieldset class="presets">
  <legend>{group.label}</legend>
  {#each Object.entries(group.options) as [id, preset] (id)}
    <label class="preset">
      <span class="preset-picture" aria-hidden="true">
        {#if kind === 'shape'}
          <i class="corner" style:border-radius={`${radius(preset)}px`}></i>
        {:else if kind === 'density'}
          <span class="bars" style:gap={`${room(preset)}px`}><i></i><i></i><i></i></span>
        {:else}
          <span class="sample" style:font-family={family(preset)}>Ag</span>
        {/if}
      </span>
      <span class="preset-words">
        <input type="radio" name={`preset-${kind}`} checked={matches(draft.system, preset.changes)} onchange={() => draft.apply(preset.changes)} />
        <span><strong>{preset.label}</strong><span class="hint">{preset.about}</span></span>
      </span>
    </label>
  {/each}
</fieldset>
