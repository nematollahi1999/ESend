<!-- The + button of an input, and the list it opens: search the template's fields and
     the ones the workspace's app can send, and choose one. -->
<script lang="ts">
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
  let search = $state<HTMLInputElement>();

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

<button bind:this={button} type="button" class="add-field" popovertarget={id} aria-label={`Add a field to ${label}`} title="Add a field">
  <Icon name="plus" size={14} />
</button>
<div
  bind:this={popover}
  {id}
  popover="auto"
  class="picker"
  role="dialog"
  aria-label={`Fields for ${label}`}
  onbeforetoggle={beforetoggle}
  ontoggle={toggled}
  onfocusout={(event) => event.relatedTarget && !popover.contains(event.relatedTarget as Node) && popover.hidePopover()}
>
  {#if open}
    <input
      bind:this={search}
      bind:value={query}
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
    {#if refused}<p role="alert" class="error">{refused}</p>{/if}
    <div class="options" id={`${id}-list`} role="listbox" aria-label="Fields">
      {#each groups as group, g (group.name)}
        {const first = $derived(groups.slice(0, g).reduce((sum, one) => sum + one.fields.length, 0))}
        <div role="group" aria-label={group.name}>
          <p class="hint" aria-hidden="true">{group.name}</p>
          {#each group.fields as option, i (option.name)}
            <button
              type="button"
              role="option"
              id={`${id}-${first + i}`}
              tabindex="-1"
              aria-selected={first + i === active}
              title={[option.merge?.source, option.merge?.note].filter(Boolean).join('. ')}
              onclick={() => choose(option)}
            >
              <span class="option-label">{option.label}</span>
              {#if option.label !== option.name}<code>{option.name}</code>{/if}
              {#if option.merge?.unconfirmed}<span class="unsure" aria-hidden="true">?</span><span class="visually-hidden">not confirmed</span>{/if}
            </button>
          {/each}
        </div>
      {/each}
    </div>
    {#if !options.length}
      <p class="hint">{query ? `No field matches “${query}”.` : 'No fields yet. Add one under Data fields.'}</p>
    {/if}
    {#if unconfirmed}<p class="hint legend"><span class="unsure" aria-hidden="true">?</span> Not confirmed: check it in your app before you send.</p>{/if}
  {/if}
</div>
