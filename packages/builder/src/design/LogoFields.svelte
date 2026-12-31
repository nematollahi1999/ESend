<!-- The main logo, further logos a header can show instead, and whether the name stands beside it. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import Icon from '../Icon.svelte';
  import type { Image } from '../design-api.ts';
  import type { Draft } from './draft.svelte.ts';
  import FieldError from './FieldError.svelte';
  import { focusFirst } from './focus.ts';
  import Panel from './Panel.svelte';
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
  <div class="flex min-w-0 flex-col gap-1.5" data-path={`${at}.width`}>
    <Label class="leading-snug" for={`width-${at}`}>{label} width (px)</Label>
    <span class="flex items-center gap-3">
      <input type="range" class="min-w-0 flex-1 accent-foreground" min="8" max="400" value={width} aria-label={`${label} width slider`} oninput={(event) => draft.set(`${at}.width`, event.currentTarget.valueAsNumber)} />
      <Input
        id={`width-${at}`}
        type="number"
        min="8"
        max="400"
        class="w-20 shrink-0 bg-background tabular-nums"
        value={width}
        aria-invalid={error ? true : undefined}
        onchange={(event) => event.currentTarget.value !== '' && draft.set(`${at}.width`, event.currentTarget.valueAsNumber)}
      />
    </span>
    {#if error}<FieldError message={error} />{/if}
  </div>
{/snippet}

{#snippet lockup(value: 'logo' | 'logo-and-name', checked: boolean, label: string)}
  <label class="flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm has-checked:border-foreground has-disabled:cursor-default">
    <input type="radio" class="size-4 shrink-0 accent-foreground" name="lockup" {checked} onchange={() => draft.set('brand.lockup', value)} /> {label}
  </label>
{/snippet}

<div class="flex min-w-0 flex-col gap-4" bind:this={section}>
  <Panel>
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
    <fieldset class="min-w-0 border-t pt-4 disabled:opacity-50" disabled={!brand.logo && !logos.length}>
      <legend class="float-left mb-2 w-full text-sm font-medium">At the top of an email</legend>
      <div class="clear-both flex flex-wrap gap-2">
        {@render lockup('logo-and-name', brand.lockup !== 'logo', 'Logo and brand name')}
        {@render lockup('logo', brand.lockup === 'logo', 'Logo only')}
      </div>
    </fieldset>
  </Panel>

  <Panel title="Further logos" about="Such as a white one, or a small mark. A header block can show any of these instead of the main logo.">
    {#each logos as logo, i (logo.name)}
      <div class="flex min-w-0 flex-col gap-4 rounded-lg border bg-muted/30 p-3" data-logo={logo.name}>
        <div class="flex min-w-0 items-center gap-2">
          <strong class="min-w-0 flex-1 truncate text-sm font-semibold">{logo.name}</strong>
          <Button variant="ghost" size="sm" class="text-muted-foreground hover:bg-destructive-soft hover:text-destructive" onclick={() => remove(i)}>
            <Icon name="trash" size={14} /> Remove<span class="sr-only"> the logo {logo.name}</span>
          </Button>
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
      <form class="flex flex-col gap-1.5" onsubmit={add}>
        <Label for="new-logo">Name of another logo</Label>
        <span class="flex flex-wrap gap-2">
          <Input id="new-logo" class="min-w-32 flex-1 bg-background" bind:value={name} placeholder="white" maxlength={40} />
          <Button type="submit" variant="outline" disabled={!name.trim()}><Icon name="plus" size={14} /> Add logo</Button>
        </span>
      </form>
    {/if}
  </Panel>
</div>
