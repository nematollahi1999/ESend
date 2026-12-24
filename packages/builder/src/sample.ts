// Sample data is nested by the dots in a field name. These never change what they are given.
import type { DesignField, ItemField } from '@mail/blocks/design/model';

export type Sample = Record<string, unknown>;
export type Item = Record<string, string>;

export function getAt(sample: Sample, name: string): unknown {
  return name.split('.').reduce<unknown>((value, key) => (value as Sample | undefined)?.[key], sample);
}

export function setAt(sample: Sample, name: string, value: unknown): Sample {
  const [first, ...rest] = name.split('.') as [string, ...string[]];
  const copy = { ...sample };
  if (rest.length) copy[first] = setAt((copy[first] ?? {}) as Sample, rest.join('.'), value);
  else if (value === undefined) delete copy[first];
  else copy[first] = value;
  // A group with nothing left in it goes too.
  if (rest.length && !Object.keys(copy[first] as Sample).length) delete copy[first];
  return copy;
}

const exampleItem = (field: ItemField) => (field.type === 'url' ? 'https://example.com/' : `Example ${field.name}`);

export function example(field: DesignField): unknown {
  if (field.type === 'boolean') return false;
  if (field.type === 'url') return 'https://example.com/';
  if (field.type === 'list') return [Object.fromEntries(field.fields.map((f) => [f.name, exampleItem(f)]))];
  return `Example ${field.name.split('.').at(-1)}`;
}

export const newItem = (fields: ItemField[]): Item => Object.fromEntries(fields.map((f) => [f.name, exampleItem(f)]));
