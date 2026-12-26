// What section 10 requires of the blocks themselves.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { designSystem as jumpDesign } from '../../../workspaces/jump/design-system.ts';

const root = join(import.meta.dirname, '../../..');
// Inside the repository, so that imports resolve.
const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));

let loader: Loader;
beforeAll(async () => {
  loader = await createLoader(root);
});
afterAll(async () => {
  await loader.close();
  rmSync(temporary, { recursive: true, force: true });
});

let count = 0;
async function build(markup: string, extra = '') {
  const directory = join(temporary, `t${count++}`);
  mkdirSync(directory);
  writeFileSync(
    join(directory, 'template.svelte'),
    `<script lang="ts">\n  import { Button, Column, Image, Row } from '@mail/blocks';\n</script>\n${markup}\n${extra}`,
  );
  writeFileSync(join(directory, 'schema.ts'), `import { z } from '@mail/core/schema';\nexport default z.object({});\n`);
  writeFileSync(join(directory, 'meta.ts'), `export default { version: '1.0.0', title: 't', subject: 's', preview: 'p' };\n`);
  writeFileSync(join(directory, 'sample.json'), '{}');
  return compile(await loader.load(directory), jumpDesign);
}

describe('blocks', () => {
  it.each([
    ['alt', '<Image src="https://x.test/a.png" width={10} />', /alt/],
    ['width', '<Image src="https://x.test/a.png" alt="a" />', /width/],
  ])('Image requires %s', async (_, markup, message) => {
    await expect(build(markup)).rejects.toThrow(message);
  });

  it('Row and Column give classic Outlook a real table', async () => {
    const { html } = await build('<Row><Column width={200}>a</Column><Column width={300}>b</Column></Row>');
    expect(html).toMatch(/<!--\[if mso\]><table [^>]*><tr><!\[endif\]-->/);
    expect(html).toContain('<!--[if mso]><td width="200" align="left" valign="top"><![endif]-->');
    expect(html).toContain('<!--[if mso]><td width="300" align="left" valign="top"><![endif]-->');
    expect(html).toContain('<!--[if mso]></tr></table><![endif]-->');
  });

  it('Button gives classic Outlook a drawn button and hides the link from it', async () => {
    const { html } = await build('<Button href="https://x.test/" label="A & B" />');
    expect(html).toMatch(/<!--\[if mso\]><v:roundrect [^>]*href="https:\/\/x\.test\/"[\s\S]*A &amp; B[\s\S]*<!\[endif\]-->/);
    expect(html).toMatch(/<!--\[if !mso\]><!-->\s*<a href="https:\/\/x\.test\/"/);
  });

  it('refuses a <style> block, which would be silently lost', async () => {
    const result = await build('<p>x</p>', '<style>p { color: red; }</style>');
    expect(result.diagnostics.map((d) => d.code)).toContain('svelte-style');
  });

  it('refuses unsupported CSS written in a style attribute', async () => {
    const result = await build('<div style="display: flex">x</div>');
    expect(result.diagnostics.find((d) => d.severity === 'error')?.message).toContain('flexbox');
  });
});

describe('CSS that cannot be worked out fails the build', () => {
  const errorsFor = async (classes: string) => {
    const result = await build(`<p class="${classes}">x</p>`);
    return result.diagnostics;
  };

  it.each([
    ['w-[calc(100%-4px)]', 'calc('],
    ['sm:w-[calc(100%-4px)]', 'calc('],
    ['text-[var(--x)]', '--x'],
    ['sm:text-[var(--x)]', '--x'],
    ['hover:text-[var(--x)]', '--x'],
  ])('names the class %s', async (name, what) => {
    const errors = (await errorsFor(name)).filter((d) => d.severity === 'error');
    expect(errors).toHaveLength(1);
    expect(errors[0]!.message).toContain(`"${name}"`);
    expect(errors[0]!.message).toContain(what);
  });

  it('reports the same in a style written by hand', async () => {
    const result = await build('<div style="width: calc(100% - 4px)">x</div>');
    expect(result.diagnostics.find((d) => d.severity === 'error')?.message).toContain('calc(');
  });

  it('warns about opacity inside a media query too', async () => {
    const messages = (await errorsFor('sm:text-black/50')).map((d) => d.message).join('\n');
    expect(messages).toContain('"sm:text-black/50"');
    expect(messages).toContain('mixed against white');
  });

  it('does not mistake words in the text for CSS', async () => {
    const result = await build('<p>Use calc() and var(x), 2rem</p>');
    expect(result.diagnostics).toEqual([]);
  });
});
