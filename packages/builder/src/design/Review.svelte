<!-- The last step: what was chosen, with a way back to each part. -->
<script lang="ts">
  import { resolveImage } from '@mail/core/images';
  import { PRESETS } from '@mail/core/presets';
  import type { Snippet } from 'svelte';
  import type { Draft } from './draft.svelte.ts';
  import { matches } from './values.ts';

  let { draft }: { draft: Draft } = $props();

  const brand = $derived(draft.system.brand);
  const preset = (kind: keyof typeof PRESETS) =>
    Object.values(PRESETS[kind].options).find((option) => matches(draft.system, option.changes))?.label ?? 'Your own';
  const logos = $derived([brand.logo, ...(brand.logos ?? [])].filter((logo) => !!logo?.src));
  const social = $derived(brand.footer?.social ?? []);
  const lines = $derived(brand.footer?.lines.filter((line) => line.trim()) ?? []);
  const to = (step: string) => `#/${draft.workspace}/~setup/${step}`;
</script>

{#snippet change(step: string, what: string)}
  <a class="rounded-sm text-sm font-medium text-link underline-offset-4 hover:underline" href={to(step)}>Change<span class="sr-only"> {what}</span></a>
{/snippet}

{#snippet row(title: string, step: string, what: string, content: Snippet)}
  <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3.5 sm:grid-cols-[5rem_minmax(0,1fr)_auto]">
    <dt class="text-xs font-medium text-muted-foreground max-sm:col-span-2">{title}</dt>
    <dd class="min-w-0 text-sm wrap-anywhere">{@render content()}</dd>
    <dd>{@render change(step, what)}</dd>
  </div>
{/snippet}

{#snippet logosNow()}
  {#if logos.length}
    <span class="flex flex-wrap items-center gap-2">{#each logos as logo, i (i)}<span class="picture-box h-12 w-16"><img src={resolveImage(logo!.src, draft.imageBases)} alt={logo!.alt || brand.name} /></span>{/each}</span>
  {:else}None: the brand name is written{/if}
{/snippet}
{#snippet coloursNow()}
  <span class="flex flex-wrap items-center gap-1.5">
    {#each ['brand', 'badge', 'page', 'ink'] as const as key (key)}<i class="block size-6 rounded-full border border-foreground/15" style:background={draft.system.colors[key]} title={`${key}: ${draft.system.colors[key]}`}></i>{/each}
    <code class="ml-1 text-xs text-muted-foreground">{draft.system.colors.brand}</code>
  </span>
{/snippet}
{#snippet fontsNow()}{preset('fonts')}: {draft.system.fonts.heading[0]} headings, {draft.system.fonts.body[0]} text{/snippet}
{#snippet cornersNow()}{preset('shape')}{/snippet}
{#snippet spacingNow()}{preset('density')}{/snippet}
{#snippet linksNow()}{social.length ? social.map((link) => link.label || link.url).join(', ') : 'None'}{/snippet}
{#snippet footerNow()}{brand.name}{#each lines as line, i (i)}<br />{line}{/each}{/snippet}

<dl class="summary divide-y rounded-xl border bg-card shadow-xs">
  {@render row('Logos', 'logos', 'logos', logosNow)}
  {@render row('Colours', 'colours', 'colours', coloursNow)}
  {@render row('Fonts', 'fonts', 'fonts', fontsNow)}
  {@render row('Corners', 'shape', 'corners', cornersNow)}
  {@render row('Spacing', 'shape', 'spacing', spacingNow)}
  {@render row('Links', 'footer', 'links', linksNow)}
  {@render row('Footer', 'footer', 'footer', footerNow)}
</dl>
