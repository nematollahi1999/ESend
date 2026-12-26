// Saved sections: taking a block and what it needs out of an email, and putting a copy
// into another.
import {
  addSpot,
  designSchema,
  fieldsInUse,
  insertAt,
  nodeAt,
  renameField,
  type BlockName,
  type Branch,
  type Design,
  type DesignField,
  type Node,
} from '@mail/blocks/design/model';
import type { Section } from './design-api.ts';
import { example, getAt, newItem, setAt, type Item, type Sample } from './sample.ts';

/** The whole email is a template, and a column means nothing without its row. */
export const canSave = (block: BlockName) => block !== 'Container' && block !== 'Column';

/** A design that holds only this block, to ask what it uses and to rename in it. */
const alone = (fields: DesignField[], node: Node): Design => ({
  version: '1.0.0',
  title: '',
  subject: [],
  preview: [],
  fields,
  root: { block: 'Container', children: [node] },
});

export function sectionFrom(design: Design, sample: Sample, path: string, name: string): Omit<Section, 'id'> {
  const node = structuredClone(nodeAt(design.root, path)!);
  const used = new Set(fieldsInUse(alone(design.fields, node)).map((field) => field.split('[].')[0]));
  const fields = structuredClone(design.fields.filter((field) => used.has(field.name)));
  const values = fields.flatMap((field) => {
    const value = getAt(sample, field.name);
    return value === undefined ? [] : [[field.name, structuredClone(value)]];
  });
  return { name, node, fields, sample: Object.fromEntries(values) };
}

/** Whether one name is a group that the other is in, such as `order` and `order.number`. */
const grouped = (fields: DesignField[], name: string) =>
  fields.some((field) => field.name.startsWith(`${name}.`) || name.startsWith(`${field.name}.`));

/** Whether a field the email has can serve for one a section brings. */
function serves(existing: DesignField, wanted: DesignField): boolean {
  if (existing.type !== wanted.type) return false;
  if (existing.type !== 'list' || wanted.type !== 'list') return true;
  const clash = wanted.fields.some((field) => existing.fields.some((own) => own.name === field.name && own.type !== field.type));
  return !clash && new Set([...existing.fields, ...wanted.fields].map((field) => field.name)).size <= 20;
}

/** The place a block goes: by the selection if it can, else in the email itself. */
function place(root: Node, selected: string, node: Node, branch: Branch) {
  const spot = addSpot(root, selected, node, branch);
  if (spot) return insertAt(root, spot, node);
  const top = root.children ?? [];
  const footer = top.findIndex((child) => child.block === 'Footer');
  let index = selected ? Number(selected.split('.')[0]) + 1 : footer < 0 ? top.length : footer;
  if (!selected && node.block === 'Header') index = 0;
  if (!selected && node.block === 'Footer') index = top.length;
  const whole = { parent: '', branch: 'children' as const, index };
  const direct = insertAt(root, whole, node);
  if (direct) return direct;
  // Content needs a section: the one just above, or a new one.
  const above = top[index - 1];
  if (!selected && above?.block === 'Section') {
    const added = insertAt(root, { parent: `${index - 1}`, branch: 'children', index: above.children?.length ?? 0 }, node);
    if (added) return added;
  }
  const wrapped = insertAt(root, whole, { block: 'Section', children: [node] });
  return wrapped && { root: wrapped.root, path: `${wrapped.path}.0` };
}

export interface Inserted {
  design: Design;
  sample: Sample;
  /** Where the copy went. */
  path: string;
  /** Fields that had to be given another name, as [its name in the section, its name now]. */
  renamed: [string, string][];
}

export function insertSection(
  design: Design,
  sample: Sample,
  selected: string,
  section: Omit<Section, 'id'>,
  branch: Branch = 'children',
): Inserted {
  let copy = alone(structuredClone(section.fields), structuredClone(section.node));
  const fields = structuredClone(design.fields);
  const renamed: [string, string][] = [];
  let values = sample;
  const brought = (name: string) => structuredClone(section.sample[name] ?? getAt(section.sample, name));

  for (const wanted of section.fields) {
    let name = wanted.name;
    const existing = fields.find((field) => field.name === name);
    if (existing && serves(existing, wanted)) {
      const given = brought(wanted.name);
      if (getAt(values, name) === undefined) values = setAt(values, name, given ?? example(existing));
      else if (existing.type === 'list' && wanted.type === 'list') {
        const missing = wanted.fields.filter((field) => !existing.fields.some((own) => own.name === field.name));
        const from = (given ?? []) as Item[];
        const rows = (getAt(values, name) as Item[]).map((row, i) => ({
          ...Object.fromEntries(missing.map((field) => [field.name, from[i]?.[field.name] ?? from[0]?.[field.name] ?? newItem([field])[field.name]])),
          ...row,
        }));
        if (missing.length) values = setAt(values, name, rows);
        existing.fields.push(...structuredClone(missing));
      }
      continue;
    }
    if (existing || grouped(fields, name)) {
      const base = existing ? name : name.replaceAll('.', '_');
      const taken = (candidate: string) =>
        [fields, copy.fields].some((list) => list.some((field) => field.name === candidate) || grouped(list, candidate));
      let free = base;
      for (let i = 2; taken(free); i++) free = `${base}_${i}`;
      copy = renameField(copy, name, free);
      renamed.push([name, free]);
      name = free;
    }
    fields.push({ ...structuredClone(wanted), name });
    values = setAt(values, name, brought(wanted.name) ?? example(wanted));
  }

  designSchema(fields); // Refuses names that clash.
  const placed = place(design.root, selected, copy.root.children![0]!, branch);
  if (!placed) throw new Error('This section cannot go anywhere in this email.');
  return { design: { ...design, fields, root: placed.root }, sample: values, path: placed.path, renamed };
}
