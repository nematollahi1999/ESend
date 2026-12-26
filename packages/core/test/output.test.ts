// What must be true of every compiled email, plus saved copies to catch changes.
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile, fill, type Compiled, type LoadedTemplate } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { designSystem as jumpDesign } from '../../../workspaces/jump/design-system.ts';

const root = join(import.meta.dirname, '../../..');
const directories = {
  invoice: join(root, 'workspaces/jump/templates/invoice'),
  'password-reset': join(root, 'workspaces/jump/templates/password-reset'),
  'every-block': join(import.meta.dirname, 'fixtures/every-block'),
};

let loader: Loader;
const built = new Map<string, { template: LoadedTemplate; compiled: Compiled }>();
beforeAll(async () => {
  loader = await createLoader(root);
  for (const [name, directory] of Object.entries(directories)) {
    const template = await loader.load(directory);
    built.set(name, { template, compiled: await compile(template, jumpDesign) });
  }
});
afterAll(() => loader.close());

/** CSS that must never reach an email. `rem` is matched as a unit, not as letters. */
const BANNED = [/@layer/, /@property/, /@supports/, /var\(/, /calc\(/, /oklch\(/, /oklab\(/, /color-mix\(/, /\d(?:\.\d+)?rem\b/];

describe.each(Object.keys(directories))('%s', (name) => {
  const get = () => built.get(name)!;

  it('compiles without errors', () => {
    expect(get().compiled.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('holds no CSS that email clients cannot read', () => {
    const { compiled } = get();
    for (const pattern of BANNED) expect(compiled.html).not.toMatch(pattern);
    expect(compiled.html).not.toMatch(/<!--(\[-?\d*!?\]|\]|-->)/); // Svelte's markers
  });

  it('has no tokens left once filled', () => {
    const { compiled, template } = get();
    for (const part of Object.values(fill(compiled, template.sample))) {
      expect(part).not.toContain('[[v:');
      expect(part).not.toContain('<!--tpl:');
    }
  });

  it('matches the saved HTML and text', async () => {
    const { compiled } = get();
    await expect(compiled.html).toMatchFileSnapshot(`__snapshots__/${name}.html`);
    await expect(compiled.text).toMatchFileSnapshot(`__snapshots__/${name}.txt`);
  });
});

describe('every-block details', () => {
  const compiled = () => built.get('every-block')!.compiled;

  it('puts media queries and hover styles in the head with short class names', () => {
    const style = /<style>([\s\S]*?)<\/style>/.exec(compiled().html)![1]!;
    expect(style).toMatch(/@media \(min-width: 640px\)\{(\.r\d+\{[^}]*\})*?\.r\d+\{padding-left:40px !important/);
    expect(style).toMatch(/@media \(max-width: 639px\)/);
    expect(style).toMatch(/\(hover: hover\)\{\.r\d+:hover\{text-decoration-line:underline !important/);
    expect(style).toContain('(prefers-color-scheme: dark)');
    for (const [, classes] of compiled().html.matchAll(/class="([^"]*)"/g)) {
      expect(classes).toMatch(/^r\d+( r\d+)*$/);
    }
  });

  it('warns about features that some clients drop', () => {
    const warnings = compiled().diagnostics.map((d) => d.message).join('\n');
    for (const word of ['shadows', 'rounded corners', 'gradients', 'hover styles', 'dark mode', 'mixed against white']) {
      expect(warnings).toContain(word);
    }
  });

  it('writes bgcolor and width attributes as plain values', () => {
    expect(compiled().html).toContain('bgcolor="#ffffff"');
    expect(compiled().html).toMatch(/<img [^>]*width="300"/);
  });

  it('keeps Persian text as text', () => {
    expect(compiled().html).toContain('متن فارسی');
    expect(compiled().text).toContain('متن فارسی');
  });
});

describe('invoice data', () => {
  it('refuses a missing due date, which would leave "Please pay it by ."', () => {
    const { compiled, template } = built.get('invoice')!;
    const sample = template.sample as { invoice: Record<string, string> };
    const { dueDate: _, ...invoice } = sample.invoice;
    expect(() => fill(compiled, { ...sample, invoice })).toThrow(/"invoice\.dueDate" is missing/);
  });
});
