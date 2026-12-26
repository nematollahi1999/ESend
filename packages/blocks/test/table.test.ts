// One table block: the look of the details table, with any number of columns, and rows
// that are typed by hand or repeated for each entry of a list.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { load } from 'cheerio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile, defaultDesignSystem, fill } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import {
  checkDesign,
  fieldsInUse,
  newNode,
  parseDesign,
  removeColumn,
  renameField,
  type Design,
  type Node,
} from '@mail/blocks/design/model';

const root = join(import.meta.dirname, '../../..');
const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));
let loader: Loader;
beforeAll(async () => {
  loader = await createLoader(root);
});
afterAll(async () => {
  await loader.close();
  rmSync(temporary, { recursive: true, force: true });
});

const design = (...blocks: unknown[]) => ({
  version: '1.0.0',
  title: 'Tables',
  subject: [{ text: 'Tables' }],
  preview: [{ text: 'Tables' }],
  fields: [
    { name: 'ip', type: 'text' },
    { name: 'panel', type: 'url' },
    {
      name: 'lines',
      type: 'list',
      fields: [
        { name: 'what', type: 'text' },
        { name: 'qty', type: 'text' },
        { name: 'price', type: 'text' },
      ],
    },
  ],
  root: { block: 'Container', children: [{ block: 'Section', children: blocks }] },
});
const sample = {
  ip: '203.0.113.24',
  panel: 'https://example.com/panel',
  lines: [
    { what: 'Hosting', qty: '1', price: '$12.00' },
    { what: 'Address', qty: '2', price: '$3.00' },
  ],
};

