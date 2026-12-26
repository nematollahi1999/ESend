// Regression tests for PRD section 7, "Facts already tested".
import { join } from 'node:path';
import Handlebars from 'handlebars';
import { Liquid } from 'liquidjs';
import type { Component } from 'svelte';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportTemplate, toFields, type Compiled } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { z } from '@mail/core/schema';
import { BUILD_TIMEOUT, buildSmarty, renderSmarty } from './smarty.ts';
import { mso } from '@mail/core/outlook';
import { evaluateCalc } from '../src/css/calc.ts';
import { flattenCss } from '../src/css/stylesheet.ts';
import { inlineCss } from '../src/pipeline/inline.ts';
import { removeMarkerComments } from '../src/pipeline/markers.ts';

beforeAll(buildSmarty, BUILD_TIMEOUT);

let loader: Loader;
beforeAll(async () => {
  loader = await createLoader(join(import.meta.dirname, '../../..'));
});
afterAll(() => loader.close());

describe('fact 1: juice ignores CSS inside @layer', () => {
  const css = '@layer utilities { .a { color: red } }';

  it('applies nothing, with no error, to layered CSS', () => {
    expect(inlineCss('<p class="a">x</p>', css)).not.toContain('style=');
  });

  it('applies the styles once the layer is unwrapped', () => {
    expect(inlineCss('<p class="a">x</p>', flattenCss(css).css)).toContain('style="color: red;"');
  });
});

describe('fact 2: juice must not write table attributes', () => {
  it('writes no bgcolor, width or height from CSS', () => {
    const out = inlineCss('<table class="a"><tbody><tr><td class="a">x</td></tr></tbody></table>', '.a { background-color: var(--color-white); width: 10px; height: 10px }');
    expect(out).not.toMatch(/\s(bgcolor|width|height)=/);
  });
});

describe('fact 3: calc() leftovers are worked out', () => {
  it.each([
    ['calc(16px)', '16px'],
    ['calc(1.25 / .875)', '1.4286'],
    ['calc(1.25 / 0.875)', '1.4286'],
    ['calc(0.25rem * 4)', '16px'],
    ['calc(calc(0.25rem * 4) * calc(1 - 0))', '16px'],
    ['calc(1 / 2 * 100%)', '50%'],
    ['calc(infinity * 1px)', '9999px'],
    ['calc(100% - 4px)', 'calc(100% - 4px)'],
  ])('%s is %s', (input, output) => {
    expect(evaluateCalc(input)).toBe(output);
  });
});

describe('Outlook comments', () => {
  it('Svelte drops a comment written by hand, and keeps one sent through {@html}', async () => {
    const module = (await loader.server.ssrLoadModule(join(import.meta.dirname, 'fixtures/comments.svelte'))) as { default: Component };
    const { render } = (await loader.server.ssrLoadModule('svelte/server')) as typeof import('svelte/server');
    const html = removeMarkerComments(render(module.default).body);
    expect(html).not.toContain('by hand');
    expect(html).toContain('<!--[if mso]><td width="10"><![endif]-->');
  });

  it('escapes every setting placed inside them', () => {
    expect(mso`<a href="${'"><script>-->'}">`).toBe('<!--[if mso]><a href="&quot;&gt;&lt;script&gt;--&gt;"><![endif]-->');
  });

  it('are not touched by juice, so blocks write those styles themselves', () => {
    const html = '<!--[if mso]><p class="a">x</p><![endif]-->';
    expect(inlineCss(html, '.a { color: red }')).toBe(html);
  });
});

// Facts 4 to 6, which need the exports.
const exportSource: Compiled = {
  name: 'facts',
  version: '1.0.0',
  html: '<body><style>.a{color:red}</style><p>[[v:value]]</p><table><tbody><!--tpl:each rows row--><tr><td>[[v:row.n]]</td></tr><!--tpl:/each--></tbody></table></body>',
  text: '',
  subject: '',
  preview: '',
  schema: toFields(z.object({ value: z.string(), rows: z.array(z.object({ n: z.string() })) })),
  diagnostics: [],
};
const exportData = { value: '<b>', rows: [{ n: '1' }, { n: '2' }] };

describe('fact 4: only Handlebars escapes by default', () => {
  it('shows the difference', () => {
    expect(Handlebars.compile('{{value}}')(exportData)).toBe('&lt;b&gt;');
    expect(new Liquid().parseAndRenderSync('{{ value }}', exportData)).toBe('<b>');
    expect(renderSmarty([{ template: '{$value}', data: exportData }])[0]!.output).toBe('<b>');
  });

  it('is why the Smarty and Liquid exports add escaping', () => {
    const smarty = exportTemplate(exportSource, { language: 'smarty' }).html;
    const liquid = exportTemplate(exportSource, { language: 'liquid' }).html;
    expect(renderSmarty([{ template: smarty, data: exportData }])[0]!.output).toContain('<p>&lt;b&gt;</p>');
    expect(new Liquid().parseAndRenderSync(liquid, exportData)).toContain('<p>&lt;b&gt;</p>');
  });
});

describe('fact 5: compact CSS crashes Smarty', () => {
  it('fails without {literal} and renders in the export', () => {
    const exported = exportTemplate(exportSource, { language: 'smarty' }).html;
    const [bare, wrapped] = renderSmarty([
      { template: '<style>.a{color:red}</style>', data: {} },
      { template: exported, data: exportData },
    ]);
    expect(bare!.error).toBeDefined();
    expect(wrapped!.output).toContain('<style>.a{color:red}</style>');
  });
});

describe('fact 6: loop tags inside HTML comments work', () => {
  it.each(['smarty', 'handlebars', 'liquid'] as const)('%s', (language) => {
    const exported = exportTemplate(exportSource, { language }).html;
    expect(exported).toMatch(/<!--\{.*(each|for)/);
    const output =
      language === 'smarty'
        ? renderSmarty([{ template: exported, data: exportData }])[0]!.output!
        : language === 'handlebars'
          ? Handlebars.compile(exported)(exportData)
          : (new Liquid().parseAndRenderSync(exported, exportData) as string);
    expect(output.match(/<tr><td>\d<\/td><\/tr>/g)).toEqual(['<tr><td>1</td></tr>', '<tr><td>2</td></tr>']);
  });
});
