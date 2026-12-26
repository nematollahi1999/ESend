// The merge fields an app offers, and what happens when one is put into a template.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile, defaultDesignSystem, fill, parseWorkspace, type MergeField } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { whmcsMergeFields } from '@mail/core/catalogs/whmcs';
import { designSchema, fieldsInUse, parseDesign, STARTERS, withMergeField, type Design, type DesignField } from '@mail/blocks/design/model';
import jump from '../../../workspaces/jump/workspace.ts';
import { starters } from '../../../workspaces/jump/starters.ts';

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

const workspace = parseWorkspace(jump, 'jump');
const offered = workspace.mergeFields.flatMap((group) => group.fields);
const byName = (name: string) => offered.find((field) => field.name === name)!;
const add = (fields: DesignField[], merge: MergeField) => {
  const result = withMergeField(fields, merge);
  if ('error' in result) throw new Error(result.error);
  return result.fields;
};

describe('Jump’s merge fields', () => {
  it('include every merge field of its starting points', () => {
    const used = Object.values(starters).flatMap((starter) => fieldsInUse(starter.design).filter((name) => !name.includes('[].')));
    expect([...new Set(used)].filter((name) => !byName(name))).toEqual([]);
  });

  it('are the WHMCS list and its own', () => {
    expect(workspace.mergeFields.length).toBeGreaterThan(whmcsMergeFields.length);
    expect(byName('client_first_name').unconfirmed).toBeUndefined();
    expect(byName('domain_name').unconfirmed).toBe(true);
  });

  // What the builder cannot show: card details are private, and these hold HTML.
  it.each(['client_cc_number', 'client_password', 'invoice_html_contents', 'signature', 'invoice_link'])('leave out %s', (name) => {
    expect(byName(name)).toBeUndefined();
  });

  it('can all be put into one template, which then builds with their examples', async () => {
    const design: Design = structuredClone(STARTERS.blank.design);
    design.fields = offered.reduce<DesignField[]>(add, design.fields);
    const sample: Record<string, unknown> = { customer: { firstName: 'Sara' } };
    for (const field of offered) sample[field.name] = field.example;
    design.root.children![1]!.children!.push({
      block: 'Text',
      props: { text: offered.filter((f) => f.type === 'text' || f.type === 'url').map((f) => ({ field: f.name })) },
    });
    const directory = join(temporary, 'all');
    mkdirSync(directory);
    writeFileSync(join(directory, 'design.json'), JSON.stringify(design));
    writeFileSync(join(directory, 'sample.json'), JSON.stringify(sample));
    const compiled = await compile(await loader.load(directory), defaultDesignSystem);
    expect(compiled.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(designSchema(parseDesign(design).fields).safeParse(sample).error).toBeUndefined();
    expect(fill(compiled, sample).text).toContain('srv1042.example.com');
  });
});

describe('putting a merge field into a template', () => {
  it('adds it under its own name, once', () => {
    const once = add([], byName('invoice_num'));
    expect(once).toEqual([{ name: 'invoice_num', type: 'text' }]);
    expect(add(once, byName('invoice_num'))).toBe(once);
  });

  it('adds a list with the parts of its entries', () => {
    expect(add([], byName('invoice_items'))[0]).toEqual({
      name: 'invoice_items',
      type: 'list',
      fields: [
        { name: 'description', type: 'text' },
        { name: 'amount', type: 'text' },
      ],
    });
  });

  it.each<[string, DesignField[]]>([
    ['a field of another kind', [{ name: 'whmcs_url', type: 'text' }]],
    ['a group of fields', [{ name: 'whmcs_url.path', type: 'text' }]],
  ])('refuses one whose name is already %s', (_, fields) => {
    expect(withMergeField(fields, byName('whmcs_url'))).toEqual({ error: expect.stringContaining('"whmcs_url"') });
  });
});

describe('a merge field in workspace.ts', () => {
  const field = { name: 'a', label: 'A', type: 'text', example: 'x' };
  it.each([
    [[field, field], /listed twice/],
    [[{ ...field, type: 'boolean' }], /mergeFields\.0\.fields\.0\.example/],
    [[{ ...field, name: 'a b' }], /mergeFields\.0\.fields\.0\.name/],
    [[{ ...field, type: 'list', example: [] }], /parts of its entries/],
  ])('is checked: %j', (fields, message) => {
    expect(() => parseWorkspace({ name: 'x', mergeFields: [{ name: 'G', fields }] }, 'x')).toThrow(message);
  });
});
