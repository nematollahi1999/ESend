// What publishing decides (PRD Milestone 4): the number of a version, and the description of
// the data an app sends.
import { describe, expect, it } from 'vitest';
import { jsonSchema, nextVersion, type Fields } from '../src/index.ts';

const text = { type: 'text', required: true } as const;
const optional = { type: 'text', required: false } as const;
const base: Fields = {
  name: text,
  order: { type: 'object', required: true, fields: { number: text } },
  items: { type: 'list', required: true, fields: { title: text } },
};
const after = (schema: Fields) => nextVersion({ major: 2, minor: 3, schema: base }, schema);
const same = { major: 2, minor: 4 };
const breaking = { major: 3, minor: 0 };

describe('the number of a version', () => {
  it('starts at 1.0', () => {
    expect(nextVersion(undefined, base)).toEqual({ major: 1, minor: 0 });
  });

  it('stays within the major version while what an app sends still fits', () => {
    expect(after(structuredClone(base))).toEqual(same);
    expect(after({ ...base, note: optional })).toEqual(same);
    expect(after({ ...base, name: optional })).toEqual(same);
  });

  it.each<[string, Fields]>([
    ['a field is removed', { order: base.order!, items: base.items! }],
    ['a field is renamed', { fullName: text, order: base.order!, items: base.items! }],
    ['a required field is added', { ...base, note: text }],
    ['a field changes type', { ...base, name: { type: 'url', required: true } }],
    ['a field inside a group is removed', { ...base, order: { type: 'object', required: true, fields: {} } }],
    ['a required field is added to the rows of a list', { ...base, items: { type: 'list', required: true, fields: { title: text, amount: text } } }],
  ])('is a new major version when %s', (_, schema) => {
    expect(after(schema)).toEqual(breaking);
  });

  it('is a new major version when an optional field becomes required', () => {
    const previous = { major: 1, minor: 0, schema: { note: optional } };
    expect(nextVersion(previous, { note: text })).toEqual({ major: 2, minor: 0 });
  });
});

describe('the JSON Schema of a template', () => {
  it('names every field, what kind it is and which must be sent', () => {
    const made = jsonSchema({
      paid: { type: 'boolean', required: true },
      note: optional,
      link: { type: 'url', required: true },
      items: { type: 'list', required: true, fields: { title: text } },
      customer: { type: 'object', required: true, fields: { name: text } },
    });
    expect(made).toEqual({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      required: ['paid', 'link', 'items', 'customer'],
      properties: {
        paid: { type: 'boolean' },
        note: { type: 'string' },
        link: { type: 'string', format: 'uri', pattern: expect.any(String) },
        items: { type: 'array', items: { type: 'object', required: ['title'], properties: { title: { type: 'string' } } } },
        customer: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } },
      },
    });
    const pattern = new RegExp((made.properties as any).link.pattern);
    for (const good of ['https://example.com/a', 'HTTPS://example.com', 'mailto:a@example.com', 'tel:+4512345678']) expect(good).toMatch(pattern);
    for (const bad of ['http://example.com', 'javascript:alert(1)', 'https://a b', '']) expect(bad).not.toMatch(pattern);
  });
});
