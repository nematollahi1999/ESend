// Variants: styles a workspace saves for a block, as data. PRD, Milestone 1: "a
// workspace's saved block settings, stored as data. They replace blocks/*.svelte in the
// hosted app."
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { build } from '@mail/cli';

const root = join(import.meta.dirname, '../../..');
const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));
afterAll(() => rmSync(temporary, { recursive: true, force: true }));

const workspacesDir = join(temporary, 'workspaces');
const outDir = join(temporary, 'dist');
const lines: string[] = [];
const options = { root, workspacesDir, templatesDir: join(temporary, 'shared'), outDir, log: (line: string) => void lines.push(line) };

function write(path: string, content: string) {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, content);
}
const workspace = (id: string, settings: object) =>
  write(
    join(workspacesDir, id, 'workspace.ts'),
    `import { defineWorkspace } from '@mail/core/workspace';\nexport default defineWorkspace(${JSON.stringify(settings)});\n`,
  );

/** A button, a notice and a code box, each in the named style where one is given. */
function template(id: string, name: string, styles: { button?: string; notice?: string; code?: string } = {}) {
  const styled = (variant: string | undefined) => (variant ? { variant } : {});
  const design = {
    version: '1.0.0',
    title: 'Styles',
    subject: [{ text: 'Styles' }],
    preview: [{ text: 'Styles' }],
    fields: [],
    root: {
      block: 'Container',
      children: [
        {
          block: 'Section',
          children: [
            { block: 'Button', props: { label: [{ text: 'Go' }], link: { url: 'https://example.com/' }, ...styled(styles.button) } },
            { block: 'Notice', props: { text: [{ text: 'Read this.' }], ...styled(styles.notice) } },
            { block: 'CodeBox', props: { text: [{ text: '123456' }], ...styled(styles.code) } },
          ],
        },
      ],
    },
  };
  write(join(workspacesDir, id, 'templates', name, 'design.json'), JSON.stringify(design));
  write(join(workspacesDir, id, 'templates', name, 'sample.json'), '{}');
}
const built = (path: string) => readFileSync(join(outDir, path, 'email.html'), 'utf8');

const pill = { block: 'Button', name: 'pill', label: 'Pill', base: 'secondary', style: { shape: { radius: { button: 29 } } } };
const roomy = { block: 'CodeBox', name: 'roomy', label: 'Roomy', style: { components: { codeBox: { y: 57 } } } };

beforeEach(() => {
  rmSync(workspacesDir, { recursive: true, force: true });
  rmSync(outDir, { recursive: true, force: true });
  lines.length = 0;
});

describe('a saved style', () => {
  it('changes the block that names it and nothing else', async () => {
    workspace('one', { name: 'one', variants: [pill, roomy] });
    template('one', 'plain');
    template('one', 'styled', { button: 'pill', code: 'roomy' });
    expect(await build(options, []), lines.join('\n')).toBe(0);

    const plain = built('one/plain');
    const styled = built('one/styled');
    expect(plain).not.toContain('29px');
    expect(plain).not.toContain('57px');
    expect(styled).toContain('border-radius: 29px');
    expect(styled).toContain('57px');
    // The notice beside them keeps the workspace's corners.
    expect(styled).toContain('border-radius: 10px');
    expect(plain).toContain('border-radius: 10px');
  });

  it('starts from the built-in style it names', async () => {
    workspace('one', { name: 'one', variants: [pill] });
    template('one', 'styled', { button: 'pill' });
    template('one', 'outlined', { button: 'secondary' });
    expect(await build(options, []), lines.join('\n')).toBe(0);
    expect(built('one/styled').replaceAll('29px', '8px').replaceAll('arcsize="50%"', 'arcsize="18%"')).toBe(built('one/outlined'));
  });

  it('belongs to its own workspace', async () => {
    workspace('one', { name: 'one', variants: [pill] });
    workspace('two', { name: 'two' });
    template('two', 'styled', { button: 'pill' });
    expect(await build(options, [], 'two')).toBe(1);
    expect(lines.join('\n')).toContain('pill');
  });

  it.each([
    [{ ...pill, style: { shape: { radius: { button: 99 } } } }, 'variants.0.style.shape.radius.button'],
    [{ ...pill, style: { colors: { brand: '#000000' } } }, 'colors'],
    [{ ...pill, style: { spacing: { emailWidth: 500 } } }, 'emailWidth'],
    [{ ...pill, name: 'Big Pill' }, 'variants.0.name'],
    [{ ...pill, name: 'secondary' }, 'secondary'],
    [{ ...pill, base: 'round' }, 'round'],
    [{ ...pill, block: 'Section' }, 'Section'],
  ])('is refused when it is %j', async (variant, named) => {
    workspace('bad', { name: 'bad', variants: [variant] });
    template('bad', 'welcome');
    await expect(build(options, [], 'bad')).rejects.toThrow(named);
  });

  it('is refused when two have one name', async () => {
    workspace('bad', { name: 'bad', variants: [pill, pill] });
    template('bad', 'welcome');
    await expect(build(options, [], 'bad')).rejects.toThrow('pill');
  });
});
