<!-- One or two colours, and every other worked out from them. -->
<script lang="ts">
  import { contrast, paletteFrom } from '@mail/core/palette';
  import type { Draft } from './draft.svelte.ts';

  let {
    draft,
    immediate = false,
  }: {
    draft: Draft;
    /** In the wizard a pick takes effect. On the design page a button does, as it replaces every colour. */
    immediate?: boolean;
  } = $props();

  const HEX = /^#[0-9a-f]{6}$/i;
  const colors = $derived(draft.system.colors);
  let brand = $derived(draft.system.colors.brand);
  let second = $derived(draft.system.colors.badge);
  // svelte-ignore state_referenced_locally
  let two = $state(draft.system.colors.badge !== draft.system.colors.brand);

  function work() {
    if (!HEX.test(brand) || (two && !HEX.test(second))) return;
    draft.system = { ...draft.system, colors: paletteFrom(brand, two ? second : brand) };
  }
  function pick(which: 'brand' | 'second', raw: string) {
    const value = /^[0-9a-f]{6}$/i.test(raw.trim()) ? `#${raw.trim()}` : raw.trim();
    if (which === 'brand') brand = value;
    else second = value;
    if (immediate) work();
  }

  const readable = $derived(HEX.test(colors.brand) && HEX.test(colors.onBrand) ? contrast(colors.onBrand, colors.brand) : 21);
  const SWATCHES = [
    ['brand', 'Brand'],
    ['badge', 'Label'],
    ['cardEdge', 'Card edge'],
    ['tint', 'Tint'],
    ['page', 'Page'],
    ['ink', 'Headings'],
    ['copy', 'Text'],
  ] as const;
</script>

{#snippet picker(which: 'brand' | 'second', label: string, value: string)}
  <div class="control">
    <label class="control-label" for={`pick-${which}`}>{label}</label>
    <span class="color-row big">
      <input type="color" aria-label={`${label}, colour picker`} value={HEX.test(value) ? value.toLowerCase() : '#000000'} oninput={(event) => pick(which, event.currentTarget.value)} />
      <input id={`pick-${which}`} class="hex" {value} maxlength="7" spellcheck="false" aria-invalid={HEX.test(value) ? undefined : true} onchange={(event) => pick(which, event.currentTarget.value)} />
    </span>
    {#if !HEX.test(value)}<p class="error" role="alert">A colour is six hex digits, such as #2bab89.</p>{/if}
  </div>
{/snippet}

<div class="card-block">
  {@render picker('brand', 'Your brand colour', brand)}
  <label class="choice">
    <input type="checkbox" checked={two} onchange={(event) => ((two = event.currentTarget.checked), immediate && work())} />
    Use a second colour for the label at the top
  </label>
  {#if two}{@render picker('second', 'Second colour', second)}{/if}
  {#if !immediate}
    <button type="button" onclick={work}>Work out all colours from these</button>
    <p class="hint">This replaces every colour below.</p>
  {/if}
  <ul class="swatches" aria-label="Colours in use">
    {#each SWATCHES as [key, label] (key)}
      <li><i style:background={colors[key]}></i><span>{label}</span></li>
    {/each}
  </ul>
  {#if readable < 4.5}
    <p class="warn">Words on this brand colour may be hard to read (contrast {readable.toFixed(1)}:1, 4.5:1 is comfortable). A darker colour helps.</p>
  {/if}
</div>
