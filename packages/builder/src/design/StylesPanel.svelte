<!-- Saved styles of single blocks, such as a second kind of button. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { BLOCKS, builtInStyles, STYLABLE, type BlockName } from '@mail/blocks/design/model';
  import type { SavedStyle } from '@mail/core/variants';
  import Icon from '../Icon.svelte';
  import Control from './Control.svelte';
  import type { Draft } from './draft.svelte.ts';
  import { focusFirst } from './focus.ts';
  import { designValues } from './paths.ts';
  import { stylePaths, styleWith, type Setup } from './styles.ts';
  import { getIn, slugOf } from './values.ts';

  let { draft, onfocus }: { draft: Draft; onfocus: (focus?: { block: BlockName; name: string }) => void } = $props();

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

<div bind:this={section}>
  <p class="hint">A saved style is a second look for one block, such as a square button. Choose it in the email editor under the block’s Style.</p>

  {#if draft.variants.length}
    <ul class="rows-list" aria-label="Saved styles">
      {#each draft.variants as style, i (key(style))}
        <li class={{ chosen: i === index }} data-style={i}>
          <span class="block-icon"><Icon name={style.block as BlockName} size={16} /></span>
          <span class="row-words">
            <strong>{style.label}</strong>
            <span class="hint">{BLOCKS[style.block as BlockName]?.label}{startOf(style) ? `, from ${startOf(style)}` : ''}</span>
          </span>
          <button type="button" aria-pressed={i === index} onclick={() => (open = i === index ? '' : key(style))}>{i === index ? 'Close' : 'Edit'}<span class="visually-hidden"> {style.label}</span></button>
          <button type="button" class="icon-only ghost" aria-label={`Delete the style ${style.label}`} title="Delete" onclick={() => remove(i)}><Icon name="trash" size={14} /></button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty-note">No saved styles yet.</p>
  {/if}

  {#if current}
    <div class="style-editor card-block" data-path={`variants.${index}`}>
      <label class="control" data-path={`variants.${index}.label`}>
        <span class="control-label">Name of this style</span>
        <input value={current.label} maxlength="60" onchange={(event) => event.currentTarget.value.trim() && write({ ...current, label: event.currentTarget.value.trim() })} />
      </label>
      <p class="hint">A value you leave alone follows the workspace’s design system.</p>
      <div class="controls">
        {#each fields as info (info.path)}
          {const own = $derived(getIn(current.style, info.path))}
          <!-- The words for text sizes name their part already. -->
          {const label = $derived(info.group === 'type' ? info.label : `${info.section}: ${info.label}`)}
          <div class={['override', own !== undefined && 'changed']} data-path={`variants.${index}.style.${info.path}`}>
            <Control
              info={{ ...info, label }}
              value={own ?? getIn(draft.system, info.path)}
              error={errorOf(info.path)}
              onchange={(value) => set(info.path, value)}
            />
            {#if own !== undefined}
              <button type="button" class="link" onclick={() => set(info.path, undefined)}>Use the workspace’s value<span class="visually-hidden"> for {label}</span></button>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  {/if}

  <form class="card-block" onsubmit={create}>
    <h3 class="sub">New style</h3>
    <div class="control">
      <label class="control-label" for="style-block">Block</label>
      <select id="style-block" bind:value={block} onchange={() => (base = '')}>
        {#each STYLABLE as name (name)}<option value={name}>{BLOCKS[name].label}</option>{/each}
      </select>
    </div>
    {#if bases.length}
      <div class="control">
        <label class="control-label" for="style-base">Start from</label>
        <select id="style-base" bind:value={() => base || bases[0]!.value, (value) => (base = value)}>
          {#each bases as style (style.value)}<option value={style.value}>{style.label}</option>{/each}
        </select>
      </div>
    {/if}
    <label class="control">
      <span class="control-label">Name</span>
      <input bind:value={label} maxlength="60" placeholder="Square button" required />
    </label>
    <button type="submit" class="primary"><Icon name="plus" size={14} /> Create style</button>
  </form>
</div>
