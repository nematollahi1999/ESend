// Regression tests for PRD section 7, "Facts already tested".
// Facts 4 to 6 concern Smarty, Handlebars and Liquid and arrive with the exports in Phase 2.
import { join } from 'node:path';
import type { Component } from 'svelte';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLoader, type Loader } from '@mail/core';
import { mso } from '@mail/core/outlook';
import { evaluateCalc } from '../src/css/calc.ts';
import { flattenCss } from '../src/css/stylesheet.ts';
import { inlineCss } from '../src/pipeline/inline.ts';
import { removeMarkerComments } from '../src/pipeline/markers.ts';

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
