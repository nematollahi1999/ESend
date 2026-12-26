// The OperaVPS emails in use today, rebuilt from blocks: same merge fields, conditions and style.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile, fill } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { fieldsInUse, renameField, type Design } from '@mail/blocks/design/model';
import { starters } from '../../../workspaces/jump/starters.ts';
import { designSystem as jumpDesign } from '../../../workspaces/jump/design-system.ts';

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

type Name = 'otp' | 'invoice-created' | 'reinstall';
let count = 0;
async function build(name: Name) {
  const directory = join(temporary, `b${count++}`);
  mkdirSync(directory);
  writeFileSync(join(directory, 'design.json'), JSON.stringify(starters[name].design));
  writeFileSync(join(directory, 'sample.json'), JSON.stringify(starters[name].sample));
  const template = await loader.load(directory);
  return { template, compiled: await compile(template, jumpDesign) };
}

const MERGE_FIELDS: Record<Name, string[]> = {
  otp: ['browser', 'code', 'email', 'ip', 'os', 'request_date'],
  'invoice-created': [
    'client_first_name',
    'invoice_date_created',
    'invoice_date_due',
    'invoice_items',
    'invoice_items[].amount',
    'invoice_items[].description',
    'invoice_num',
    'invoice_url',
  ],
  reinstall: [
    'client_first_name',
    'is_admin_user',
    'is_root_user',
    'service_assigned_ips',
    'service_dedicated_ip',
    'service_domain',
    'service_next_due_date',
    'service_product_name',
    'service_url',
    'service_username',
  ],
};

describe.each(Object.keys(MERGE_FIELDS) as Name[])('%s', (name) => {
  it('uses the merge fields of the email it replaces', () => {
    expect(fieldsInUse(starters[name].design).toSorted()).toEqual(MERGE_FIELDS[name]);
  });

  it('builds in the house style', async () => {
    const { compiled } = await build(name);
    expect(compiled.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    for (const part of [
      '#2bab89',
      'max-width: 700px',
      'border-radius: 23px',
      'https://cdn.portino.app/gradient.svg',
      'https://cdn.portino.app/logo-dark.svg',
      'https://cdn.portino.app/divider.svg',
      "'DM Sans'",
      '47 Wharf Rd, N1 7GS, London, United Kingdom',
      'https://www.linkedin.com/company/operavps/',
      'https://dash.operavps.com/open-ticket/',
    ]) {
      expect(compiled.html).toContain(part);
    }
  });
});

describe('the conditions of the reinstall email', () => {
  it.each([
    ['is_admin_user', 'Critical Security Note'],
    ['is_root_user', 'SSH Access Information:'],
  ])('%s shows its part only when true', async (field, words) => {
    const { compiled, template } = await build('reinstall');
    for (const value of [true, false]) {
      const { html, text } = fill(compiled, { ...(template.sample as object), [field]: value });
      expect(html.includes(words)).toBe(value);
      expect(text.toLowerCase().includes(words.toLowerCase())).toBe(value);
    }
  });
});

describe('renaming a field', () => {
  it.each([
    ['reinstall', 'service_url'], // the link of a details row
    ['reinstall', 'service_domain'], // the value of a details row
    ['reinstall', 'is_root_user'], // the condition of a note under a link list
    ['otp', 'code'], // a code box
    ['invoice-created', 'invoice_num'],
  ] as const)('reaches every block of %s that uses %s', (name, field) => {
    const renamed = renameField(structuredClone(starters[name].design) as Design, field, 'renamed_field');
    expect(fieldsInUse(renamed)).not.toContain(field);
    expect(fieldsInUse(renamed)).toContain('renamed_field');
    expect(JSON.stringify(renamed)).not.toContain(`"field":"${field}"`);
  });

  it('reaches the second paragraph of a notice', () => {
    const design = structuredClone(starters.otp.design) as Design;
    const notice = { block: 'Notice' as const, props: { extra: [{ field: 'email' }] } };
    design.root.children!.push(notice);
    const renamed = renameField(design, 'email', 'renamed_field');
    expect(JSON.stringify(renamed)).not.toContain('"field":"email"');
  });
});
