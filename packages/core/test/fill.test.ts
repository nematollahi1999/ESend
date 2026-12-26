import { describe, expect, it } from 'vitest';
import { fill, FillError, toFields, type Fillable } from '@mail/core';
import { defineSchema, field, z } from '@mail/core/schema';

const schema = toFields(
  defineSchema(
    z.object({
      name: z.string(),
      nickname: z.string().optional(),
      note: field.html().optional(),
      url: field.url(),
      paid: z.boolean(),
      items: z.array(z.object({ description: z.string() })),
    }),
  ),
);

const compiled: Fillable = {
  schema,
  html: '<p title="[[v:name]]">[[v:name]][[v:nickname]]</p>[[v:note]]<a href="[[v:url]]">x</a><!--tpl:if paid-->PAID<!--tpl:else-->DUE<!--tpl:/if--><ul><!--tpl:each items item--><li>[[v:item.description]]</li><!--tpl:/each--></ul>',
  text: 'Hi [[v:name]]\n<!--tpl:if paid-->\nPaid\n<!--tpl:else-->\nDue\n<!--tpl:/if-->\n<!--tpl:each items item-->\n- [[v:item.description]]\n<!--tpl:/each-->\nBye',
  subject: 'For [[v:name]]',
  preview: '[[v:name]]',
};

// PRD section 9: the shared test data.
const hard = `<b> & "double" 'single' {braces} $5 $& $1 سلام`;
const data = { name: hard, url: 'https://example.com/?a=1&b="2"', paid: false, items: [{ description: hard }, { description: '[[v:url]] <!--tpl:/each-->' }] };

describe('fill', () => {
  it('escapes every value in HTML', () => {
    const { html } = fill(compiled, data);
    const escaped = '&lt;b&gt; &amp; &quot;double&quot; &#39;single&#39; {braces} $5 $&amp; $1 سلام';
    expect(html).toContain(`<p title="${escaped}">${escaped}</p>`);
    expect(html).toContain('href="https://example.com/?a=1&amp;b=&quot;2&quot;"');
  });

  it('never reads tokens inside the data', () => {
    expect(fill(compiled, data).text).toContain('- [[v:url]] <!--tpl:/each-->');
  });

  it('does not escape plain text, subject or preview', () => {
    const filled = fill(compiled, data);
    expect(filled.text).toContain(`Hi ${hard}\nDue\n- ${hard}\n`);
    expect(filled.subject).toBe(`For ${hard}`);
    expect(filled.preview).toBe(hard);
  });

  it('removes line breaks from the subject', () => {
    expect(fill(compiled, { ...data, name: 'A\r\nBcc: x\u2028y' }).subject).toBe('For A Bcc: x y');
  });

  it('handles an empty list, a true condition and a missing optional field', () => {
    const filled = fill(compiled, { ...data, name: 'Sara', paid: true, items: [] });
    expect(filled.html).toContain('<p title="Sara">Sara</p><a');
    expect(filled.html).toContain('PAID<ul></ul>');
    expect(filled.text).toBe('Hi Sara\nPaid\nBye');
  });

  it('inserts an html field as it is, and as text in the plain version', () => {
    const withNote = { ...compiled, text: '[[v:note]]' };
    const filled = fill(withNote, { ...data, note: '<em>Hello</em> &amp; bye' });
    expect(filled.html).toContain('<em>Hello</em> &amp; bye');
    expect(filled.text).toBe('Hello & bye');
  });

  it.each(['https://example.com/', 'mailto:a@example.com', 'tel:+15550100'])('accepts %s', (url) => {
    expect(() => fill(compiled, { ...data, url })).not.toThrow();
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'http://example.com/', '//example.com', ' https://example.com', 'https://a b', 'java\nscript:x', ''])(
    'refuses the URL %j',
    (url) => {
      expect(() => fill(compiled, { ...data, url })).toThrow(/"url"/);
    },
  );

  it('names every bad field and never repeats the data', () => {
    const bad = { url: 'https://example.com/', paid: 'secret-value', items: [{ description: 5 }] };
    let problem: unknown;
    try {
      fill(compiled, bad);
    } catch (e) {
      problem = e;
    }
    expect(problem).toBeInstanceOf(FillError);
    expect((problem as FillError).issues.map((i) => i.path)).toEqual(['name', 'paid', 'items[0].description']);
    expect((problem as FillError).message).not.toContain('secret-value');
  });

  it('does not take values from the object prototype', () => {
    const fields = toFields(z.object({ constructor: z.string().optional() }));
    const filled = fill({ schema: fields, html: '[[v:constructor]]', text: '', subject: '', preview: '' }, {});
    expect(filled.html).toBe('');
  });
});

// The web app fills on the one thread that draws everyone's emails, with data of up to 1 MB.
describe('data that would fill more than memory', () => {
  const one = (html: string, fields: Parameters<typeof toFields>[0]): Fillable => ({ schema: toFields(fields), html, text: '', subject: '', preview: '' });

  it('is refused, without building it first', () => {
    // A long value written many times: three billion characters.
    const long = one('[[v:big]]'.repeat(2_000), z.object({ big: z.string() }));
    expect(() => fill(long, { big: '<'.repeat(500_000) })).toThrow('too large');
    // A long list, with much written for each entry.
    const list = one(`<!--tpl:each items item-->${'x'.repeat(2_000)}<!--tpl:/each-->`, z.object({ items: z.array(z.object({})) }));
    expect(() => fill(list, { items: Array.from({ length: 100_000 }, () => ({})) })).toThrow('too large');
  });

  it('still fills a long email', () => {
    const list = one('<!--tpl:each items item--><li>[[v:item.name]]</li><!--tpl:/each-->', z.object({ items: z.array(z.object({ name: z.string() })) }));
    const items = Array.from({ length: 2_000 }, () => ({ name: 'n'.repeat(100) }));
    expect(fill(list, { items }).html.length).toBeGreaterThan(200_000);
  });

  it('takes a time that grows with the list, not with all else in the data as well', () => {
    const list = one('<!--tpl:each items item-->[[v:item.a]]<!--tpl:/each-->', z.object({ items: z.array(z.object({ a: z.string() })) }));
    const wide: Record<string, unknown> = { items: Array.from({ length: 20_000 }, () => ({ a: 'x' })) };
    // Data may hold more than the template asks for.
    for (let i = 0; i < 20_000; i++) wide[`unused${i}`] = 1;
    const started = performance.now();
    expect(fill(list, wide).html).toHaveLength(20_000);
    expect(performance.now() - started).toBeLessThan(5_000);
  });

  it('names only the first of very many wrong values', () => {
    const list = one('', z.object({ items: z.array(z.object({ a: z.string(), b: z.string(), c: z.string() })) }));
    let thrown: unknown;
    try {
      fill(list, { items: Array.from({ length: 100_000 }, () => ({})) });
    } catch (problem) {
      thrown = problem;
    }
    expect(thrown).toBeInstanceOf(FillError);
    expect((thrown as FillError).issues).toHaveLength(100);
    expect((thrown as FillError).issues[0]).toEqual({ path: 'items[0].a', problem: 'is missing' });
  });
});
