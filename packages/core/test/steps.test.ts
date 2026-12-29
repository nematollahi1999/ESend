// Each step of PRD section 7 on its own.
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { designCss, type LoadedTemplate } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { buildCss, flattenCss } from '../src/css/stylesheet.ts';
import { checkClassRules, checkInlineStyles } from '../src/pipeline/check.ts';
import { collectClasses } from '../src/pipeline/classes.ts';
import { resolveElements } from '../src/pipeline/elements.ts';
import { inlineCss } from '../src/pipeline/inline.ts';
import { removeMarkerComments } from '../src/pipeline/markers.ts';
import { buildMediaCss, renameClasses } from '../src/pipeline/media.ts';
import { renderTemplate } from '../src/pipeline/render.ts';
import { splitCss } from '../src/pipeline/split.ts';
import { toPlainText } from '../src/pipeline/text.ts';
import { wrapDocument } from '../src/pipeline/wrap.ts';
import { designSystem as jumpDesign } from '../../../workspaces/jump/design-system.ts';

const root = join(import.meta.dirname, '../../..');
let loader: Loader;
let invoice: LoadedTemplate;
beforeAll(async () => {
  loader = await createLoader(root);
  invoice = await loader.load('workspaces/jump/templates/invoice');
});
afterAll(() => loader.close());

describe('1 load', () => {
  it('returns the component, schema, meta and sample', () => {
    expect(invoice.name).toBe('invoice');
    expect(typeof invoice.component).toBe('function');
    expect(invoice.schema.safeParse(invoice.sample).success).toBe(true);
    expect(invoice.meta.subject).toContain('[[v:invoice.number]]');
  });

  it('names the missing file', async () => {
    await expect(loader.load('packages/core/test/fixtures')).rejects.toThrow('has no template.svelte');
  });
});

describe('2 render', () => {
  it('gives the blocks the design system', () => {
    const html = renderTemplate(invoice, { ...jumpDesign, brand: { ...jumpDesign.brand, name: 'Another Name' } });
    expect(html).toContain('Another Name');
  });
});

describe('3 remove markers', () => {
  it('keeps only tokens and Outlook comments', () => {
    const outlook = '<!--[if mso]>a<![endif]--><!--[if !mso]><!-->b<!--<![endif]-->';
    const tokens = '<!--tpl:if x--><!--tpl:/if-->';
    expect(removeMarkerComments(`<!--[--><!----><!--1abc--><!--]-->${tokens}${outlook}<!--[0-->`)).toBe(tokens + outlook);
  });
});

describe('4 collect classes and build CSS', () => {
  it('finds each class once and builds CSS with the design system', async () => {
    const classes = collectClasses('<p class="a bg-brand"></p><p class="bg-brand"></p>');
    expect(classes).toEqual(['a', 'bg-brand']);
    const css = await buildCss(classes, designCss(jumpDesign));
    expect(css).toContain('--color-brand: #2bab89');
    expect(css).toContain('.bg-brand');
  });
});

describe('5 flatten', () => {
  it('unwraps layers, records @property and replaces theme variables', () => {
    const flat = flattenCss(`
      @layer theme { :root, :host { --space: 4px; } }
      @layer utilities { .a { padding: calc(var(--space) * 2); @supports (x: y) { padding: 0; } } }
      @property --tw-border-style { syntax: "*"; inherits: false; initial-value: solid; }`);
    expect(flat.css).not.toMatch(/@layer|@supports|@property|:root/);
    expect(flat.css).toContain('calc(4px * 2)');
    expect(flat.initial.get('--tw-border-style')).toBe('solid');
  });
});

describe('6 inline', () => {
  it('copies only plain class rules onto elements', () => {
    const css = splitCss('.a { color: red } @media (width >= 40rem) { .a { color: blue } }');
    expect(inlineCss('<p class="a">x</p>', css.inline)).toBe('<p class="a" style="color: red;">x</p>');
    expect(css.rules.map((r) => [r.className, r.media])).toEqual([['a', []], ['a', ['(width >= 40rem)']]]);
  });
});

describe('7 resolve elements', () => {
  it('resolves values and adds bgcolor and width', () => {
    const { html, diagnostics } = resolveElements(
      '<table style="width: 50%; background-color: oklch(0% 0 0); padding-inline: 1rem"></table>',
      new Map(),
    );
    expect(html).toBe(
      '<table style="width: 50%; background-color: #000000; padding-left: 16px; padding-right: 16px;" bgcolor="#000000" width="50%"></table>',
    );
    expect(diagnostics).toEqual([]);
  });
});

