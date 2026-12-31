<!-- The data an app sends with each email, and example values for the preview. -->
<script lang="ts">
  import { Badge } from '$lib/components/ui/badge/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as NativeSelect from '$lib/components/ui/native-select/index.js';
  import {
    designSchema,
    isFieldName,
    renameField,
    type DesignField,
    type ItemField,
  } from '@mail/blocks/design/model';
  import type { Editor } from './editor.svelte.ts';
  import Icon from './Icon.svelte';
  import { example, getAt, newItem, setAt, type Item } from './sample.ts';

  let { editor }: { editor: Editor } = $props();

  const uid = $props.id();
  const KINDS = { text: 'Text', url: 'Link', boolean: 'True/false', list: 'List' };
  let name = $state('');
  let type = $state<DesignField['type']>('text');
  let error = $state('');

  const fields = $derived(editor.design.fields);
  const items = (list: string) => (getAt(editor.sample, list) ?? []) as Item[];

  /** The reason these fields cannot be used, or nothing. */
  function refusal(next: DesignField[], typed: string): string {
    if (!isFieldName(typed)) return 'A field name uses letters, digits, underscores and dots, such as order.number.';
    try {
      designSchema(next);
      return '';
    } catch (problem) {
      return (problem as Error).message;
    }
  }

  const setFields = (next: DesignField[], sample = editor.sample) =>
    editor.change({ design: { ...editor.design, fields: next }, sample });

  function add(event: SubmitEvent) {
    event.preventDefault();
    const field: DesignField = type === 'list' ? { name, type, fields: [{ name: 'name', type: 'text' }] } : { name, type };
    const next = [...fields, field];
    error = refusal(next, name);
    if (error) return;
    setFields(next, setAt(editor.sample, name, example(field)));
    name = '';
  }

  function rename(from: string, input: HTMLInputElement) {
    const to = input.value.trim();
    if (to === from) return;
    error = refusal(fields.map((f) => (f.name === from ? { ...f, name: to } : f)), to);
    if (error) return void (input.value = from);
    const value = getAt(editor.sample, from);
    editor.change({
      design: renameField(editor.design, from, to),
      sample: setAt(setAt(editor.sample, from, undefined), to, value),
    });
  }

  function removeField(field: DesignField) {
    setFields(fields.filter((f) => f.name !== field.name), setAt(editor.sample, field.name, undefined));
  }

  // Fields of a list item.
  const itemName = (input: string) => /^[A-Za-z_]\w*$/.test(input) && isFieldName(input);
  const withItems = (list: string, next: ItemField[]) =>
    fields.map((f) => (f.name === list && f.type === 'list' ? { ...f, fields: next } : f));

  function addItemField(list: DesignField & { type: 'list' }, form: HTMLFormElement) {
    const input = form.elements.namedItem('name') as HTMLInputElement;
    const kind = (form.elements.namedItem('type') as HTMLSelectElement).value as ItemField['type'];
    const field: ItemField = { name: input.value.trim(), type: kind };
    if (!itemName(field.name) || list.fields.some((f) => f.name === field.name)) {
      error = 'Use a new name of letters, digits and underscores.';
      return;
    }
    error = '';
    const rows = items(list.name).map((row) => ({ ...newItem([field]), ...row }));
    setFields(withItems(list.name, [...list.fields, field]), setAt(editor.sample, list.name, rows));
    input.value = '';
  }

  function renameItemField(list: DesignField & { type: 'list' }, from: string, input: HTMLInputElement) {
    const to = input.value.trim();
    if (to === from) return;
    if (!itemName(to) || list.fields.some((f) => f.name === to)) {
      error = 'Use a new name of letters, digits and underscores.';
      return void (input.value = from);
    }
    error = '';
    const rows = items(list.name).map(({ [from]: value = '', ...rest }) => ({ ...rest, [to]: value }));
    editor.change({
      design: renameField(editor.design, `${list.name}[].${from}`, `${list.name}[].${to}`),
      sample: setAt(editor.sample, list.name, rows),
    });
  }

  function removeItemField(list: DesignField & { type: 'list' }, gone: string) {
    const rows = items(list.name).map(({ [gone]: _, ...rest }) => rest);
    setFields(withItems(list.name, list.fields.filter((f) => f.name !== gone)), setAt(editor.sample, list.name, rows));
  }

  const setValue = (field: string, value: unknown, group = `sample ${field}`) =>
    editor.change({ sample: setAt(editor.sample, field, value) }, group);

  const setCell = (list: string, row: number, key: string, value: string) =>
    setValue(list, items(list).map((item, i) => (i === row ? { ...item, [key]: value } : item)), `sample ${list} ${row} ${key}`);
</script>

