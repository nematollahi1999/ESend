<!-- Social links, how they are drawn, and the words at the foot of an email. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as NativeSelect from '$lib/components/ui/native-select/index.js';
  import { Textarea } from '$lib/components/ui/textarea/index.js';
  import { ICONS, resolveImage } from '@mail/core/images';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Icon from '../Icon.svelte';
  import type { Draft } from './draft.svelte.ts';
  import Empty from './Empty.svelte';
  import FieldError from './FieldError.svelte';
  import { focusFirst } from './focus.ts';
  import Panel from './Panel.svelte';
  import PictureField from './PictureField.svelte';
  import TextField from './TextField.svelte';
  import { moved } from './values.ts';

  let { draft }: { draft: Draft } = $props();

  const NAMES: Record<(typeof ICONS)[number], string> = {
    website: 'Website',
    email: 'Email',
    x: 'X',
    linkedin: 'LinkedIn',
    youtube: 'YouTube',
    instagram: 'Instagram',
    facebook: 'Facebook',
    github: 'GitHub',
  };
  const STYLES = [
    ['icons', 'Pictures'],
    ['filled', 'Filled buttons'],
    ['outline', 'Outlined buttons'],
  ] as const;

  const footer = $derived(draft.system.brand.footer);
  const links = $derived(footer?.social ?? []);
  const style = $derived(draft.system.components.social.style);
  let section: HTMLElement;
  let announced = $state('');
  /** Which rows have "My own picture" chosen but nothing uploaded yet. */
  let own = $state<Record<number, boolean>>({});

  const write = (social = links, lines = footer?.lines ?? []) => draft.set('brand.footer', { lines, social });
  const change = (i: number, key: 'label' | 'url' | 'icon', value: string | undefined) => {
    if (value === undefined) draft.set(`brand.footer.social.${i}.${key}`, undefined);
    else draft.set(`brand.footer.social.${i}.${key}`, value);
  };
  const called = (i: number) => links[i]?.label || `link ${i + 1}`;

  async function add(icon?: (typeof ICONS)[number]) {
    if (links.length >= 8) return;
    write([...links, { label: icon ? NAMES[icon] : '', ...(icon ? { icon: `icon:${icon}` } : {}), url: '' }]);
    await focusFirst(section, `[data-link="${links.length - 1}"] input[type="url"]`);
  }

  async function move(i: number, by: -1 | 1, action: 'up' | 'down') {
    own = {};
    write(moved(links, i, by));
    announced = `${called(i + by)} is now number ${i + by + 1} of ${links.length}.`;
    await focusFirst(section, `[data-link="${i + by}"] [data-action="${action}"]`, `[data-link="${i + by}"] [data-action]:not(:disabled)`);
  }

  async function remove(i: number) {
    announced = `${called(i)} removed.`;
    own = {};
    write(links.filter((_, j) => j !== i));
    await focusFirst(section, `[data-link="${Math.min(i, links.length - 1)}"] [data-action="remove"]`, '[data-add]');
  }

  const chosen = (i: number, icon?: string) => (own[i] || icon?.startsWith('asset:') || icon?.startsWith('https:') ? 'own' : (icon ?? ''));
  function pickKind(i: number, value: string) {
    own = { ...own, [i]: value === 'own' };
    change(i, 'icon', value === 'own' || !value ? undefined : value);
  }
</script>

