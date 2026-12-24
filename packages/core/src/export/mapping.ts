// Checks a field mapping against a template's schema.
import type { Fields, FieldNode } from '../schema.ts';
import type { Mapping } from '../workspace.ts';
import { WRITERS, type Language } from './languages.ts';

interface Leaf {
  path: string;
  type: FieldNode['type'];
  required: boolean;
  /** A field of a list's items. It keeps its own name unless it is mapped. */
  item: boolean;
}

function leaves(fields: Fields, prefix = '', required = true, item = false): Leaf[] {
  return Object.entries(fields).flatMap(([key, field]) => {
    const path = `${prefix}${key}`;
    const needed = required && field.required;
    if (field.type === 'object') return leaves(field.fields, `${path}.`, needed, item);
    const leaf = { path, type: field.type, required: needed, item };
    return field.type === 'list' ? [leaf, ...leaves(field.fields, `${path}.`, needed, true)] : [leaf];
  });
}

const NAME = /^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/;

export function checkMapping(
  fields: Fields,
  mapping: Mapping | undefined,
  language: Language,
  loopVariables: ReadonlySet<string>,
): string[] {
  const problems: string[] = [];
  const all = leaves(fields);
  const writer = WRITERS[language];

  for (const key of Object.keys(mapping ?? {})) {
    if (!all.some((leaf) => leaf.path === key)) problems.push(`The mapping names "${key}", which is not a field of this template.`);
  }

  for (const leaf of all) {
    const entry = mapping && Object.hasOwn(mapping, leaf.path) ? mapping[leaf.path]! : undefined;
    if (mapping && entry === undefined && !leaf.item) {
      if (leaf.required) problems.push(`The mapping has no entry for the required field "${leaf.path}".`);
      continue;
    }
    if (typeof entry === 'object') {
      const { condition } = entry;
      if (leaf.type !== 'boolean') problems.push(`"${leaf.path}" has a condition, which only a true/false field can have.`);
      else if (language === 'handlebars') problems.push(`"${leaf.path}" has a condition, and Handlebars has no condition expressions. Map it to a true/false field.`);
      else if (!condition.trim() || /-->|[{}\r\n]/.test(condition)) {
        problems.push(`The condition for "${leaf.path}" must be one line, with no braces and no "-->".`);
      }
      continue;
    }
    if (entry !== undefined && !NAME.test(entry)) {
      problems.push(`The mapping for "${leaf.path}" is not a field name.`);
      continue;
    }
    if (leaf.item) continue;
    const first = (entry ?? leaf.path).split('.')[0]!;
    if (loopVariables.has(first)) problems.push(`"${leaf.path}" is mapped to "${first}", which is also the name of a loop variable.`);
    if (writer.reserved.has(first)) problems.push(`"${first}" has a special meaning in ${writer.label}. Map "${leaf.path}" to another name.`);
  }
  return problems;
}
