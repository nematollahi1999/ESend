import type { FieldNode, Fields } from './schema.ts';

/** Loop variables in force, each with the fields of one list item. */
export type Scope = ReadonlyMap<string, Fields>;

export function lookupField(fields: Fields, scope: Scope, name: string): FieldNode | undefined {
  const [first = '', ...rest] = name.split('.');
  const item = scope.get(first);
  let node: FieldNode | undefined = item
    ? { type: 'object', required: true, fields: item }
    : Object.hasOwn(fields, first)
      ? fields[first]
      : undefined;
  for (const part of rest) {
    node = node?.type === 'object' && Object.hasOwn(node.fields, part) ? node.fields[part] : undefined;
  }
  return node;
}