<div class="grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
  <div>
    <h2 class="text-sm font-semibold">Data fields</h2>
    <p class="mt-1 text-xs text-muted-foreground">Apps send these with each email. The values here are only examples for the preview. A field the email uses cannot be deleted.</p>
  </div>
  {#if error}<p role="alert" class="rounded-lg bg-destructive-soft px-3 py-2.5 text-sm text-destructive">{error}</p>{/if}

  {#each fields as field (field.name)}
    <fieldset class="min-w-0 rounded-lg border bg-muted/30 px-2.5 pt-1 pb-2.5">
      <legend class="flex max-w-full items-center gap-2 px-1 text-sm font-semibold">
        <span class="min-w-0 wrap-anywhere">{field.name}</span> <Badge variant="outline" class="bg-background text-muted-foreground">{KINDS[field.type]}</Badge>
      </legend>
      <div class="grid grid-cols-[minmax(0,1fr)] gap-2">
        <div class="grid gap-1">
          <span class="text-xs text-muted-foreground" aria-hidden="true">Name</span>
          <div class="flex items-center gap-1">
            <Input class="bg-background" aria-label={`Name of ${field.name}`} value={field.name} onchange={(event) => rename(field.name, event.currentTarget)} />
            <Button variant="ghost" size="icon" class="shrink-0 text-muted-foreground disabled:pointer-events-auto" disabled={editor.used.has(field.name)} title={editor.used.has(field.name) ? 'The email uses this field.' : 'Delete'} aria-label={`Delete field ${field.name}`} onclick={() => removeField(field)}><Icon name="trash" /></Button>
          </div>
        </div>
        {#if field.type === 'boolean'}
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" class="size-4 accent-foreground" checked={getAt(editor.sample, field.name) === true} onchange={(event) => setValue(field.name, event.currentTarget.checked, '')} />
            True in the preview
          </label>
        {:else if field.type === 'list'}
          {#if items(field.name).length}<span class="-mb-1 text-xs text-muted-foreground" aria-hidden="true">Example rows</span>{/if}
          {#each items(field.name) as item, row (row)}
            <div class="flex items-center gap-1">
              <div class="flex min-w-0 flex-1 flex-wrap gap-1">
                {#each field.fields as column (column.name)}
                  <Input class="h-8 min-w-20 flex-1 bg-background" aria-label={`${field.name} row ${row + 1} ${column.name}`} placeholder={column.name} value={item[column.name] ?? ''} oninput={(event) => setCell(field.name, row, column.name, event.currentTarget.value)} />
                {/each}
              </div>
              <Button variant="ghost" size="icon-sm" class="shrink-0 text-muted-foreground" aria-label={`Remove row ${row + 1} of ${field.name}`} onclick={() => setValue(field.name, items(field.name).filter((_, i) => i !== row), '')}><Icon name="trash" /></Button>
            </div>
          {/each}
          <Button variant="outline" size="sm" class="justify-self-start" onclick={() => setValue(field.name, [...items(field.name), newItem(field.fields)], '')}><Icon name="plus" /> Add example row</Button>
          <details class="min-w-0">
            <summary class="w-fit cursor-pointer rounded-sm text-xs font-medium text-muted-foreground hover:text-foreground">Fields of each row</summary>
            <div class="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2 border-l-2 pl-2.5">
              {#each field.fields as column (column.name)}
                <div class="flex items-center gap-1.5">
                  <Input class="h-8 bg-background" aria-label={`Name of ${field.name} ${column.name}`} value={column.name} onchange={(event) => renameItemField(field, column.name, event.currentTarget)} />
                  <Badge variant="outline" class="bg-background text-muted-foreground">{KINDS[column.type]}</Badge>
                  <Button variant="ghost" size="icon-sm" class="shrink-0 text-muted-foreground" disabled={editor.used.has(`${field.name}[].${column.name}`) || field.fields.length === 1} aria-label={`Delete ${column.name} from ${field.name}`} onclick={() => removeItemField(field, column.name)}><Icon name="trash" /></Button>
                </div>
              {/each}
              <form class="flex flex-wrap items-center gap-1.5" onsubmit={(event) => (event.preventDefault(), addItemField(field, event.currentTarget))}>
                <Input name="name" class="h-8 min-w-20 flex-1 bg-background" aria-label={`New field of ${field.name}`} placeholder="name" />
                <NativeSelect.Root size="sm" name="type" class="bg-background" aria-label="Type">
                  <NativeSelect.Option value="text">Text</NativeSelect.Option>
                  <NativeSelect.Option value="url">Link</NativeSelect.Option>
                </NativeSelect.Root>
                <Button type="submit" variant="outline" size="sm">Add</Button>
              </form>
            </div>
          </details>
        {:else}
          <div class="grid gap-1">
            <span class="text-xs text-muted-foreground" aria-hidden="true">Example</span>
            <Input class="bg-background" aria-label={`Example value of ${field.name}`} value={String(getAt(editor.sample, field.name) ?? '')} oninput={(event) => setValue(field.name, event.currentTarget.value)} />
          </div>
        {/if}
      </div>
    </fieldset>
  {:else}
    <p class="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">No fields yet.</p>
  {/each}

  <form class="grid gap-3 border-t pt-4" onsubmit={add}>
    <h3 class="text-sm font-semibold">Add a field</h3>
    <div class="grid gap-2">
      <Label for={`${uid}-name`}>Field name</Label>
      <Input id={`${uid}-name`} bind:value={name} required placeholder="order.number" />
    </div>
    <div class="grid gap-2">
      <Label for={`${uid}-type`}>Type</Label>
      <NativeSelect.Root id={`${uid}-type`} class="w-full" bind:value={type}>
        {#each Object.entries(KINDS) as [id, label] (id)}<NativeSelect.Option value={id}>{label}</NativeSelect.Option>{/each}
      </NativeSelect.Root>
    </div>
    <Button type="submit" variant="outline"><Icon name="plus" /> Add field</Button>
  </form>
</div>
