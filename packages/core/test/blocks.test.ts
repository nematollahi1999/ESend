// What section 10 requires of the blocks themselves.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile, createLoader, defaultTheme, type Loader } from '@mail/core';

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
  writeFileSync(join(directory, 'meta.ts'), `export default { title: 't', subject: 's', preview: 'p' };\n`);
  writeFileSync(join(directory, 'sample.json'), '{}');
  return compile(await loader.load(directory), defaultTheme);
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
    expect(html).toContain('<!--[if mso]><td width="200" valign="top"><![endif]-->');
    expect(html).toContain('<!--[if mso]><td width="300" valign="top"><![endif]-->');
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