let count = 0;
async function build(value: unknown) {
  const directory = join(temporary, `t${count++}`);
  mkdirSync(directory);
  writeFileSync(join(directory, 'design.json'), JSON.stringify(value));
  writeFileSync(join(directory, 'sample.json'), JSON.stringify(sample));
  const compiled = await compile(await loader.load(directory), defaultDesignSystem);
  expect(compiled.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  const email = fill(compiled, sample);
  return { email, $: load(email.html) };
}

const blocks = (d: Design) => d.root.children![0]!.children!;
const cell = (text: string) => ({ value: [{ text }] });
const typed = {
  block: 'Table',
  props: {
    title: 'Plan',
    columns: [{ label: 'Item', tone: 'label' }, { label: 'Month', align: 'center' }, { label: 'Year', align: 'right', tone: 'mono' }],
    rows: [
      { cells: [cell('CPU'), cell('$5'), cell('$50')] },
      { cells: [cell('Disk'), { value: [{ text: 'Free' }], tone: 'good' }, { value: [{ field: 'ip' }], link: { field: 'panel' } }] },
    ],
  },
};
const listed = {
  block: 'Table',
  props: {
    title: 'Lines',
    source: 'list',
    items: 'lines',
    columns: [
      { field: 'what', label: 'What' },
      { field: 'qty', label: 'Qty', align: 'center' },
      { field: 'price', label: 'Price', align: 'right', tone: 'bold' },
    ],
  },
};

/** The text of every row of the innermost table that holds `word`. */
const rowsAround = ($: ReturnType<typeof load>, word: string) => {
  const table = $('table').filter((_, t) => !$(t).find('table').length && $(t).text().includes(word));
  return table
    .find('tr')
    .toArray()
    .map((tr) => $(tr).children().toArray().map((td) => $(td).text().trim()));
};

describe('a table typed by hand', () => {
  it('shows a heading row and any number of columns', async () => {
    const { $, email } = await build(design(typed));
    expect(rowsAround($, 'CPU')).toEqual([
      ['Item', 'Month', 'Year'],
      ['CPU', '$5', '$50'],
      ['Disk', 'Free', '203.0.113.24'],
    ]);
    expect(email.text).toContain('Disk  Free  203.0.113.24 https://example.com/panel');
    expect($('a[href="https://example.com/panel"]').text().trim()).toBe('203.0.113.24');
  });

  it('gives each column its alignment and text style, which one cell can change', async () => {
    const { $ } = await build(design(typed));
    const style = (word: string) => $('td').filter((_, td) => $(td).text().trim() === word).last().attr('style') ?? '';
    expect(style('$5')).toContain('text-align: center');
    expect(style('$50')).toContain('text-align: right');
    expect(style('$50')).toContain('monospace');
    expect(style('Free')).toContain(defaultDesignSystem.colors.brand);
    expect(style('CPU')).toContain(defaultDesignSystem.colors.muted);
    expect(style('CPU')).toContain('width: 35%');
  });

  it('has no heading row when no column has a heading', async () => {
    const plain = structuredClone(typed);
    plain.props.columns = plain.props.columns.map((column) => ({ ...column, label: '' })) as typeof plain.props.columns;
    const { $ } = await build(design(plain));
    expect(rowsAround($, 'CPU')).toHaveLength(2);
  });
});

describe('a table filled from a list', () => {
  it('has one row for each entry, under its title and headings', async () => {
    const { $, email } = await build(design(listed));
    expect(rowsAround($, 'Hosting')).toEqual([
      ['What', 'Qty', 'Price'],
      ['Hosting', '1', '$12.00'],
      ['Address', '2', '$3.00'],
    ]);
    expect($('span').filter((_, s) => $(s).text() === 'Lines').length).toBe(1);
    expect(email.text).toContain('Address  2  $3.00');
  });

  it('keeps the loop for an export to write', async () => {
    const directory = join(temporary, 'loop');
    mkdirSync(directory);
    writeFileSync(join(directory, 'design.json'), JSON.stringify(design(listed)));
    writeFileSync(join(directory, 'sample.json'), JSON.stringify(sample));
    const compiled = await compile(await loader.load(directory), defaultDesignSystem);
    expect(compiled.html).toContain('<!--tpl:each lines item-->');
    expect(compiled.text).toContain('[[v:item.price]]');
  });
});

describe('designs saved before the two tables became one', () => {
  const before = design(
    {
      block: 'Details',
      props: {
        title: 'Server',
        rows: [
          { label: 'IP', value: [{ field: 'ip' }], tone: 'mono' },
          { label: 'Panel', value: [{ text: 'Open' }], link: { field: 'panel' } },
        ],
      },
    },
    { block: 'ItemList', props: { items: 'lines', columns: [{ field: 'what', label: 'What', align: 'right' }] } },
    { block: 'ItemList', props: { columns: [] } },
  );

  it('are read as the new table', () => {
    const [details, list, unfinished] = blocks(parseDesign(before));
    expect(details).toEqual({
      block: 'Table',
      props: {
        title: 'Server',
        columns: [{ tone: 'label' }, {}],
        rows: [
          { cells: [{ value: [{ text: 'IP' }] }, { value: [{ field: 'ip' }], tone: 'mono' }] },
          { cells: [{ value: [{ text: 'Panel' }] }, { value: [{ text: 'Open' }], link: { field: 'panel' } }] },
        ],
      },
    });
    expect(list).toEqual({
      block: 'Table',
      props: { source: 'list', items: 'lines', columns: [{ field: 'what', label: 'What', align: 'right' }] },
    });
    expect(unfinished).toEqual({ block: 'Table', props: { source: 'list', columns: [] } });
  });

  it('stay the same when saved and read again', () => {
    const once = parseDesign(before);
    expect(parseDesign(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });
});

describe('editing a table', () => {
  const parsed = () => parseDesign(design(structuredClone(typed), structuredClone(listed)));

  it('starts as two columns typed by hand', () => {
    const node = newNode('Table');
    expect(node.props?.columns).toHaveLength(2);
    expect(node.props?.rows?.[0]?.cells).toHaveLength(2);
    expect(checkDesign(parseDesign(design(node)))).toEqual([]);
  });

  it('removes a column together with its cell in every row', () => {
    const props = removeColumn(blocks(parsed())[0]!.props!, 1);
    expect(props.columns?.map((c) => c.label)).toEqual(['Item', 'Year']);
    expect(props.rows?.map((r) => r.cells.length)).toEqual([2, 2]);
  });

  it('knows the fields in cells and columns, and renames them', () => {
    expect(fieldsInUse(parsed()).toSorted()).toEqual(['ip', 'lines', 'lines[].price', 'lines[].qty', 'lines[].what', 'panel']);
    const renamed = renameField(renameField(parsed(), 'ip', 'server.ip'), 'lines[].qty', 'lines[].count');
    expect(fieldsInUse(renamed)).toContain('server.ip');
    expect(fieldsInUse(renamed)).toContain('lines[].count');
    expect(checkDesign(renamed)).toEqual([]);
  });

  it.each<[string, Node, string]>([
    ['a table with no rows', { block: 'Table', props: { columns: [{}] } }, 'Add a row'],
    ['a table with no columns', { block: 'Table', props: { rows: [{ cells: [] }] } }, 'Add a column'],
    ['a column with no list field', { block: 'Table', props: { source: 'list', items: 'lines', columns: [{ label: 'A' }] } }, 'every column'],
    ['a field nobody declared', { block: 'Table', props: { columns: [{}], rows: [{ cells: [{ value: [{ field: 'nobody' }] }] }] } }, 'nobody'],
  ])('reports %s', (_, node, word) => {
    expect(checkDesign(parseDesign(design(node))).map((p) => p.message).join()).toContain(word);
  });
});
