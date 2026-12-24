// Changes to the tree of blocks. Every function returns a new tree and leaves the old
// one alone, which is what makes undo simple.
//
// A path is the position of a block counted from the root, such as "1.0". "1.o0" is
// the first block of a condition's "otherwise" part. "" is the root.
import type { MergeField } from '@mail/core/workspace';
import { BLOCKS, canHold, HOLDS_BLOCKS, ROW_LAYOUTS } from './registry.ts';
import type { BlockName, Design, DesignField, Link, Node, Props, RowLayout, Segment } from './types.ts';

export type Branch = 'children' | 'otherwise';
/** A place between blocks: before the block now at `index`. */
export interface Spot {
  parent: string;
  branch: Branch;
  index: number;
}

const steps = (path: string) =>
  path === ''
    ? []
    : path.split('.').map((part) => ({
        branch: (part.startsWith('o') ? 'otherwise' : 'children') as Branch,
        index: Number(part.replace('o', '')),
      }));

export const joinPath = (parent: string, branch: Branch, index: number) =>
  `${parent ? `${parent}.` : ''}${branch === 'otherwise' ? 'o' : ''}${index}`;

export function nodeAt(root: Node, path: string): Node | undefined {
  let node: Node | undefined = root;
  for (const { branch, index } of steps(path)) node = node?.[branch]?.[index];
  return node;
}

/** The block names from the root down to the block at `path`, both included. */
export function chainTo(root: Node, path: string): BlockName[] {
  const chain: BlockName[] = [root.block];
  let node = root;
  for (const { branch, index } of steps(path)) {
    node = node[branch]![index]!;
    chain.push(node.block);
  }
  return chain;
}

export function spotOf(path: string): Spot {
  const all = steps(path);
  const last = all.pop()!;
  const parent = all.map((s) => `${s.branch === 'otherwise' ? 'o' : ''}${s.index}`).join('.');
  return { parent, branch: last.branch, index: last.index };
}

