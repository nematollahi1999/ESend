import { designSchema, parseDesign, STARTERS, type Design, type Node } from '@mail/blocks/design/model';
import { describe, expect, it } from 'vitest';
import { canSave, insertSection, sectionFrom } from '../src/sections.ts';

const design = (fields: Design['fields'], ...children: Node[]): Design => ({
  version: '1.0.0',
  title: 'T',
  subject: [{ field: 'order.number' }],
  preview: [],
  fields,
  root: { block: 'Container', children: [{ block: 'Section', children }] },
});
const say = (field: string): Node => ({ block: 'Text', props: { text: [{ text: 'Hi ' }, { field }] } });
const table: Node = { block: 'Table', props: { source: 'list', items: 'items', columns: [{ field: 'name' }] } };

describe('saving a section', () => {
  const full = design(
    [
      { name: 'order.number', type: 'text' },
      { name: 'customer.name', type: 'text' },
      { name: 'items', type: 'list', fields: [{ name: 'name', type: 'text' }] },
    ],
    say('customer.name'),
    table,
  );
  const sample = { order: { number: '7' }, customer: { name: 'Sara' }, items: [{ name: 'Hosting' }] };

  it('takes the block, the fields it uses and their example values by field name', () => {
    const saved = sectionFrom(full, sample, '0', 'Greeting');
    expect(saved.name).toBe('Greeting');
    expect(saved.node.block).toBe('Section');
    expect(saved.fields.map((f) => f.name)).toEqual(['customer.name', 'items']);
    expect(saved.sample).toEqual({ 'customer.name': 'Sara', items: [{ name: 'Hosting' }] });
  });
  it('is not offered for the whole email or one column', () => {
    expect([canSave('Container'), canSave('Column'), canSave('Section'), canSave('Text')]).toEqual([false, false, true, true]);
  });
});

describe('inserting a saved section', () => {
  const section = (node: Node, fields: Design['fields'], sample: Record<string, unknown>) => ({ name: 'S', node, fields, sample });

  it('copies it after the selection and adds what it needs', () => {
    const target = design([{ name: 'order.number', type: 'text' }], say('order.number'));
    const saved = section(say('customer.name'), [{ name: 'customer.name', type: 'text' }], { 'customer.name': 'Sara' });
    const result = insertSection(target, {}, '0.0', saved);
    expect(result.path).toBe('0.1');
    expect(result.design.fields.map((f) => f.name)).toEqual(['order.number', 'customer.name']);
    expect(result.sample).toEqual({ customer: { name: 'Sara' } });
    expect(result.renamed).toEqual([]);
    expect(target.fields).toHaveLength(1);
    expect(result.design.root.children![0]!.children![1]).not.toBe(saved.node);
  });

  it('uses a field that is there with the same type, and keeps its example', () => {
    const target = design([{ name: 'customer.name', type: 'text' }], say('customer.name'));
    const saved = section(say('customer.name'), [{ name: 'customer.name', type: 'text' }], { 'customer.name': 'Bob' });
    const result = insertSection(target, { customer: { name: 'Sara' } }, '0', saved);
    expect(result.design.fields).toHaveLength(1);
    expect(result.sample).toEqual({ customer: { name: 'Sara' } });
  });

  it('renames a field that exists with another type, in the copy, and says so', () => {
    const target = design([{ name: 'link', type: 'text' }, { name: 'link_2', type: 'text' }], say('link'));
    const node: Node = { block: 'Button', props: { label: [{ text: 'Go' }], link: { field: 'link' } } };
    const result = insertSection(target, {}, '0', section(node, [{ name: 'link', type: 'url' }], { link: 'https://example.com/x' }));
    expect(result.renamed).toEqual([['link', 'link_3']]);
    expect(result.design.root.children![0]!.children![1]!.props!.link).toEqual({ field: 'link_3' });
    expect(result.sample).toEqual({ link_3: 'https://example.com/x' });
    expect(() => designSchema(result.design.fields)).not.toThrow();
  });

  it('flattens a name that clashes with a group of fields', () => {
    const target = design([{ name: 'order.number', type: 'text' }], say('order.number'));
    const result = insertSection(target, {}, '0', section(say('order'), [{ name: 'order', type: 'text' }], {}));
    expect(result.renamed).toEqual([['order', 'order_2']]);
    const deeper = insertSection(
      design([{ name: 'user', type: 'text' }], say('user')),
      {},
      '0',
      section(say('user.name'), [{ name: 'user.name', type: 'text' }], {}),
    );
    expect(deeper.renamed).toEqual([['user.name', 'user_name']]);
    expect(() => designSchema(deeper.design.fields)).not.toThrow();
  });

  it('gives a list the entry fields it lacks, with examples in the rows there are', () => {
    const target = design([{ name: 'items', type: 'list', fields: [{ name: 'price', type: 'text' }] }]);
    const saved = section(table, [{ name: 'items', type: 'list', fields: [{ name: 'name', type: 'text' }] }], { items: [{ name: 'Hosting' }] });
    const result = insertSection(target, { items: [{ price: '$1' }] }, '0', saved);
    expect(result.design.fields).toEqual([
      { name: 'items', type: 'list', fields: [{ name: 'price', type: 'text' }, { name: 'name', type: 'text' }] },
    ]);
    expect(result.sample.items).toEqual([{ price: '$1', name: 'Hosting' }]);
    expect(result.renamed).toEqual([]);
  });

  it('renames a list whose entries have a field of another type', () => {
    const target = design([{ name: 'items', type: 'list', fields: [{ name: 'name', type: 'url' }] }]);
    const saved = section(table, [{ name: 'items', type: 'list', fields: [{ name: 'name', type: 'text' }] }], {});
    const result = insertSection(target, {}, '0', saved);
    expect(result.renamed).toEqual([['items', 'items_2']]);
    expect(result.design.root.children![0]!.children![0]!.props!.items).toBe('items_2');
  });

  it('puts whole parts of an email in their place, and content in a section', () => {
    const { design: blank, sample } = STARTERS.blank;
    const footer = insertSection(blank, sample, '', section({ block: 'Footer' }, [], {}));
    expect(footer.design.root.children!.at(-1)!.block).toBe('Footer');
    const header = insertSection(blank, sample, '', section({ block: 'Header' }, [], {}));
    expect(header.design.root.children![0]!.block).toBe('Header');
    const content = insertSection({ ...blank, root: { block: 'Container', children: [] } }, sample, '', section({ block: 'Divider' }, [], {}));
    expect(content.design.root.children![0]).toEqual({ block: 'Section', children: [{ block: 'Divider' }] });
    for (const result of [footer, header, content]) expect(() => parseDesign(result.design)).not.toThrow();
  });
});
