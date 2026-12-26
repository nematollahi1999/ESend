// Data fields in the short lines of an email: titles, captions, column headings, link words
// and the description of a picture, not only in the longer texts.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile, defaultDesignSystem, exportTemplate, fill, type Compiled } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { checkDesign, fieldsInUse, parseDesign, renameField, type Design, type Words } from '@mail/blocks/design/model';

const root = join(import.meta.dirname, '../../..');
const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));
let loader: Loader;

/** Every place that used to take typed words only. */
const PLACES = [
  'badge', 'header', 'alt', 'caption', 'table', 'column', 'listcolumn', 'notice', 'linklabel', 'extratitle', 'linkwords', 'notetitle', 'notelabel',
];
const named = (place: string): Words => [{ text: `${place}: ` }, { field: place }];

const design = (): Design => ({
  version: '1.0.0',
  title: 'Words',
  subject: [{ text: 'Words' }],
  preview: [{ text: 'Words' }],
  fields: [
    ...PLACES.map((name) => ({ name, type: 'text' as const })),
    { name: 'page', type: 'url' },
    { name: 'lines', type: 'list', fields: [{ name: 'name', type: 'text' }] },
  ],
  root: {
    block: 'Container',
    children: [
      { block: 'Header', props: { title: named('header'), badge: named('badge') } },
      {
        block: 'Section',
        children: [
          { block: 'Image', props: { src: { url: 'https://example.com/a.png' }, alt: named('alt') } },
          { block: 'CodeBox', props: { text: [{ text: '1' }], caption: named('caption') } },
          { block: 'Table', props: { title: named('table'), columns: [{ label: named('column') }], rows: [{ cells: [{ value: [{ text: 'x' }] }] }] } },
          { block: 'Table', props: { source: 'list', items: 'lines', columns: [{ field: 'name', label: named('listcolumn') }] } },
          { block: 'Notice', props: { title: named('notice'), text: [{ text: 'x' }], link: { field: 'page' }, linkLabel: named('linklabel'), extraTitle: named('extratitle'), extra: [{ text: 'x' }] } },
          {
            block: 'Links',
            props: { links: [{ label: named('linkwords'), url: { field: 'page' } }], noteTitle: named('notetitle'), note: [{ text: 'x' }], noteLabel: named('notelabel'), noteLink: { url: 'https://example.com/b' } },
          },
        ],
      },
    ],
  },
});

const data = {
  ...Object.fromEntries(PLACES.map((place) => [place, `value-of-${place}`])),
  alt: 'A "quoted" <name>',
  page: 'https://example.com/from-the-app',
  lines: [{ name: 'one' }],
};

let compiled: Compiled;
beforeAll(async () => {
  loader = await createLoader(root);
  const directory = join(temporary, 'words');
  mkdirSync(directory);
  writeFileSync(join(directory, 'design.json'), JSON.stringify(design()));
  writeFileSync(join(directory, 'sample.json'), JSON.stringify(data));
  compiled = await compile(await loader.load(directory), defaultDesignSystem);
});
afterAll(async () => {
  await loader.close();
  rmSync(temporary, { recursive: true, force: true });
});

describe('a field in a short line', () => {
  it('is a design that parses, checks and builds', () => {
    const parsed = parseDesign(design());
    expect(checkDesign(parsed)).toEqual([]);
    expect(compiled.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('is filled, in the email and in its plain text', () => {
    const { html, text } = fill(compiled, data);
    for (const place of PLACES.filter((p) => p !== 'alt')) {
      expect(html, place).toContain(`${place}: value-of-${place}`);
      expect(text.toLowerCase(), place).toContain(`value-of-${place}`);
    }
    expect(html).toContain('alt="alt: A &quot;quoted&quot; &lt;name&gt;"');
    expect(html).toContain('href="https://example.com/from-the-app"');
    expect(html + text).not.toContain('[[v:');
  });

  it.each(['smarty', 'handlebars', 'liquid'] as const)('is written for the app in a %s export', (language) => {
    const { html } = exportTemplate(compiled, { language });
    for (const place of PLACES) expect(html, place).toMatch(new RegExp(`${place}: \\{\\{?[^}]*\\b${place}\\b[^}]*\\}`));
    expect(html).not.toContain('[[v:');
  });

  it('counts as used, so it cannot be deleted', () => {
    expect(fieldsInUse(design())).toEqual(expect.arrayContaining([...PLACES, 'page', 'lines']));
  });

  it('follows its field to a new name', () => {
    let changed = design();
    for (const place of [...PLACES, 'page']) changed = renameField(changed, place, `${place}2`);
    expect(fieldsInUse(changed).filter((name) => !name.startsWith('lines')).every((name) => name.endsWith('2'))).toBe(true);
    expect(checkDesign(changed)).toEqual([]);
  });

  it('is reported when the field does not exist', () => {
    const changed = design();
    changed.fields = changed.fields.filter((f) => f.name !== 'column');
    expect(checkDesign(changed).map((p) => p.message)).toContain('The field "column" does not exist. Add it under Data fields.');
  });

  it('cannot carry a typed token', () => {
    const changed = design();
    changed.root.children![0]!.props!.badge = [{ text: '[[v:secret]]' }];
    expect(() => parseDesign(changed)).toThrow('Typed text cannot contain');
  });

  it('leaves a design saved with plain words as it is', () => {
    const saved = design();
    saved.root.children![0]!.props = { title: 'Typed title', badge: 'Typed badge' };
    expect(parseDesign(saved).root.children![0]!.props).toEqual({ title: 'Typed title', badge: 'Typed badge' });
  });
});
