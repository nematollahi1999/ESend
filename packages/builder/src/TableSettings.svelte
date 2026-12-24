<!-- A table's columns, and, when its rows are typed by hand, what is in each cell. -->
<script lang="ts">
  import {
    capitalise,
    looksLikeToken,
    MAX_COLUMNS,
    MAX_ROWS,
    removeColumn,
    TONE_NAMES,
    type ItemField,
    type Props,
    type TableCell,
    type TableColumn,
    type Tone,
  } from '@mail/blocks/design/model';
  import Icon from './Icon.svelte';
  import LinkInput from './LinkInput.svelte';
  import RichInput from './RichInput.svelte';

  let {
    part,
    settings,
    itemFields,
    textFields,
    linkFields,
    onchange,
  }: {
    part: 'columns' | 'rows';
    settings: Props;
    /** Fields of each entry of the chosen list. */
    itemFields: ItemField[];
    textFields: string[];
    linkFields: string[];
    onchange: (changes: Partial<Props>, group?: string) => void;
  } = $props();

  const columns = $derived(settings.columns ?? []);
  const rows = $derived(settings.rows ?? []);
  const fromList = $derived(settings.source === 'list');
  const tones = Object.entries(TONE_NAMES) as [Tone, string][];
  const empty = (): TableCell => ({ value: [{ text: 'Value' }] });

  const setColumn = (i: number, change: Partial<TableColumn>, group = '') =>
    onchange({ columns: columns.map((column, j) => (j === i ? { ...column, ...change } : column)) }, group);

  function setCell(r: number, c: number, change: Partial<TableCell>, group = '') {
    const next = rows.map((row, i) => {
      if (i !== r) return row;
      const cells = Array.from({ length: columns.length }, (_, j) => row.cells[j] ?? { value: [] });
      cells[c] = { ...cells[c]!, ...change };
      // A style or link that was taken away is not saved as an empty setting.
      cells[c] = Object.fromEntries(Object.entries(cells[c]!).filter(([, value]) => value !== undefined)) as unknown as TableCell;
      return { cells };
    });
    onchange({ rows: next }, group);
  }

  function addColumn() {
    const field = fromList ? itemFields[0]!.name : undefined;
    onchange({
      columns: [...columns, field ? { field, label: capitalise(field) } : {}],
      ...(fromList ? {} : { rows: rows.map((row) => ({ cells: [...row.cells.slice(0, columns.length), empty()] })) }),
    });
  }
</script>

{#if part === 'columns'}
  <fieldset>
    <legend>Columns</legend>
    {#each columns as column, i (i)}
      <div class="repeat">
        <div class="field-head">
          <input
            aria-label={`Column ${i + 1} title`}
            placeholder={fromList ? 'Heading' : 'Heading (optional)'}
            value={column.label ?? ''}
            oninput={(event) => !looksLikeToken(event.currentTarget.value) && setColumn(i, { label: event.currentTarget.value }, `column ${i}`)}
          />
          <button type="button" aria-label={`Remove column ${i + 1}`} onclick={() => onchange(removeColumn(settings, i))}><Icon name="close" size={14} /></button>
        </div>
        <div class="column-row">
          {#if fromList}
            <select aria-label={`Column ${i + 1} field`} value={column.field ?? ''} onchange={(event) => setColumn(i, { field: event.currentTarget.value })}>
              {#each itemFields as field (field.name)}<option value={field.name}>{field.name}</option>{/each}
            </select>
          {/if}
          <select aria-label={`Column ${i + 1} alignment`} value={column.align ?? 'left'} onchange={(event) => setColumn(i, { align: event.currentTarget.value as TableColumn['align'] })}>
            <option value="left">Left</option>
            <option value="center">Centre</option>
            <option value="right">Right</option>
          </select>
          <select aria-label={`Column ${i + 1} style`} value={column.tone ?? 'normal'} onchange={(event) => setColumn(i, { tone: event.currentTarget.value as Tone })}>
            {#each tones as [tone, name] (tone)}<option value={tone}>{name}</option>{/each}
          </select>
        </div>
      </div>
    {/each}
    <button type="button" disabled={columns.length >= MAX_COLUMNS || (fromList && !itemFields.length)} onclick={addColumn}>
      <Icon name="plus" size={14} /> Add column
    </button>
  </fieldset>
{:else}
  <fieldset>
    <legend>Table rows</legend>
    {#each rows as row, r (r)}
      <div class="repeat">
        <div class="field-head">
          <span class="label">Row {r + 1}</span>
          <button type="button" aria-label={`Remove row ${r + 1}`} onclick={() => onchange({ rows: rows.filter((_, i) => i !== r) })}><Icon name="close" size={14} /></button>
        </div>
        {#each columns as column, c (c)}
          {const cell = $derived(row.cells[c])}
          {const where = $derived(`Row ${r + 1}, ${column.label || `column ${c + 1}`}`)}
          <RichInput label={where} value={cell?.value} fields={textFields} onchange={(value) => setCell(r, c, { value }, `cell ${r} ${c}`)} />
          <details class="more">
            <summary>Style and link <span class="visually-hidden">of {where}</span></summary>
            <label>
              {where} style
              <select value={cell?.tone ?? ''} onchange={(event) => setCell(r, c, { tone: (event.currentTarget.value || undefined) as Tone | undefined })}>
                <option value="">As the column</option>
                {#each tones as [tone, name] (tone)}<option value={tone}>{name}</option>{/each}
              </select>
            </label>
            <LinkInput label={`${where} link (optional)`} value={cell?.link} fields={linkFields} onchange={(link) => setCell(r, c, { link })} />
          </details>
        {/each}
      </div>
    {/each}
    <button type="button" disabled={rows.length >= MAX_ROWS} onclick={() => onchange({ rows: [...rows, { cells: columns.map(empty) }] })}>
      <Icon name="plus" size={14} /> Add row
    </button>
  </fieldset>
{/if}
