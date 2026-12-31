<!-- One or two colours, and every other worked out from them. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import { contrast, paletteFrom } from '@mail/core/palette';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import ColorField from './ColorField.svelte';
  import type { Draft } from './draft.svelte.ts';
  import FieldError from './FieldError.svelte';
  import Panel from './Panel.svelte';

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
  <div class="flex min-w-0 flex-col gap-1.5">
    <Label for={`pick-${which}`}>{label}</Label>
    <ColorField id={`pick-${which}`} {label} {value} invalid={HEX.test(value) ? undefined : true} onpick={(hex) => pick(which, hex)} ontyped={(text) => pick(which, text)} />
    {#if !HEX.test(value)}<FieldError message="A colour is six hex digits, such as #2bab89." />{/if}
  </div>
{/snippet}

<Panel>
  {@render picker('brand', 'Your brand colour', brand)}
  <label class="flex items-start gap-2 text-sm">
    <input type="checkbox" class="mt-0.5 size-4 shrink-0 accent-foreground" checked={two} onchange={(event) => ((two = event.currentTarget.checked), immediate && work())} />
    Use a second colour for the label at the top
  </label>
  {#if two}{@render picker('second', 'Second colour', second)}{/if}
  {#if !immediate}
    <div class="flex flex-col items-start gap-1.5">
      <Button variant="outline" class="h-auto min-h-9 py-1.5 text-left whitespace-normal" onclick={work}>Work out all colours from these</Button>
      <p class="text-xs text-muted-foreground">This replaces every colour below.</p>
    </div>
  {/if}
  <ul class="grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] gap-3 border-t pt-4" aria-label="Colours in use">
    {#each SWATCHES as [key, label] (key)}
      <li class="flex flex-col items-center gap-1.5 text-center text-xs text-muted-foreground">
        <i class="block size-9 rounded-full border border-foreground/15" style:background={colors[key]}></i><span>{label}</span>
      </li>
    {/each}
  </ul>
  {#if readable < 4.5}
    <p class="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">
      <TriangleAlert class="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>Words on this brand colour may be hard to read (contrast {readable.toFixed(1)}:1, 4.5:1 is comfortable). A darker colour helps.</span>
    </p>
  {/if}
</Panel>
