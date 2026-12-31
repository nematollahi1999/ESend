<!-- Saved styles of single blocks, such as a second kind of button. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as NativeSelect from '$lib/components/ui/native-select/index.js';
  import SwatchBook from '@lucide/svelte/icons/swatch-book';
  import { untrack } from 'svelte';
  import { BLOCKS, builtInStyles, STYLABLE, type BlockName } from '@mail/blocks/design/model';
  import type { SavedStyle } from '@mail/core/variants';
  import Icon from '../Icon.svelte';
  import Control from './Control.svelte';
  import type { Draft } from './draft.svelte.ts';
  import Empty from './Empty.svelte';
  import { focusFirst } from './focus.ts';
  import Panel from './Panel.svelte';
  import { designValues } from './paths.ts';
  import { stylePaths, styleWith, type Setup } from './styles.ts';
  import { getIn, slugOf } from './values.ts';

  let { draft, onfocus }: { draft: Draft; onfocus: (focus?: { block: BlockName; name: string }) => void } = $props();

  const id = $props.id();
  let section: HTMLElement;
  let block = $state<BlockName>('Button');
  let base = $state('');
  let label = $state('');
  /** Which style is open, as "<block> <name>". */
  let open = $state('');

  const bases = $derived(builtInStyles(block));
  const key = (style: SavedStyle) => `${style.block} ${style.name}`;
  const index = $derived(draft.variants.findIndex((style) => key(style) === open));
  const current = $derived(draft.variants[index]);
  // What the workspace shows decides which values have anything to change.
  const setup = $derived<Setup>({
    social: (getIn(current?.style, 'components.social.style') ?? draft.system.components.social.style) as Setup['social'],
    mark: !draft.system.brand.logo ? 'name' : draft.system.brand.lockup === 'logo' ? 'logo' : 'both',
  });
  const fields = $derived(
    current
      ? stylePaths(current.block as BlockName, current.base ?? builtInStyles(current.block as BlockName)[0]?.value, setup).map(
          (path) => designValues().find((info) => info.path === path)!,
        )
      : [],
  );

  // A wrong value in a style that is closed opens it, so that it can be gone to.
  $effect(() => {
    const wanted = draft.wanted;
    if (!wanted) return;
    untrack(() => {
      const at = /^variants\.(\d+)/.exec(wanted.path ?? [...draft.problems.keys()].find((path) => path.startsWith('variants.')) ?? '');
      const style = at && draft.variants[Number(at[1])];
      if (style) open = key(style);
    });
  });

  $effect(() => {
    onfocus(current ? { block: current.block as BlockName, name: current.name } : undefined);
    return () => onfocus(undefined);
  });

  const write = (next: SavedStyle) => (draft.variants = draft.variants.map((style, i) => (i === index ? next : style)));
  const set = (path: string, value: unknown) => write({ ...current!, style: styleWith(current!.style ?? {}, path, value) });

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (!label.trim()) return;
    const taken = [...bases.map((style) => style.value), ...draft.variants.filter((style) => style.block === block).map((style) => style.name)];
    const made: SavedStyle = {
      block,
      name: slugOf(label, taken, 'style'),
      label: label.trim().slice(0, 60),
      ...(bases.length ? { base: base || bases[0]!.value } : {}),
      style: {},
    };
    draft.variants = [...draft.variants, made];
    open = key(made);
    label = '';
    await focusFirst(section, '.style-editor input');
  }

  async function remove(at: number) {
    const style = draft.variants[at]!;
    if (!confirm(`Delete the style ${style.label}? Emails that use it will ask for another.`)) return;
    draft.variants = draft.variants.filter((_, i) => i !== at);
    await focusFirst(section, `[data-style="${Math.min(at, draft.variants.length - 1)}"] button`, '#style-block');
  }

  const errorOf = (path: string) =>
    [...draft.problems].find(([at]) => at === `variants.${index}.style.${path}` || at.startsWith(`variants.${index}.style.${path}.`))?.[1] ?? '';
  const startOf = (style: SavedStyle) => builtInStyles(style.block as BlockName).find((item) => item.value === style.base)?.label;
</script>

