<!-- A table's columns, and, when its rows are typed by hand, what is in each cell. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as NativeSelect from '$lib/components/ui/native-select/index.js';
  import {
    capitalise,
    MAX_COLUMNS,
    MAX_ROWS,
    piecesOf,
    removeColumn,
    spelled,
    TONE_NAMES,
    wordsOf,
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
    onchange,
  }: {
    part: 'columns' | 'rows';
    settings: Props;
    /** Fields of each entry of the chosen list. */
    itemFields: ItemField[];
    onchange: (changes: Partial<Props>, group?: string) => void;
  } = $props();

  const uid = $props.id();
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
  <fieldset class="min-w-0">
    <legend class="mb-2 text-sm font-medium">Columns</legend>
    <div class="grid grid-cols-[minmax(0,1fr)] gap-3">
      {#each columns as column, i (i)}
        <div class="grid min-w-0 gap-2 rounded-lg border bg-muted/30 p-2.5">
          <div class="flex items-start gap-1">
            <div class="min-w-0 flex-1">
              <RichInput
                bare
                label={`Column ${i + 1} title`}
                placeholder={fromList ? 'Heading' : 'Heading (optional)'}
                value={piecesOf(column.label)}
                onchange={(next) => setColumn(i, { label: wordsOf(next) }, `column ${i}`)}
              />
            </div>
            <Button variant="ghost" size="icon" class="shrink-0 text-muted-foreground" aria-label={`Remove column ${i + 1}`} onclick={() => onchange(removeColumn(settings, i))}><Icon name="close" /></Button>
          </div>
          <div class="grid grid-cols-2 gap-2">
            {#if fromList}
              <NativeSelect.Root size="sm" class="w-full bg-background" aria-label={`Column ${i + 1} field`} value={column.field ?? ''} onchange={(event) => setColumn(i, { field: event.currentTarget.value })}>
                {#each itemFields as field (field.name)}<NativeSelect.Option value={field.name}>{field.name}</NativeSelect.Option>{/each}
              </NativeSelect.Root>
            {/if}
            <NativeSelect.Root size="sm" class="w-full bg-background" aria-label={`Column ${i + 1} alignment`} value={column.align ?? 'left'} onchange={(event) => setColumn(i, { align: event.currentTarget.value as TableColumn['align'] })}>
              <NativeSelect.Option value="left">Left</NativeSelect.Option>
              <NativeSelect.Option value="center">Centre</NativeSelect.Option>
              <NativeSelect.Option value="right">Right</NativeSelect.Option>
            </NativeSelect.Root>
            <NativeSelect.Root size="sm" class={['w-full bg-background', fromList && 'col-span-2'].filter(Boolean).join(' ')} aria-label={`Column ${i + 1} style`} value={column.tone ?? 'normal'} onchange={(event) => setColumn(i, { tone: event.currentTarget.value as Tone })}>
              {#each tones as [tone, name] (tone)}<NativeSelect.Option value={tone}>{name}</NativeSelect.Option>{/each}
            </NativeSelect.Root>
          </div>
        </div>
      {/each}
      <Button variant="outline" size="sm" class="justify-self-start" disabled={columns.length >= MAX_COLUMNS || (fromList && !itemFields.length)} onclick={addColumn}>
        <Icon name="plus" /> Add column
      </Button>
    </div>
  </fieldset>
{:else}
  <fieldset class="min-w-0">
    <legend class="mb-2 text-sm font-medium">Table rows</legend>
    <div class="grid grid-cols-[minmax(0,1fr)] gap-3">
      {#each rows as row, r (r)}
        <div class="grid min-w-0 gap-3 rounded-lg border bg-muted/30 p-2.5">
          <div class="-mb-1 flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-muted-foreground">Row {r + 1}</span>
            <Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label={`Remove row ${r + 1}`} onclick={() => onchange({ rows: rows.filter((_, i) => i !== r) })}><Icon name="close" /></Button>
          </div>
          {#each columns as column, c (c)}
            {const cell = $derived(row.cells[c])}
            {const where = $derived(`Row ${r + 1}, ${spelled(column.label) || `column ${c + 1}`}`)}
            <div class="grid min-w-0 gap-1.5">
              <RichInput label={where} value={cell?.value} onchange={(value) => setCell(r, c, { value }, `cell ${r} ${c}`)} />
              <details class="min-w-0">
                <summary class="w-fit cursor-pointer rounded-sm text-xs font-medium text-muted-foreground hover:text-foreground">Style and link <span class="sr-only">of {where}</span></summary>
                <div class="mt-2 grid min-w-0 gap-3 border-l-2 pl-3">
                  <div class="grid gap-2">
                    <Label for={`${uid}-${r}-${c}`} class="leading-snug">{where} style</Label>
                    <NativeSelect.Root id={`${uid}-${r}-${c}`} class="w-full bg-background" value={cell?.tone ?? ''} onchange={(event) => setCell(r, c, { tone: (event.currentTarget.value || undefined) as Tone | undefined })}>
                      <NativeSelect.Option value="">As the column</NativeSelect.Option>
                      {#each tones as [tone, name] (tone)}<NativeSelect.Option value={tone}>{name}</NativeSelect.Option>{/each}
                    </NativeSelect.Root>
                  </div>
                  <LinkInput label={`${where} link (optional)`} value={cell?.link} onchange={(link) => setCell(r, c, { link })} />
                </div>
              </details>
            </div>
          {/each}
        </div>
      {/each}
      <Button variant="outline" size="sm" class="justify-self-start" disabled={rows.length >= MAX_ROWS} onclick={() => onchange({ rows: [...rows, { cells: columns.map(empty) }] })}>
        <Icon name="plus" /> Add row
      </Button>
    </div>
  </fieldset>
{/if}