<div class="flex min-w-0 flex-col gap-4" bind:this={section}>
  <Panel title="Social links">
    <p class="sr-only" aria-live="polite">{announced}</p>
    {#if links.length}
      <ol class="flex min-w-0 flex-col gap-3" aria-label="Social links">
        {#each links as link, i (i)}
          <li class="flex min-w-0 flex-col gap-4 rounded-lg border bg-muted/30 p-3" data-link={i}>
            <div class="flex min-w-0 items-center gap-2">
              <span class="picture-box small">
                {#if link.icon}<img src={resolveImage(link.icon, draft.imageBases)} alt="" />{:else}<Icon name="link" />{/if}
              </span>
              <strong class="min-w-0 flex-1 truncate text-sm font-semibold">{called(i)}</strong>
              <span class="flex shrink-0">
                <Button variant="ghost" size="icon-sm" data-action="up" aria-label={`Move ${called(i)} up`} title="Move up" disabled={i === 0} onclick={() => move(i, -1, 'up')}><Icon name="up" size={14} /></Button>
                <Button variant="ghost" size="icon-sm" data-action="down" aria-label={`Move ${called(i)} down`} title="Move down" disabled={i === links.length - 1} onclick={() => move(i, 1, 'down')}><Icon name="down" size={14} /></Button>
                <Button variant="ghost" size="icon-sm" class="hover:bg-destructive-soft hover:text-destructive" data-action="remove" aria-label={`Remove ${called(i)}`} title="Remove" onclick={() => remove(i)}><Icon name="trash" size={14} /></Button>
              </span>
            </div>
            <TextField label={`Address of link ${i + 1}`} type="url" value={link.url} placeholder="https://" path={`brand.footer.social.${i}.url`} error={draft.problems.get(`brand.footer.social.${i}.url`)} onchange={(value) => change(i, 'url', value.trim())} />
            <div class="grid grid-cols-[repeat(auto-fit,minmax(min(10rem,100%),1fr))] items-start gap-3">
              <TextField label={`Name of link ${i + 1}`} value={link.label} path={`brand.footer.social.${i}.label`} error={draft.problems.get(`brand.footer.social.${i}.label`)} onchange={(value) => change(i, 'label', value)} />
              <div class="flex min-w-0 flex-col gap-1.5" data-path={`brand.footer.social.${i}.icon`}>
                <Label class="leading-snug" for={`link-picture-${i}`}>Picture of link {i + 1}</Label>
                <NativeSelect.Root id={`link-picture-${i}`} class="w-full" value={chosen(i, link.icon)} onchange={(event) => pickKind(i, event.currentTarget.value)}>
                  <NativeSelect.Option value="">No picture</NativeSelect.Option>
                  <NativeSelect.OptGroup label="Built-in">
                    {#each ICONS as icon (icon)}<NativeSelect.Option value={`icon:${icon}`}>{NAMES[icon]}</NativeSelect.Option>{/each}
                  </NativeSelect.OptGroup>
                  <NativeSelect.Option value="own">My own picture</NativeSelect.Option>
                </NativeSelect.Root>
              </div>
            </div>
            {#if chosen(i, link.icon) === 'own'}
              <PictureField
                workspace={draft.workspace}
                bases={draft.imageBases}
                label={`Own picture of link ${i + 1}`}
                value={link.icon}
                path={`brand.footer.social.${i}.icon`}
                error={draft.problems.get(`brand.footer.social.${i}.icon`)}
                onchange={(src) => change(i, 'icon', src)}
              />
            {/if}
          </li>
        {/each}
      </ol>
    {:else}
      <Empty text="No social links yet.">
        {#snippet icon()}<Share2 aria-hidden="true" />{/snippet}
      </Empty>
    {/if}
    {#if links.length < 8}
      <fieldset class="min-w-0">
        <legend class="mb-2 text-sm font-medium">Add a link</legend>
        <div class="flex flex-wrap gap-2">
          {#each ICONS as icon (icon)}
            <Button variant="outline" size="sm" data-add onclick={() => add(icon)}><Icon name="plus" size={12} /> {NAMES[icon]}</Button>
          {/each}
          <Button variant="outline" size="sm" data-add onclick={() => add()}><Icon name="plus" size={12} /> Other</Button>
        </div>
      </fieldset>
    {:else}
      <p class="text-xs text-muted-foreground">Eight links is the most.</p>
    {/if}

    <fieldset class="min-w-0 border-t pt-4">
      <legend class="float-left mb-2 w-full text-sm font-medium">How the links look</legend>
      <div class="clear-both flex flex-wrap gap-2">
        {#each STYLES as [value, label] (value)}
          <label class="flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm has-checked:border-foreground">
            <input type="radio" class="size-4 shrink-0 accent-foreground" name="social-style" checked={style === value} onchange={() => draft.set('components.social.style', value)} /> {label}
          </label>
        {/each}
      </div>
      <p class="mt-2 text-xs text-muted-foreground">{style === 'icons' ? 'A link without a picture shows its name.' : 'Buttons show each link’s name.'}</p>
    </fieldset>
  </Panel>

  <Panel title="Footer">
    <div class="flex min-w-0 flex-col gap-1.5" data-path="brand.footer.lines">
      <Label class="leading-snug" for="footer-lines">Lines under the brand name, one per line</Label>
      <Textarea
        id="footer-lines"
        class="resize-y bg-background"
        rows={3}
        placeholder="1 High Street, Leeds&#10;You get this because you have an account."
        value={(footer?.lines ?? []).join('\n')}
        aria-invalid={[...draft.problems.keys()].some((at) => at.startsWith('brand.footer.lines')) ? true : undefined}
        oninput={(event) => write(links, event.currentTarget.value.split('\n'))}
      />
    </div>
    {#each [...draft.problems].filter(([at]) => at.startsWith('brand.footer.lines')) as [at, message] (at)}
      <FieldError message={`Footer lines: ${message}`} />
    {/each}
  </Panel>
</div>
