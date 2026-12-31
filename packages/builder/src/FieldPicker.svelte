<!-- The + button of an input, and the list it opens: search the template's fields and
     the ones the workspace's app can send, and choose one. -->
<script lang="ts">
  import { Input } from '$lib/components/ui/input/index.js';
  import type { DesignField } from '@mail/blocks/design/model';
  import type { MergeField } from '@mail/core/workspace';
  import { getContext, tick } from 'svelte';
  import type { Editor } from './editor.svelte.ts';
  import Icon from './Icon.svelte';

  let { label, types, onpick }: { label: string; types: DesignField['type'][]; onpick: (name: string) => void } = $props();

  const editor = getContext<Editor>('editor');
  const id = $props.id();

  interface Option {
    name: string;
    label: string;
    merge?: MergeField;
  }

  let open = $state(false);
  let query = $state('');
  let active = $state(0);
  let refused = $state('');
  let button: HTMLButtonElement;
  let popover: HTMLDivElement;
  let search = $state<HTMLInputElement | null>(null);

  // The template's own fields first. One the app also sends keeps the app's name for it.
  const groups = $derived.by(() => {
    if (!open) return [];
    const own = editor.design.fields
      .filter((field) => types.includes(field.type))
      .map((field) => {
        const known = editor.mergeField(field.name);
        return { name: field.name, label: known?.label ?? field.name, merge: known };
      });
    const all: { name: string; fields: Option[] }[] = [
      { name: 'In this template', fields: own },
      ...editor.offered(...types).map((group) => ({
        name: group.name,
        fields: group.fields.map((merge) => ({ name: merge.name, label: merge.label, merge })),
      })),
    ];
    const wanted = query.trim().toLowerCase();
    return all
      .map((group) => ({ name: group.name, fields: group.fields.filter((f) => `${f.name}\n${f.label}`.toLowerCase().includes(wanted)) }))
      .filter((group) => group.fields.length);
  });
  const options = $derived(groups.flatMap((group) => group.fields));
  const unconfirmed = $derived(options.some((option) => option.merge?.unconfirmed));

  /** Below the button, or above it when there is more room there. */
  function place() {
    const at = button.getBoundingClientRect();
    const below = innerHeight - at.bottom - 12;
    const above = at.top - 12;
    const down = below >= 320 || below >= above;
    const width = Math.min(300, innerWidth - 16);
    Object.assign(popover.style, {
      width: `${width}px`,
      left: `${Math.max(8, Math.min(at.right - width, innerWidth - width - 8))}px`,
      top: down ? `${at.bottom + 4}px` : 'auto',
      bottom: down ? 'auto' : `${innerHeight - at.top + 4}px`,
      maxHeight: `${Math.min(380, down ? below : above)}px`,
    });
  }

  function beforetoggle(event: Event) {
    if ((event as ToggleEvent).newState !== 'open') return;
    query = '';
    refused = '';
    active = 0;
    place();
  }

  async function toggled(event: Event) {
    open = (event as ToggleEvent).newState === 'open';
    if (!open) return;
    await tick();
    search?.focus();
  }

  // The list stays with its button while the panel behind it scrolls.
  $effect(() => {
    if (!open) return;
    addEventListener('scroll', place, true);
    addEventListener('resize', place);
    return () => {
      removeEventListener('scroll', place, true);
      removeEventListener('resize', place);
    };
  });

  function choose(option: Option) {
    const { name, merge } = option;
    const declared = editor.design.fields.some((field) => field.name === name);
    refused = merge && !declared ? (editor.refusal(merge) ?? '') : '';
    if (refused) return;
    // Closing first gives the focus back, so that the input can then take it.
    popover.hidePopover();
    editor.together(() => {
      if (merge && !declared) editor.declare(merge);
      onpick(name);
    });
  }

  async function move(event: KeyboardEvent) {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (options[active]) choose(options[active]!);
    } else if (step && options.length) {
      event.preventDefault();
      active = (active + step + options.length) % options.length;
      await tick();
      popover.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    }
  }
</script>

<button
  bind:this={button}
  type="button"
  class="add-field absolute top-1 right-1 grid size-7 cursor-pointer place-items-center rounded-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
  popovertarget={id}
  aria-label={`Add a field to ${label}`}
  title="Add a field"
>
  <Icon name="plus" size={16} />
</button>
<div
  bind:this={popover}
  {id}
  popover="auto"
  class="picker fixed inset-auto m-0 overflow-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-lg"
  role="dialog"
  aria-label={`Fields for ${label}`}
  onbeforetoggle={beforetoggle}
  ontoggle={toggled}
  onfocusout={(event) => event.relatedTarget && !popover.contains(event.relatedTarget as Node) && popover.hidePopover()}
>
  {#if open}
    <Input
      bind:ref={search}
      bind:value={query}
      class="shrink-0"
      role="combobox"
      aria-label="Search fields"
      aria-expanded="true"
      aria-controls={`${id}-list`}
      aria-activedescendant={options[active] ? `${id}-${active}` : undefined}
      autocomplete="off"
      placeholder="Search, such as due date"
      oninput={() => ((active = 0), (refused = ''))}
      onkeydown={move}
    />
    {#if refused}<p role="alert" class="px-2 pt-2 text-xs text-destructive">{refused}</p>{/if}
    <div class="options mt-1 min-h-0 flex-1 overflow-auto" id={`${id}-list`} role="listbox" aria-label="Fields">
      {#each groups as group, g (group.name)}
        {const first = $derived(groups.slice(0, g).reduce((sum, one) => sum + one.fields.length, 0))}
        <div role="group" aria-label={group.name}>
          <p class="px-2 pt-2.5 pb-1 text-xs font-medium text-muted-foreground" aria-hidden="true">{group.name}</p>
          {#each group.fields as option, i (option.name)}
            <button
              type="button"
              role="option"
              id={`${id}-${first + i}`}
              tabindex="-1"
              aria-selected={first + i === active}
              class="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-sm px-2 py-1.5 text-left hover:bg-muted aria-selected:bg-muted"
              title={[option.merge?.source, option.merge?.note].filter(Boolean).join('. ')}
              onclick={() => choose(option)}
            >
              <span class="col-start-1 text-sm">{option.label}</span>
              {#if option.label !== option.name}<code class="col-start-1 font-mono text-xs wrap-anywhere text-muted-foreground">{option.name}</code>{/if}
              {#if option.merge?.unconfirmed}
                <span class="col-start-2 row-span-2 row-start-1 grid size-4 place-items-center rounded-full bg-warning-soft text-[0.625rem] font-bold text-warning" aria-hidden="true">?</span><span class="sr-only">not confirmed</span>
              {/if}
            </button>
          {/each}
        </div>
      {/each}
    </div>
    {#if !options.length}
      <p class="px-2 py-3 text-xs text-muted-foreground">{query ? `No field matches “${query}”.` : 'No fields yet. Add one under Data fields.'}</p>
    {/if}
    {#if unconfirmed}
      <p class="shrink-0 border-t px-2 pt-2 text-xs text-muted-foreground"><span class="mr-1 inline-grid size-4 place-items-center rounded-full bg-warning-soft text-[0.625rem] font-bold text-warning" aria-hidden="true">?</span> Not confirmed: check it in your app before you send.</p>
    {/if}
  {/if}
</div>