<div class="flex min-w-0 flex-col gap-4" bind:this={section}>
  <p class="text-sm text-muted-foreground">A saved style is a second look for one block, such as a square button. Choose it in the email editor under the block’s Style.</p>

  {#if draft.variants.length}
    <ul class="flex min-w-0 flex-col gap-2" aria-label="Saved styles">
      {#each draft.variants as style, i (key(style))}
        <li class={['flex min-w-0 items-center gap-2 rounded-xl border bg-card p-2.5 shadow-xs', i === index && 'border-foreground/40 bg-primary/10']} data-style={i}>
          <span class="grid size-9 shrink-0 place-items-center rounded-md bg-muted"><Icon name={style.block as BlockName} size={16} /></span>
          <span class="flex min-w-0 flex-1 flex-col">
            <strong class="truncate text-sm font-semibold">{style.label}</strong>
            <span class="truncate text-xs text-muted-foreground">{BLOCKS[style.block as BlockName]?.label}{startOf(style) ? `, from ${startOf(style)}` : ''}</span>
          </span>
          <Button variant="outline" size="sm" aria-pressed={i === index} onclick={() => (open = i === index ? '' : key(style))}>{i === index ? 'Close' : 'Edit'}<span class="sr-only"> {style.label}</span></Button>
          <Button variant="ghost" size="icon-sm" class="hover:bg-destructive-soft hover:text-destructive" aria-label={`Delete the style ${style.label}`} title="Delete" onclick={() => remove(i)}><Icon name="trash" size={14} /></Button>
        </li>
      {/each}
    </ul>
  {:else}
    <Empty text="No saved styles yet.">
      {#snippet icon()}<SwatchBook aria-hidden="true" />{/snippet}
    </Empty>
  {/if}

  {#if current}
    <Panel class="style-editor border-foreground/25" data-path={`variants.${index}`}>
      <div class="flex min-w-0 flex-col gap-1.5" data-path={`variants.${index}.label`}>
        <Label for={`${id}-name`}>Name of this style</Label>
        <Input id={`${id}-name`} class="bg-background" value={current.label} maxlength={60} onchange={(event) => event.currentTarget.value.trim() && write({ ...current, label: event.currentTarget.value.trim() })} />
      </div>
      <p class="text-xs text-muted-foreground">A value you leave alone follows the workspace’s design system.</p>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(min(8.5rem,100%),1fr))] items-start gap-x-3 gap-y-4">
        {#each fields as info (info.path)}
          {const own = $derived(getIn(current.style, info.path))}
          <!-- The words for text sizes name their part already. -->
          {const label = $derived(info.group === 'type' ? info.label : `${info.section}: ${info.label}`)}
          <div class={['override flex min-w-0 flex-col items-start gap-1 *:w-full', own !== undefined && 'changed', info.kind === 'shadow' && 'col-span-full']} data-path={`variants.${index}.style.${info.path}`}>
            <Control
              info={{ ...info, label }}
              value={own ?? getIn(draft.system, info.path)}
              error={errorOf(info.path)}
              onchange={(value) => set(info.path, value)}
            />
            {#if own !== undefined}
              <Button variant="link" size="xs" class="h-auto justify-start px-0 text-left whitespace-normal" onclick={() => set(info.path, undefined)}>Use the workspace’s value<span class="sr-only"> for {label}</span></Button>
            {/if}
          </div>
        {/each}
      </div>
    </Panel>
  {/if}

  <form class="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs" onsubmit={create}>
    <h3 class="text-sm font-semibold">New style</h3>
    <div class="flex min-w-0 flex-col gap-1.5">
      <Label for="style-block">Block</Label>
      <NativeSelect.Root id="style-block" class="w-full" bind:value={block} onchange={() => (base = '')}>
        {#each STYLABLE as name (name)}<NativeSelect.Option value={name}>{BLOCKS[name].label}</NativeSelect.Option>{/each}
      </NativeSelect.Root>
    </div>
    {#if bases.length}
      <div class="flex min-w-0 flex-col gap-1.5">
        <Label for="style-base">Start from</Label>
        <NativeSelect.Root id="style-base" class="w-full" bind:value={() => base || bases[0]!.value, (value) => (base = value as string)}>
          {#each bases as style (style.value)}<NativeSelect.Option value={style.value}>{style.label}</NativeSelect.Option>{/each}
        </NativeSelect.Root>
      </div>
    {/if}
    <div class="flex min-w-0 flex-col gap-1.5">
      <Label for={`${id}-new`}>Name</Label>
      <Input id={`${id}-new`} class="bg-background" bind:value={label} maxlength={60} placeholder="Square button" required />
    </div>
    <Button type="submit" variant="outline" class="self-start"><Icon name="plus" size={14} /> Create style</Button>
  </form>
</div>
