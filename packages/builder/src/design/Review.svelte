<!-- The last step: what was chosen, with a way back to each part. -->
<script lang="ts">
  import { resolveImage } from '@mail/core/images';
  import { PRESETS } from '@mail/core/presets';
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
  <a href={to(step)}>Change<span class="visually-hidden"> {what}</span></a>
{/snippet}

<dl class="summary">
  <div>
    <dt>Logos</dt>
    <dd>
      {#if logos.length}
        <span class="summary-logos">{#each logos as logo, i (i)}<span class="picture-box"><img src={resolveImage(logo!.src, draft.imageBases)} alt={logo!.alt || brand.name} /></span>{/each}</span>
      {:else}None: the brand name is written{/if}
    </dd>
    <dd>{@render change('logos', 'logos')}</dd>
  </div>
  <div>
    <dt>Colours</dt>
    <dd>
      <span class="summary-colors">
        {#each ['brand', 'badge', 'page', 'ink'] as const as key (key)}<i style:background={draft.system.colors[key]} title={`${key}: ${draft.system.colors[key]}`}></i>{/each}
        <code>{draft.system.colors.brand}</code>
      </span>
    </dd>
    <dd>{@render change('colours', 'colours')}</dd>
  </div>
  <div>
    <dt>Fonts</dt>
    <dd>{preset('fonts')}: {draft.system.fonts.heading[0]} headings, {draft.system.fonts.body[0]} text</dd>
    <dd>{@render change('fonts', 'fonts')}</dd>
  </div>
  <div>
    <dt>Corners</dt>
    <dd>{preset('shape')}</dd>
    <dd>{@render change('shape', 'corners')}</dd>
  </div>
  <div>
    <dt>Spacing</dt>
    <dd>{preset('density')}</dd>
    <dd>{@render change('shape', 'spacing')}</dd>
  </div>
  <div>
    <dt>Links</dt>
    <dd>{social.length ? social.map((link) => link.label || link.url).join(', ') : 'None'}</dd>
    <dd>{@render change('footer', 'links')}</dd>
  </div>
  <div>
    <dt>Footer</dt>
    <dd>{brand.name}{#each lines as line, i (i)}<br />{line}{/each}</dd>
    <dd>{@render change('footer', 'footer')}</dd>
  </div>
</dl>