export function pathOf(root: Node, wanted: Node, path = ''): string | undefined {
  if (root === wanted) return path;
  for (const branch of ['children', 'otherwise'] as const) {
    for (const [i, child] of (root[branch] ?? []).entries()) {
      const found = pathOf(child, wanted, joinPath(path, branch, i));
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

/** Whether a block, with everything in it, may go inside the last block of `chain`. */
function fits(chain: BlockName[], node: Node): boolean {
  if (!canHold(chain, node.block)) return false;
  const inside = [...chain, node.block];
  return [...(node.children ?? []), ...(node.otherwise ?? [])].every((child) => fits(inside, child));
}

export function canPlace(root: Node, parent: string, node: Node): boolean {
  return !!nodeAt(root, parent) && fits(chainTo(root, parent), node);
}

export function insertAt(root: Node, spot: Spot, node: Node): { root: Node; path: string } | undefined {
  if (!canPlace(root, spot.parent, node)) return undefined;
  const copy = structuredClone(root);
  const list = (nodeAt(copy, spot.parent)![spot.branch] ??= []);
  const index = Math.max(0, Math.min(spot.index, list.length));
  list.splice(index, 0, node);
  return { root: copy, path: joinPath(spot.parent, spot.branch, index) };
}

/** A new block with settings to start from. */
export function newNode(block: BlockName, fields: DesignField[] = []): Node {
  const text = (value: string): Segment[] => [{ text: value }];
  const flag = fields.find((f) => f.type === 'boolean');
  const node: Node = { block };
  const props: Partial<Record<BlockName, Props>> = {
    Heading: { text: text('Heading') },
    Text: { text: text('Write your text here.') },
    Button: { label: text('Button') },
    Image: { alt: '' },
    Spacer: { height: 16 },
    Row: { layout: 'half' },
    If: flag ? { field: flag.name } : {},
    Table: {
      title: 'Details',
      columns: [{ tone: 'label' }, {}],
      rows: [{ cells: [{ value: text('Label') }, { value: text('Value') }] }],
    },
    CodeBox: { text: text('123456'), caption: 'EXPIRES IN 10 MINUTES' },
    Notice: { text: text('Write your note here.') },
    Links: { links: [{ label: 'A link', url: 'https://example.com/' }] },
  };
  if (props[block]) node.props = props[block];
  if (HOLDS_BLOCKS.includes(block)) node.children = [];
  if (block === 'If') node.otherwise = [];
  if (block === 'Row') node.children = [newNode('Column'), newNode('Column')];
  return node;
}

export const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const KIND = { text: 'a text', url: 'a link', boolean: 'a true/false', list: 'a list' };

/**
 * The data fields with a merge field among them. A merge field has the name the app
 * sends, so one that is there already is used as it is, never numbered.
 */
export function withMergeField(fields: DesignField[], merge: MergeField): { fields: DesignField[] } | { error: string } {
  const found = fields.find((f) => f.name === merge.name);
  if (found) {
    if (found.type === merge.type) return { fields };
    return { error: `"${merge.name}" is already ${KIND[found.type]} field in this template, and the app sends ${KIND[merge.type]}.` };
  }
  if (fields.some((f) => f.name.startsWith(`${merge.name}.`))) {
    return { error: `"${merge.name}" is already a group of fields in this template.` };
  }
  const added: DesignField =
    merge.type === 'list' ? { name: merge.name, type: merge.type, fields: merge.fields! } : { name: merge.name, type: merge.type };
  return { fields: [...fields, added] };
}

/** A table without one of its columns, and without that column's cell in any row. */
export function removeColumn(props: Props, index: number): Props {
  const without = <T>(list: T[]) => list.filter((_, i) => i !== index);
  return {
    ...props,
    columns: without(props.columns ?? []),
    ...(props.rows ? { rows: props.rows.map((row) => ({ cells: without(row.cells) })) } : {}),
  };
}

const cellsOf = (props: Props) => (props.rows ?? []).flatMap((row) => row.cells);

/**
 * Where a new block goes: inside the selected block if it can, else after it or its
 * parents. `branch` picks the part of a selected condition.
 */
export function addSpot(root: Node, selected: string, node: Node, branch: Branch = 'children'): Spot | undefined {
  if (selected && canPlace(root, selected, node)) {
    const inside = nodeAt(root, selected)!;
    const part = inside.block === 'If' ? branch : 'children';
    return { parent: selected, branch: part, index: inside[part]?.length ?? 0 };
  }
  for (let path = selected; path !== ''; ) {
    const spot = spotOf(path);
    if (canPlace(root, spot.parent, node)) return { ...spot, index: spot.index + 1 };
    path = spot.parent;
  }
  return undefined;
}

export function addBlock(
  root: Node,
  selected: string,
  block: BlockName,
  fields: DesignField[] = [],
  branch: Branch = 'children',
) {
  const node = newNode(block, fields);
  const spot = addSpot(root, selected, node, branch);
  if (spot) return insertAt(root, spot, node)!;

  // Nothing around the selection can hold it: use the email itself, above any footer.
  const top = root.children ?? [];
  const footer = top.findIndex((n) => n.block === 'Footer');
  const after = selected ? spotOfTop(selected) + 1 : footer < 0 ? top.length : footer;
  const whole = { parent: '', branch: 'children' as const, index: after };
  const direct = insertAt(root, whole, node);
  if (direct) return direct;

  // Content needs a section: the one just above, or a new one.
  const above = top[after - 1];
  if (!selected && above?.block === 'Section') {
    const parent = `${after - 1}`;
    const added = insertAt(root, { parent, branch: 'children', index: above.children?.length ?? 0 }, node);
    if (added) return added;
  }
  const section: Node = { block: 'Section', children: [node] };
  const added = insertAt(root, whole, section);
  if (!added) return { root, path: selected };
  return { root: added.root, path: `${added.path}.0` };
}

const spotOfTop = (path: string) => Number(path.split('.')[0]);

export function moveNode(root: Node, path: string, spot: Spot): { root: Node; path: string } | undefined {
  if (!path || spot.parent === path || spot.parent.startsWith(`${path}.`)) return undefined;
  const node = nodeAt(root, path);
  if (!node || !canPlace(root, spot.parent, node)) return undefined;

  const copy = structuredClone(root);
  const from = spotOf(path);
  const source = nodeAt(copy, from.parent)![from.branch]!;
  const target = (nodeAt(copy, spot.parent)![spot.branch] ??= []);
  const [moved] = source.splice(from.index, 1);
  // `index` counts the list as it was before the block left it.
  const index = source === target && from.index < spot.index ? spot.index - 1 : spot.index;
  target.splice(index, 0, moved!);
  return { root: copy, path: pathOf(copy, moved!)! };
}

/** One step up or down among its neighbours. */
export function shift(root: Node, path: string, by: -1 | 1): { root: Node; path: string } {
  const { parent, branch, index } = spotOf(path);
  const length = nodeAt(root, parent)![branch]!.length;
  if (index + by < 0 || index + by >= length) return { root, path };
  return moveNode(root, path, { parent, branch, index: by < 0 ? index - 1 : index + 2 }) ?? { root, path };
}

export function remove(root: Node, path: string): Node {
  const copy = structuredClone(root);
  const { parent, branch, index } = spotOf(path);
  nodeAt(copy, parent)![branch]!.splice(index, 1);
  return copy;
}

export function duplicate(root: Node, path: string): { root: Node; path: string } {
  const spot = spotOf(path);
  return insertAt(root, { ...spot, index: spot.index + 1 }, structuredClone(nodeAt(root, path)!)) ?? { root, path };
}

/** Changes how many columns a row has. Blocks in columns that go away move to the last one. */
export function setLayout(root: Node, path: string, layout: RowLayout): Node {
  const copy = structuredClone(root);
  const row = nodeAt(copy, path)!;
  const wanted = ROW_LAYOUTS[layout].widths.length;
  const columns = (row.children ??= []);
  while (columns.length < wanted) columns.push(newNode('Column'));
  const extra = columns.splice(wanted);
  columns.at(-1)!.children!.push(...extra.flatMap((column) => column.children ?? []));
  row.props = { ...row.props, layout };
  return copy;
}

/** The containers a block could be moved into, described for a person. */
export function destinations(root: Node, path: string): { parent: string; branch: Branch; label: string }[] {
  const node = nodeAt(root, path);
  if (!node) return [];
  const found: { parent: string; branch: Branch; label: string }[] = [];
  const current = spotOf(path);

  // A number only where there is more than one of the same kind to tell apart.
  const name = (child: Node, among: Node[]) => {
    const alike = among.filter((other) => other.block === child.block);
    const label = child.block === 'If' && child.props?.field ? `Condition on ${child.props.field}` : BLOCKS[child.block].label;
    return alike.length > 1 ? `${label} ${alike.indexOf(child) + 1}` : label;
  };

  const visit = (at: Node, atPath: string, trail: string[]) => {
    if (atPath === path) return;
    const branches: Branch[] = at.block === 'If' ? ['children', 'otherwise'] : ['children'];
    for (const branch of branches) {
      const part = at.block !== 'If' ? '' : branch === 'children' ? ', when true' : ', otherwise';
      const here = trail.length ? [...trail.slice(0, -1), `${trail.at(-1)}${part}`] : trail;
      const same = current.parent === atPath && current.branch === branch;
      if (!same && HOLDS_BLOCKS.includes(at.block) && canPlace(root, atPath, node)) {
        found.push({ parent: atPath, branch, label: here.join(' › ') || 'Email' });
      }
      const children = at[branch] ?? [];
      children.forEach((child, i) => visit(child, joinPath(atPath, branch, i), [...here, name(child, children)]));
    }
  };
  visit(root, '', []);
  return found;
}

function eachNode(node: Node, run: (node: Node) => void) {
  run(node);
  node.children?.forEach((child) => eachNode(child, run));
  node.otherwise?.forEach((child) => eachNode(child, run));
}

/** Field names the design refers to. A field of a list item is written "list[].name". */
export function fieldsInUse(design: Design): string[] {
  const used = new Set<string>();
  const text = (pieces: Segment[] = []) => pieces.forEach((p) => 'field' in p && used.add(p.field));
  const address = (value?: Link) => value && 'field' in value && used.add(value.field);
  text(design.subject);
  text(design.preview);
  eachNode(design.root, ({ block, props = {} }) => {
    text(props.text);
    text(props.label);
    text(props.extra);
    text(props.note);
    address(props.link);
    address(props.src);
    address(props.noteLink);
    cellsOf(props).forEach((cell) => (text(cell.value), address(cell.link)));
    if ((block === 'If' || block === 'Links') && props.field) used.add(props.field);
    if (block === 'Table' && props.source === 'list' && props.items) {
      used.add(props.items);
      props.columns?.forEach((c) => c.field && used.add(`${props.items}[].${c.field}`));
    }
  });
  return [...used];
}

/** Renames a field, or "list[].name" for a field of a list item, everywhere it is used. */
export function renameField(design: Design, from: string, to: string): Design {
  const copy = structuredClone(design);
  const [list, item] = from.split('[].');
  const newName = to.split('[].').at(-1)!;

  if (item !== undefined) {
    const entry = copy.fields.find((f) => f.name === list);
    if (entry?.type === 'list') entry.fields.forEach((f) => f.name === item && (f.name = newName));
    eachNode(copy.root, ({ props }) => {
      if (props && props.items === list) props.columns?.forEach((c) => c.field === item && (c.field = newName));
    });
    return copy;
  }

  const text = (pieces: Segment[] = []) => pieces.forEach((p) => 'field' in p && p.field === from && (p.field = to));
  const address = (value?: Link) => value && 'field' in value && value.field === from && (value.field = to);
  copy.fields.forEach((f) => f.name === from && (f.name = to));
  text(copy.subject);
  text(copy.preview);
  eachNode(copy.root, ({ props }) => {
    if (!props) return;
    text(props.text);
    text(props.label);
    text(props.extra);
    text(props.note);
    address(props.link);
    address(props.src);
    address(props.noteLink);
    cellsOf(props).forEach((cell) => (text(cell.value), address(cell.link)));
    if (props.field === from) props.field = to;
    if (props.items === from) props.items = to;
  });
  return copy;
}
