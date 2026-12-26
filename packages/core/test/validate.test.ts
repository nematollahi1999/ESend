import { describe, expect, it } from 'vitest';
import { toFields } from '@mail/core';
import { field, z } from '@mail/core/schema';
import { validateTokens } from '../src/validate.ts';

const fields = toFields(
  z.object({
    name: z.string(),
    url: field.url(),
    body: field.html(),
    paid: z.boolean(),
    customer: z.object({ email: z.string() }),
    items: z.array(z.object({ title: z.string(), done: z.boolean() })),
  }),
);
const check = (html: string, subject = '') =>
  validateTokens(fields, { html, text: '', subject, preview: '' }).map((d) => d.message).join('\n');

describe('tokens are checked against the schema', () => {
  it('accepts correct use', () => {
    expect(
      check(
        '<a href="[[v:url]]">[[v:customer.email]]</a><a href="https://x.test/?n=[[v:name]]">[[v:body]]</a>' +
          '<!--tpl:if paid--><!--tpl:/if--><!--tpl:each items item-->[[v:item.title]][[v:name]]<!--tpl:if item.done--><!--tpl:/if--><!--tpl:/each-->',
      ),
    ).toBe('');
  });

  it.each([
    ['an unknown field', '[[v:nickname]]', 'Unknown field "nickname"'],
    ['an unknown item field', '<!--tpl:each items item-->[[v:item.price]]<!--tpl:/each-->', 'Unknown field "item.price"'],
    ['a loop variable outside its loop', '[[v:item.title]]', 'Unknown field "item.title"'],
    ['a condition on text', '<!--tpl:if name--><!--tpl:/if-->', 'needs a true/false field'],
    ['a loop over text', '<!--tpl:each name x--><!--tpl:/each-->', 'needs a list'],
    ['a loop in a loop', '<!--tpl:each items a--><!--tpl:each items b--><!--tpl:/each--><!--tpl:/each-->', 'one level deep'],
    ['a loop variable named like a field', '<!--tpl:each items name--><!--tpl:/each-->', 'same name as a field'],
    ['an unclosed condition', '<!--tpl:if paid-->', 'never closed'],
    ['a printed true/false field', '[[v:paid]]', 'Use it with <If>'],
    ['a printed list', '[[v:items]]', 'cannot be printed'],
    ['text used as a link', '<a href="[[v:name]]">x</a>', 'field.url()'],
    ['text used as an image address', '<img src="[[v:name]]">', 'field.url()'],
    ['a value after javascript:', '<a href="javascript:[[v:name]]">x</a>', 'field.url()'],
    ['a link in Outlook markup', '<!--[if mso]><v:rect href="[[v:name]]"><![endif]-->', 'field.url()'],
    ['a value in a style', '<p style="color: [[v:name]]">x</p>', 'style attribute'],
    ['a value in the <style> block', '<style>.r1{background-image:url([[v:url]])}</style>', '<style>'],
    ['html in an attribute', '<p title="[[v:body]]">x</p>', 'inside an attribute'],
    ['html in Outlook markup', '<!--[if mso]><p>[[v:body]]</p><![endif]-->', 'Outlook'],
    ['a condition in Outlook markup', '<!--[if mso]><!--tpl:if paid-->x<!--tpl:/if--><![endif]-->', 'Outlook'],
  ])('refuses %s', (_, html, expected) => {
    expect(check(html)).toContain(expected);
  });

  it('refuses an html field in the subject', () => {
    expect(check('', '[[v:body]]')).toContain('cannot be used in the subject');
  });
});

describe('schemas', () => {
  it('refuses numbers, because apps send finished text', () => {
    expect(() => toFields(z.object({ total: z.number() }))).toThrow(/"total".*finished text/);
  });

  it('refuses a list inside a list', () => {
    const schema = z.object({ a: z.array(z.object({ b: z.array(z.object({ c: z.string() })) })) });
    expect(() => toFields(schema)).toThrow(/one level deep/);
  });

  it('refuses a list of plain strings', () => {
    expect(() => toFields(z.object({ tags: z.array(z.string()) }))).toThrow(/list must hold objects/);
  });
});

describe('a large email', () => {
  // The renderer of the web app serves everyone on one thread. A design of the size the
  // server accepts must not hold it for minutes: each token is looked up among all the
  // attributes of the email.
  it('is checked in a time that grows with its size, not with its square', () => {
    const html = '<a href="https://x.test/">[[v:name]]</a>'.repeat(20_000);
    const started = performance.now();
    expect(check(html)).toBe('');
    expect(check('<a href="[[v:name]]">x</a>' + html)).toContain('field.url()');
    expect(check(html + '<a style="[[v:name]]">x</a>')).toContain('style attribute');
    expect(performance.now() - started).toBeLessThan(5_000);
  });
});
