<!-- The main logo, further logos a header can show instead, and whether the name stands beside it. -->
<script lang="ts">
  import Icon from '../Icon.svelte';
  import type { Image } from '../design-api.ts';
  import type { Draft } from './draft.svelte.ts';
  import { focusFirst } from './focus.ts';
  import PictureField from './PictureField.svelte';
  import TextField from './TextField.svelte';
  import { slugOf } from './values.ts';

  let { draft }: { draft: Draft } = $props();

  const brand = $derived(draft.system.brand);
  const logos = $derived(brand.logos ?? []);
  let name = $state('');
  let section: HTMLElement;

  const used = (ref: string) => JSON.stringify(brand).includes(ref);
  /** A logo starts no wider than fits a header on a phone, beside the name. */
  const widthFor = (image?: Image) => Math.max(8, Math.min(image?.width ?? 140, 140));

  function picture(at: string, current: { src?: string } | undefined, src?: string, image?: Image) {
    if (current) draft.set(`${at}.src`, src);
    else if (src) draft.set(at, { src, width: widthFor(image), alt: '' });
  }

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (!name.trim() || logos.length >= 5) return;
    const made = slugOf(name, logos.map((logo) => logo.name));
    draft.set('brand.logos', [...logos, { name: made, width: 140, alt: '' }]);
    name = '';
    await focusFirst(section, `[data-logo="${made}"] button`);
  }

  async function remove(index: number) {
    draft.set('brand.logos', logos.filter((_, i) => i !== index));
    await focusFirst(section, `[data-logo="${logos[index]?.name ?? logos.at(-1)?.name}"] button`, '#new-logo');
  }
</script>

{#snippet size(at: string, width: number | undefined, label: string)}
  {const error = $derived(draft.problems.get(`${at}.width`) ?? '')}
  <div class="control" data-path={`${at}.width`}>
    <label class="control-label" for={`width-${at}`}>{label} width (px)</label>
    <span class="range-row">
      <input type="range" min="8" max="400" value={width} aria-label={`${label} width slider`} oninput={(event) => draft.set(`${at}.width`, event.currentTarget.valueAsNumber)} />
      <input
        id={`width-${at}`}
        type="number"
        min="8"
        max="400"
        value={width}
        aria-invalid={error ? true : undefined}
        onchange={(event) => event.currentTarget.value !== '' && draft.set(`${at}.width`, event.currentTarget.valueAsNumber)}
      />
    </span>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
  </div>
{/snippet}

<div bind:this={section}>
  <div class="card-block">
    <PictureField
      workspace={draft.workspace}
      bases={draft.imageBases}
      label="Main logo"
      value={brand.logo?.src}
      {used}
      path="brand.logo.src"
      error={draft.problems.get('brand.logo.src')}
      onchange={(src, image) => (src ? picture('brand.logo', brand.logo, src, image) : draft.set('brand.logo', undefined))}
    />
    {#if brand.logo}
      {@render size('brand.logo', brand.logo.width, 'Main logo')}
      <TextField
        label="Words for people who cannot see the logo"
        value={brand.logo.alt}
        hint="Left empty, the brand name is used."
        path="brand.logo.alt"
        error={draft.problems.get('brand.logo.alt')}
        onchange={(value) => draft.set('brand.logo.alt', value)}
      />
    {/if}
  </div>

  <fieldset class="segments" disabled={!brand.logo && !logos.length}>
    <legend>At the top of an email</legend>
    <label class="choice"><input type="radio" name="lockup" checked={brand.lockup !== 'logo'} onchange={() => draft.set('brand.lockup', 'logo-and-name')} /> Logo and brand name</label>
    <label class="choice"><input type="radio" name="lockup" checked={brand.lockup === 'logo'} onchange={() => draft.set('brand.lockup', 'logo')} /> Logo only</label>
  </fieldset>

  <h3 class="sub">Further logos</h3>
  <p class="hint">Such as a white one, or a small mark. A header block can show any of these instead of the main logo.</p>
  {#each logos as logo, i (logo.name)}
    <div class="card-block" data-logo={logo.name}>
      <div class="card-block-head">
        <strong>{logo.name}</strong>
        <button type="button" class="ghost" onclick={() => remove(i)}><Icon name="trash" size={14} /> Remove<span class="visually-hidden"> the logo {logo.name}</span></button>
      </div>
      <PictureField
        workspace={draft.workspace}
        bases={draft.imageBases}
        label={`Logo ${logo.name}`}
        value={logo.src}
        {used}
        path={`brand.logos.${i}.src`}
        error={draft.problems.get(`brand.logos.${i}.src`)}
        onchange={(src, image) => (src && !logo.src ? (draft.set(`brand.logos.${i}.src`, src), draft.set(`brand.logos.${i}.width`, widthFor(image))) : draft.set(`brand.logos.${i}.src`, src))}
      />
      {@render size(`brand.logos.${i}`, logo.width, `Logo ${logo.name}`)}
      <TextField label={`Words for ${logo.name}`} value={logo.alt} path={`brand.logos.${i}.alt`} error={draft.problems.get(`brand.logos.${i}.alt`)} onchange={(value) => draft.set(`brand.logos.${i}.alt`, value)} />
    </div>
  {/each}
  {#if logos.length < 5}
    <form class="inline-form" onsubmit={add}>
      <label for="new-logo" class="control-label">Name of another logo</label>
      <span class="inline-row">
        <input id="new-logo" bind:value={name} placeholder="white" maxlength="40" />
        <button type="submit" disabled={!name.trim()}><Icon name="plus" size={14} /> Add logo</button>
      </span>
    </form>
  {/if}
</div>
