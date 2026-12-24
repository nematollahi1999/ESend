<!-- The data an app sends with each email, and example values for the preview. -->
<script lang="ts">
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

<h2>Data fields</h2>
<p class="hint">Apps send these with each email. The values here are only examples for the preview. A field the email uses cannot be deleted.</p>
{#if error}<p role="alert" class="error">{error}</p>{/if}

{#each fields as field (field.name)}
  <fieldset class="data-field">
    <legend>{field.name}</legend>
    <div class="field-head">
      <input aria-label={`Name of ${field.name}`} value={field.name} onchange={(event) => rename(field.name, event.currentTarget)} />
      <span class="badge">{KINDS[field.type]}</span>
      <button type="button" disabled={editor.used.has(field.name)} title={editor.used.has(field.name) ? 'The email uses this field.' : 'Delete'} aria-label={`Delete field ${field.name}`} onclick={() => removeField(field)}><Icon name="trash" size={14} /></button>
    </div>
    {#if field.type === 'boolean'}
      <label class="choice">
        <input type="checkbox" checked={getAt(editor.sample, field.name) === true} onchange={(event) => setValue(field.name, event.currentTarget.checked, '')} />
        True in the preview
      </label>
    {:else if field.type === 'list'}
      {#each items(field.name) as item, row (row)}
        <div class="list-row">
          {#each field.fields as column (column.name)}
            <input aria-label={`${field.name} row ${row + 1} ${column.name}`} placeholder={column.name} value={item[column.name] ?? ''} oninput={(event) => setCell(field.name, row, column.name, event.currentTarget.value)} />
          {/each}
          <button type="button" aria-label={`Remove row ${row + 1} of ${field.name}`} onclick={() => setValue(field.name, items(field.name).filter((_, i) => i !== row), '')}><Icon name="trash" size={14} /></button>
        </div>
      {/each}
      <button type="button" onclick={() => setValue(field.name, [...items(field.name), newItem(field.fields)], '')}>Add example row</button>
      <details>
        <summary>Fields of each row</summary>
        {#each field.fields as column (column.name)}
          <div class="field-head">
            <input aria-label={`Name of ${field.name} ${column.name}`} value={column.name} onchange={(event) => renameItemField(field, column.name, event.currentTarget)} />
            <span class="badge">{KINDS[column.type]}</span>
            <button type="button" disabled={editor.used.has(`${field.name}[].${column.name}`) || field.fields.length === 1} aria-label={`Delete ${column.name} from ${field.name}`} onclick={() => removeItemField(field, column.name)}><Icon name="trash" size={14} /></button>
          </div>
        {/each}
        <form class="field-head" onsubmit={(event) => (event.preventDefault(), addItemField(field, event.currentTarget))}>
          <input name="name" aria-label={`New field of ${field.name}`} placeholder="name" />
          <select name="type" aria-label="Type">
            <option value="text">Text</option>
            <option value="url">Link</option>
          </select>
          <button type="submit">Add</button>
        </form>
      </details>
    {:else}
      <input aria-label={`Example value of ${field.name}`} value={String(getAt(editor.sample, field.name) ?? '')} oninput={(event) => setValue(field.name, event.currentTarget.value)} />
    {/if}
  </fieldset>
{:else}
  <p>No fields yet.</p>
{/each}

<form class="new-field" onsubmit={add}>
  <h3>Add a field</h3>
  <label>Field name <input bind:value={name} required placeholder="order.number" /></label>
  <label>
    Type
    <select bind:value={type}>
      {#each Object.entries(KINDS) as [id, label] (id)}<option value={id}>{label}</option>{/each}
    </select>
  </label>
  <button type="submit" class="primary"><Icon name="plus" size={14} /> Add field</button>
</form>