describe('8 media queries', () => {
  const rules = splitCss('@media (width >= 40rem) { .sm\\:px-10 { padding-inline: 2.5rem } }').rules;

  it('writes short class names with !important', () => {
    expect(buildMediaCss(rules, new Map()).css).toBe(
      '@media (min-width: 640px){.r1{padding-left:40px !important;padding-right:40px !important}}',
    );
  });

  it('renames classes in the HTML and drops the rest', () => {
    const { renames } = buildMediaCss(rules, new Map());
    expect(renameClasses('<p class="sm:px-10 gone">x</p><p class="gone">y</p>', renames)).toBe('<p class="r1">x</p><p>y</p>');
  });
});

describe('9 check', () => {
  it.each([
    ['flex', 'display: flex', 'Row and Column'],
    ['grid', 'display: grid', 'Row and Column'],
    ['gap-2', 'gap: 8px', 'Spacer'],
    ['absolute', 'position: absolute', 'positioning'],
    ['rotate-45', 'rotate: 45deg', 'transforms'],
    ['blur', 'filter: blur(1px)', 'filters'],
    ['animate-spin', 'animation: spin 1s', 'animation'],
    ['[--x:1]', '--x: 1', 'CSS variables'],
  ])('refuses %s and names it', (name, declaration, advice) => {
    const [prop, value] = declaration.split(': ') as [string, string];
    const [found] = checkClassRules([{ className: name, selector: '.x', media: [], declarations: [{ prop, value }] }]);
    expect(found).toMatchObject({ severity: 'error' });
    expect(found!.message).toContain(`"${name}"`);
    expect(found!.message).toContain(advice);
  });

  it('refuses space-y by name', () => {
    const rules = [{ className: 'sm:space-y-4', selector: ':where(.a > b)', media: [], declarations: [] }];
    expect(checkClassRules(rules)[0]!.message).toContain('Spacer');
  });

  it('checks styles written by hand', () => {
    expect(checkInlineStyles('<div style="gap: 1px">x</div>')[0]).toMatchObject({ severity: 'error' });
    expect(checkInlineStyles('<div style="color: red">x</div>')).toEqual([]);
  });
});

describe('10 wrap', () => {
  it('sets language, direction, color-scheme and hidden preview text, all escaped', () => {
    const html = wrapDocument(
      { body: '<p>b</p>', title: 'A & B', preview: '<peek>', mediaCss: '', lang: 'fa', dir: 'rtl' },
      jumpDesign,
    );
    expect(html).toMatch(/^<!DOCTYPE html>\n<html lang="fa" dir="rtl"/);
    expect(html).toContain('<meta name="color-scheme" content="light">');
    expect(html).toContain('<title>A &amp; B</title>');
    expect(html).toMatch(/<div style="display: none;[^"]*">&lt;peek&gt;<\/div>\n<p>b<\/p>/);
    expect(html).not.toContain('<style>');
  });
});

describe('11 plain text', () => {
  it('keeps loop and condition tokens and leaves characters unescaped', () => {
    const body =
      '<table><tbody><!--tpl:each items item--><tr><td>[[v:item.a]]</td></tr><!--tpl:/each--></tbody></table>' +
      '<!--tpl:if paid--><p>&lt;b&gt; &amp; {x}</p><!--tpl:/if--><!--[if mso]>hidden<![endif]-->';
    expect(toPlainText(body)).toBe(
      '<!--tpl:each items item-->\n[[v:item.a]]\n<!--tpl:/each-->\n\n<!--tpl:if paid-->\n\n<b> & {x}\n\n<!--tpl:/if-->',
    );
  });
});

describe('11 plain text, headings', () => {
  it.each(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])('leaves the tokens in <%s> as they are', (tag) => {
    expect(toPlainText(`<${tag}>Hi [[v:customer.firstName]]</${tag}>`)).toBe('Hi [[v:customer.firstName]]');
  });
});

describe('11 plain text, links', () => {
  it('leaves out the address of a link that has no words, such as a linked logo', () => {
    const body = '<p><a href="https://x.test/"><img src="a.png" alt=""></a> <a href="https://x.test/">Name</a></p>';
    expect(toPlainText(body)).toBe('Name https://x.test/');
  });

  it('gives an address once when it is also the words of its link', () => {
    const body =
      '<p>Copy <a href="[[v:url]]">\n <!--x-->[[v:url]] </a></p>' +
      '<p>Write to <a href="mailto:help@x.test">help@x.test</a>, call <a href="tel:+441234">+441234</a></p>' +
      '<p><a href="https://x.test/a"><span>https://x.test/</span><span>a</span></a></p>';
    expect(toPlainText(body)).toBe('Copy [[v:url]]\n\nWrite to help@x.test, call +441234\n\nhttps://x.test/a');
  });

  it('keeps the address of a link whose words only hold it, or are a part of it', () => {
    const body = '<p><a href="https://x.test/a">See https://x.test/a</a></p><p><a href="https://x.test">x.test</a></p>';
    expect(toPlainText(body)).toBe('See https://x.test/a https://x.test/a\n\nx.test https://x.test');
  });
});
