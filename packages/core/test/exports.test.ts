// Phase 2 "done when": the same data through fill, Smarty, Handlebars and Liquid
// gives the same email.
import { join } from 'node:path';
import Handlebars from 'handlebars';
import { Liquid } from 'liquidjs';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  compile, exportFilled, exportTemplate, fill,
  type Compiled, type Language, type Mapping,
} from '@mail/core';
import { createLoader } from '@mail/core/loader';
import { normalizeHtml, normalizeText } from './normalize.ts';
import { BUILD_TIMEOUT, buildSmarty, renderSmarty } from './smarty.ts';
import { starters } from '../../../workspaces/jump/starters.ts';
import { designSystem as jumpDesign } from '../../../workspaces/jump/design-system.ts';

const root = join(import.meta.dirname, '../../..');
const fixture = (name: string) => join(import.meta.dirname, 'fixtures', name);
const templates = {
  invoice: join(root, 'workspaces/jump/templates/invoice'),
  'password-reset': join(root, 'workspaces/jump/templates/password-reset'),
  'every-block': fixture('every-block'),
  'loop-scope': fixture('loop-scope'),
  braces: fixture('braces'),
};

/** The starting points built from the newer blocks: rows, lists of links and conditional notes. */
const designs = ['otp', 'invoice-created', 'reinstall'] as const;
const names = [...Object.keys(templates), ...designs];

// PRD section 9: the shared test data.
const hard = `<b> & "double" 'single' {braces} {{two}} {% tag %} $5 $& \\ سلام`;
const url = 'https://example.com/i?a=1&b=2';
const invoice = (items: number, paid: boolean) => ({
  customer: { firstName: hard },
  invoice: { number: hard, total: '$54.00', dueDate: hard, url },
  items: Array.from({ length: items }, (_, i) => ({ description: `${i} ${hard}`, amount: '$1' })),
  paid,
});

/** The sample of a starting point, with the hard text in every text field. */
const hardened = (name: (typeof designs)[number], flags: boolean) => {
  const { design, sample } = starters[name];
  return Object.fromEntries(
    design.fields.map((field) => [
      field.name,
      field.type === 'boolean'
        ? flags
        : field.type === 'url'
          ? url
          : field.type === 'list'
            ? [{ description: hard, amount: hard }]
            : `${hard} ${String((sample as Record<string, unknown>)[field.name])}`,
    ]),
  );
};

const cases: Record<string, Record<string, unknown>[]> = {
  ...Object.fromEntries(designs.map((name) => [name, [hardened(name, true), hardened(name, false)]])),
  invoice: [invoice(2, false), invoice(0, true)],
  'password-reset': [{ customer: { firstName: hard }, reset: { url, expiresIn: hard } }],
  'every-block': [
    { name: hard, url, photo: url, note: '<em>Note</em> &amp; more', flag: true, rows: [{ title: hard, link: url, done: true }, { title: 'b', link: url, done: false }] },
    { name: 'Sara', url, photo: url, rows: [] },
  ],
  'loop-scope': [
    { name: hard, log: hard, customer: { firstName: hard }, flag: true, rows: [{ title: 'a', done: true }, { title: hard, done: false }] },
    { name: 'n', log: 'l', customer: { firstName: 'c' }, flag: false, rows: [{ title: 'a', done: false }] },
  ],
  braces: [{ name: hard, on: true }, { name: '}{', on: false }],
};

const compiled = new Map<string, Compiled>();
beforeAll(buildSmarty, BUILD_TIMEOUT);
beforeAll(async () => {
  const loader = await createLoader(root);
  const loaded = [
    ...Object.entries(templates).map(([name, directory]) => [name, () => loader.load(directory)] as const),
    ...designs.map((name) => [name, () => loader.design(name, starters[name].design, starters[name].sample)] as const),
  ];
  for (const [name, load] of loaded) {
    const result = await compile(await load(), jumpDesign);
    expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    compiled.set(name, result);
  }
  await loader.close();
});

interface Rendered {
  html: string;
  text: string;
  subject: string;
  preview: string;
}

const PARTS = ['html', 'text', 'subject', 'preview'] as const;

function run(language: Language, exported: Rendered, data: unknown): Rendered {
  if (language === 'smarty') {
    const results = renderSmarty(PARTS.map((part) => ({ template: exported[part], data })));
    return Object.fromEntries(
      PARTS.map((part, i) => {
        expect(results[i]!.error).toBeUndefined();
        return [part, results[i]!.output!];
      }),
    ) as unknown as Rendered;
  }
  const liquid = new Liquid();
  const render = (source: string) =>
    language === 'handlebars' ? Handlebars.compile(source)(data) : (liquid.parseAndRenderSync(source, data as object) as string);
  return { html: render(exported.html), text: render(exported.text), subject: render(exported.subject), preview: render(exported.preview) };
}

/** `fill` drops nothing, but an export cannot turn an html field into plain text. */
const withoutHtmlFields = (data: Record<string, unknown>) => ({ ...data, note: undefined });

function expectSame(actual: Rendered, name: string, data: Record<string, unknown>) {
  const filled = fill(compiled.get(name)!, data);
  expect(normalizeHtml(actual.html)).toEqual(normalizeHtml(filled.html));
  expect(normalizeText(actual.text)).toEqual(normalizeText(fill(compiled.get(name)!, withoutHtmlFields(data)).text));
  expect(actual.subject).toBe(filled.subject);
  expect(normalizeText(actual.preview)).toEqual(normalizeText(filled.preview));
}

describe.each(['smarty', 'handlebars', 'liquid'] as const)('%s export', (language) => {
  it.each(names)('gives the same email as fill: %s', (name) => {
    const exported = exportTemplate(compiled.get(name)!, { language });
    for (const data of cases[name]!) expectSame(run(language, exported, data), name, data);
  });

  it('works with a field mapping', () => {
    const paid = { smarty: '$invoice_status eq "Paid"', liquid: 'invoice_status == "Paid"', handlebars: undefined }[language];
    const mapping: Mapping = {
      'customer.firstName': 'client_first_name',
      'invoice.number': 'invoice_num',
      'invoice.total': 'invoice_total',
      'invoice.dueDate': 'invoice_date_due',
      'invoice.url': 'links.invoice',
      items: 'invoice_items',
      'items.description': 'desc',
      paid: paid ? { condition: paid } : 'is_paid',
    };
    const exported = exportTemplate(compiled.get('invoice')!, { language, mapping });
    for (const data of [invoice(2, false), invoice(1, true)]) {
      const theirs = {
        client_first_name: data.customer.firstName,
        invoice_num: data.invoice.number,
        invoice_total: data.invoice.total,
        invoice_date_due: data.invoice.dueDate,
        links: { invoice: data.invoice.url },
        invoice_items: data.items.map(({ description, amount }) => ({ desc: description, amount })),
        invoice_status: data.paid ? 'Paid' : 'Unpaid',
        is_paid: data.paid,
      };
      expectSame(run(language, exported, theirs), 'invoice', data);
    }
  });
});

describe('plain filled HTML', () => {
  it('is fill plus the version comment', () => {
    const data = invoice(1, false);
    const exported = exportFilled(compiled.get('invoice')!, data);
    expect(exported.html).toContain('<!--template: invoice 1.0.0-->');
    expect(exported.html.replace('\n<!--template: invoice 1.0.0-->', '')).toBe(fill(compiled.get('invoice')!, data).html);
    expect(exported.text).toBe(fill(compiled.get('invoice')!, data).text);
  });
});

