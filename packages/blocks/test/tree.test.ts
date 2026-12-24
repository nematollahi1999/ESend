// Moving blocks around, which the editor does by mouse and by keyboard.
import { describe, expect, it } from 'vitest';
import {
  addBlock,
  checkDesign,
  destinations,
  duplicate,
  fieldsInUse,
  moveNode,
  nodeAt,
  remove,
  renameField,
  setLayout,
  shift,
  STARTERS,
  type Design,
  type Node,
} from '@mail/blocks/design/model';

const blank = () => structuredClone(STARTERS.blank.design.root) as Node;
const shape = (node: Node): string =>
  node.children ? `${node.block}(${node.children.map(shape).join(' ')})` : node.block;

describe('adding a block', () => {
  it('goes inside the selected container', () => {
    const { root, path } = addBlock(blank(), '1', 'Button');
    expect(nodeAt(root, path)?.block).toBe('Button');
    expect(path.startsWith('1.')).toBe(true);
  });

  it('goes after the selected block', () => {
    expect(addBlock(blank(), '1.0', 'Divider').path).toBe('1.1');
  });

  it('gets a section of its own when nothing around can hold it', () => {
    const { root, path } = addBlock(blank(), '0', 'Text');
    expect(shape(root.children![1]!)).toBe('Section(Text)');
    expect(path).toBe('1.0');
  });

  it('joins the section above the footer when nothing is selected', () => {
    expect(addBlock(blank(), '', 'Text').path).toBe('1.2');
  });

  it('goes into the "otherwise" part of a condition when that is chosen', () => {
    const added = addBlock(blank(), '1', 'If');
    const inside = addBlock(added.root, added.path, 'Text', [], 'otherwise');
    expect(inside.path).toBe(`${added.path}.o0`);
  });

  it('gives a Row two columns, and accepts blocks in them', () => {
    const added = addBlock(blank(), '1', 'Row');
    expect(shape(nodeAt(added.root, added.path)!)).toBe('Row(Column() Column())');
    const inside = addBlock(added.root, `${added.path}.0`, 'Text');
    expect(inside.path).toBe(`${added.path}.0.0`);
  });
});

describe('moving blocks', () => {
  it('moves up and down among its neighbours', () => {
    const { root, path } = shift(blank(), '1.1', -1);
    expect(path).toBe('1.0');
    expect(root.children![1]!.children!.map((n) => n.block)).toEqual(['Text', 'Heading']);
    expect(shift(root, '1.0', -1).path).toBe('1.0');
  });

  it('keeps the place right when a block is dragged further down its own list', () => {
    const { root, path } = moveNode(blank(), '1.0', { parent: '1', branch: 'children', index: 2 })!;
    expect(path).toBe('1.1');
    expect(root.children![1]!.children!.map((n) => n.block)).toEqual(['Text', 'Heading']);
  });

  it('refuses a move into the wrong kind of place, or into itself', () => {
    expect(moveNode(blank(), '1.0', { parent: '', branch: 'children', index: 0 })).toBeUndefined();
    expect(moveNode(blank(), '1', { parent: '1', branch: 'children', index: 0 })).toBeUndefined();
  });

  it('offers only the containers that can hold the block', () => {
    const added = addBlock(blank(), '1', 'Row');
    expect(destinations(added.root, '1.0').map((d) => d.parent)).toEqual(['1.2.0', '1.2.1']);
    expect(destinations(added.root, '1.2').map((d) => d.parent)).toEqual([]);
  });

  it('names the places so that a person can tell them apart', () => {
    const invoice = structuredClone(STARTERS.invoice.design.root) as Node;
    expect(destinations(invoice, '1.0').map((d) => d.label)).toEqual([
      'Section › Condition on paid, when true',
      'Section › Condition on paid, otherwise',
      'Section › Columns › Column 1',
      'Section › Columns › Column 2',
    ]);
  });

  it('keeps the blocks when a row loses a column', () => {
    const row = addBlock(blank(), '1', 'Row');
    const filled = addBlock(row.root, `${row.path}.1`, 'Divider').root;
    const thirds = setLayout(filled, row.path, 'thirds');
    expect(shape(nodeAt(thirds, row.path)!)).toBe('Row(Column() Column(Divider) Column())');
    const half = setLayout(addBlock(thirds, `${row.path}.2`, 'Spacer').root, row.path, 'half');
    expect(shape(nodeAt(half, row.path)!)).toBe('Row(Column() Column(Divider Spacer))');
  });

  it('removes and duplicates', () => {
    expect(remove(blank(), '1.0').children![1]!.children).toHaveLength(1);
    const copy = duplicate(blank(), '1.0');
    expect(copy.path).toBe('1.1');
    expect(copy.root.children![1]!.children!.map((n) => n.block)).toEqual(['Heading', 'Heading', 'Text']);
  });
});

describe('data fields', () => {
  const invoice = () => structuredClone(STARTERS.invoice.design) as Design;

  it('knows which fields the design uses, and renames them everywhere', () => {
    expect(fieldsInUse(invoice())).toContain('invoice.number');
    const renamed = renameField(invoice(), 'invoice.number', 'invoice.ref');
    expect(fieldsInUse(renamed)).not.toContain('invoice.number');
    expect(checkDesign(renamed)).toEqual([]);
  });

  it('renames a field of a list item', () => {
    const renamed = renameField(invoice(), 'items[].amount', 'items[].price');
    expect(fieldsInUse(renamed)).toContain('items[].price');
    expect(checkDesign(renamed)).toEqual([]);
  });
});
