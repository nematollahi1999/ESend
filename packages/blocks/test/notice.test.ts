// A notice's title in the plain-text version, which is made without the styles.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { load } from 'cheerio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile, defaultDesignSystem, fill } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';

const root = join(import.meta.dirname, '../../..');
const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));
let loader: Loader;
let email: ReturnType<typeof fill>;

const notice = (variant: string) => ({
  block: 'Notice',
  props: { variant, title: `Title of ${variant}`, text: [{ text: `Words of ${variant}.` }] },
});

beforeAll(async () => {
  loader = await createLoader(root);
  const design = {
    version: '1.0.0',
    title: 'Notices',
    subject: [{ text: 'Notices' }],
    preview: [{ text: 'Notices' }],
    fields: [],
    root: { block: 'Container', children: [{ block: 'Section', children: ['note', 'tint', 'help', 'danger'].map(notice) }] },
  };
  writeFileSync(join(temporary, 'design.json'), JSON.stringify(design));
  writeFileSync(join(temporary, 'sample.json'), '{}');
  mkdirSync(join(temporary, 'out'));
  const compiled = await compile(await loader.load(temporary), defaultDesignSystem);
  expect(compiled.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  email = fill(compiled, {});
});
afterAll(async () => {
  await loader.close();
  rmSync(temporary, { recursive: true, force: true });
});

describe('a notice with a title, in plain text', () => {
  it.each(['note', 'tint', 'danger'])('has the title of a %s notice on a line of its own', (variant) => {
    expect(email.text).toContain(`Title of ${variant}\nWords of ${variant}.`);
  });

  it('keeps the title of a help notice in the same sentence, after a space', () => {
    expect(email.text).toContain('Title of help Words of help.');
  });

  // Classic Outlook does not lay out an inline element as a block because a style says so.
  it('does not depend on a style to put the warning title on its own line', () => {
    const $ = load(email.html);
    const title = $('strong').filter((_, element) => $(element).text() === 'Title of danger');
    expect(title.parent().is('div')).toBe(true);
    expect(title.attr('style') ?? '').not.toContain('display');
  });
});
