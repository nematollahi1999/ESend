// The syntax of each language (PRD section 6) and the rules for field mappings.
import { describe, expect, it } from 'vitest';
import { ExportError, exportTemplate, toFields, type Compiled, type Language, type Mapping } from '@mail/core';
import { field, z } from '@mail/core/schema';

const schema = toFields(
  z.object({
    customer: z.object({ firstName: z.string() }),
    nickname: z.string().optional(),
    note: field.html().optional(),
    paid: z.boolean(),
    vip: z.boolean().optional(),
    items: z.array(z.object({ name: z.string() })),
  }),
);

const compiled = (parts: Partial<Pick<Compiled, 'html' | 'text' | 'subject' | 'preview'>>): Compiled => ({
  name: 'sample',
  version: '2.1.0',
  html: '<body></body>',
  text: '',
  subject: '',
  preview: '',
  schema,
  diagnostics: [],
  ...parts,
});

const source = compiled({
  html: '<body>[[v:customer.firstName]][[v:note]]<!--tpl:if paid-->a<!--tpl:else-->b<!--tpl:/if--><!--tpl:each items item--><i>[[v:item.name]]</i><!--tpl:/each--></body>',
  text: '[[v:customer.firstName]]\n[[v:note]]',
  subject: '[[v:customer.firstName]]',
});

describe('the syntax of each language', () => {
  it.each([
    [
      'smarty',
      "{$customer.firstName|escape:'html'}{$note}<!--{if $paid}-->a<!--{else}-->b<!--{/if}--><!--{foreach $items as $item}--><i>{$item.name|escape:'html'}</i><!--{/foreach}-->",
      '{$customer.firstName}',
    ],
    [
      'handlebars',
      '{{customer.firstName}}{{{note}}}<!--{{#if paid}}-->a<!--{{else}}-->b<!--{{/if}}--><!--{{#each items as |item|}}--><i>{{item.name}}</i><!--{{/each}}-->',
      '{{{customer.firstName}}}',
    ],
    [
      'liquid',
      '{{ customer.firstName | escape }}{{ note }}<!--{% if paid %}-->a<!--{% else %}-->b<!--{% endif %}--><!--{% for item in items %}--><i>{{ item.name | escape }}</i><!--{% endfor %}-->',
      '{{ customer.firstName | strip_newlines }}',
    ],
  ] as const)('%s', (language, html, subject) => {
    const exported = exportTemplate(source, { language });
    expect(exported.html).toBe(`<body>\n<!--template: sample 2.1.0-->${html}</body>`);
    expect(exported.subject).toBe(subject);
  });

  it('leaves an html field out of the plain text and says which', () => {
    const exported = exportTemplate(source, { language: 'handlebars' });
    expect(exported.text).toBe('{{{customer.firstName}}}\n');
    expect(exported.warnings.join()).toContain('"note"');
  });

  it('wraps <style> so that Smarty leaves it alone', () => {
    const exported = exportTemplate(compiled({ html: '<body><style>.a{color:red}</style></body>' }), { language: 'smarty' });
    expect(exported.html).toContain('{literal}<style>.a{color:red}</style>{/literal}');
  });
});

const fails = (language: Language, mapping: Mapping) => {
  try {
    exportTemplate(source, { language, mapping });
  } catch (problem) {
    expect(problem).toBeInstanceOf(ExportError);
    return (problem as ExportError).message;
  }
  throw new Error('The export did not fail.');
};

const complete: Mapping = { 'customer.firstName': 'first', paid: 'is_paid', items: 'rows' };

describe('field mappings', () => {
  it('accepts a mapping of every required field, and leaves unmapped optional ones empty', () => {
    const exported = exportTemplate(source, { language: 'liquid', mapping: complete });
    expect(exported.html).toContain('{{ first | escape }}<!--{% if is_paid %}-->');
    expect(exported.html).not.toContain('note');
  });

  it.each(['customer.firstName', 'paid', 'items'])('fails, naming it, when %s is missing', (name) => {
    const { [name]: _, ...rest } = complete;
    expect(fails('liquid', rest)).toContain(`"${name}"`);
  });

  it.each([
    ['an unknown key', { ...complete, 'customer.surname': 'x' }, 'customer.surname'],
    ['a name that is not a field name', { ...complete, paid: 'a}} {{b' }, 'paid'],
    ['a condition for a text field', { ...complete, 'customer.firstName': { condition: '1' } }, 'true/false'],
    ['a condition that closes the comment', { ...complete, paid: { condition: '1 --> x' } }, 'paid'],
    ['a condition with braces', { ...complete, paid: { condition: '$a}{php' } }, 'paid'],
    ['a name that clashes with the loop variable', { ...complete, paid: 'item.paid' }, 'item'],
  ])('refuses %s', (_, mapping, expected) => {
    expect(fails('smarty', mapping as Mapping)).toContain(expected);
  });

  it('refuses a condition expression for Handlebars', () => {
    expect(fails('handlebars', { ...complete, paid: { condition: 'status == 1' } })).toContain('Handlebars');
  });

  it('writes only the other branch for an unmapped optional condition', () => {
    const optional = compiled({ html: '<body><!--tpl:if vip-->yes<!--tpl:else-->no<!--tpl:/if--></body>' });
    const exported = exportTemplate(optional, { language: 'liquid', mapping: complete });
    expect(exported.html).toContain('no</body>');
    expect(exported.html).not.toContain('yes');
  });
});
