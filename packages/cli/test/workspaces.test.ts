// Each app has its own look, blocks and templates. PRD Phase 3: "Changing one colour in
// a design system changes every template in that workspace and no other."
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { build, exportCommand } from '@mail/cli';
import { STARTERS } from '@mail/blocks/design/model';

const root = join(import.meta.dirname, '../../..');
const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));
afterAll(() => rmSync(temporary, { recursive: true, force: true }));

const workspacesDir = join(temporary, 'workspaces');
const templatesDir = join(temporary, 'shared');
const outDir = join(temporary, 'dist');
const lines: string[] = [];
const options = { root, workspacesDir, templatesDir, outDir, log: (line: string) => void lines.push(line) };

function write(path: string, content: string) {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, content);
}
const workspace = (id: string, settings: object) =>
  write(
    join(workspacesDir, id, 'workspace.ts'),
    `import { defineWorkspace } from '@mail/core/workspace';\nexport default defineWorkspace(${JSON.stringify(settings)});\n`,
  );
function visual(folder: string) {
  write(join(folder, 'design.json'), JSON.stringify(STARTERS.blank.design));
  write(join(folder, 'sample.json'), JSON.stringify(STARTERS.blank.sample));
}
const own = (id: string, name: string) => visual(join(workspacesDir, id, 'templates', name));
const built = (path: string) => readFileSync(join(outDir, path, 'email.html'), 'utf8');

beforeEach(() => {
  rmSync(workspacesDir, { recursive: true, force: true });
  rmSync(templatesDir, { recursive: true, force: true });
  rmSync(outDir, { recursive: true, force: true });
  lines.length = 0;
});

describe('a workspace with only a name', () => {
  it('has a plain look under that name', async () => {
    workspace('qobly', { name: 'Qobly' });
    own('qobly', 'welcome');
    expect(await build(options, [])).toBe(0);
    const html = built('qobly/welcome');
    expect(html).toContain('Qobly');
    expect(html).toContain('#f3f4f6'); // the plain page colour
    expect(html).not.toMatch(/opera|portino/i);
  });
});

describe('a design system', () => {
  it('changes every template of its workspace and no other', async () => {
    for (const id of ['one', 'two']) {
      workspace(id, { name: id, designSystem: { colors: { brand: '#111111' } } });
      own(id, 'first');
      own(id, 'second');
    }
    expect(await build(options, [])).toBe(0);
    const before = built('two/first');

    workspace('one', { name: 'one', designSystem: { colors: { brand: '#ee0000' } } });
    expect(await build(options, [])).toBe(0);
    for (const name of ['one/first', 'one/second']) {
      expect(built(name)).toContain('#ee0000');
      expect(built(name)).not.toContain('#111111');
    }
    expect(built('two/first')).toBe(before);
  });

  it('reaches a shared template once for each workspace that uses it', async () => {
    visual(join(templatesDir, 'notice'));
    workspace('one', { name: 'one', designSystem: { colors: { brand: '#111111' } }, shared: ['notice'] });
    workspace('two', { name: 'two', designSystem: { colors: { brand: '#222222' } }, shared: ['notice'] });
    expect(await build(options, ['notice'])).toBe(0);
    expect(built('one/notice')).toContain('#111111');
    expect(built('two/notice')).toContain('#222222');
    expect(built('notice')).not.toMatch(/#111111|#222222/);
  });

  it.each([
    [{ name: 'x', designSystem: { colors: { brand: 'red' } } }, 'designSystem.colors.brand'],
    [{ name: 'x', designSystem: { colors: { brnd: '#000000' } } }, 'brnd'],
    [{ name: 'x', designSystem: { colour: {} } }, 'colour'],
    [{ designSystem: {} }, 'name'],
  ])('refuses %j and names the key', async (settings, key) => {
    workspace('bad', settings);
    own('bad', 'welcome');
    await expect(build(options, [])).rejects.toThrow(new RegExp(`bad/workspace\\.ts is not valid.*${key.replaceAll('.', '\\.')}`));
  });

  it('says so when a shared template it names does not exist', async () => {
    workspace('one', { name: 'one', shared: ['missing'] });
    await expect(build(options, [])).rejects.toThrow(/shares "missing"/);
  });
});

describe('a block of the workspace’s own', () => {
  const header = `<script lang="ts">\n  let { badge }: { badge?: string } = $props();\n</script>\n\n<p>Our own header {badge}</p>\n`;

  it('replaces the built-in one in that workspace only', async () => {
    for (const id of ['one', 'two']) {
      workspace(id, { name: id });
      own(id, 'welcome');
    }
    write(join(workspacesDir, 'one/blocks/Header.svelte'), header);
    expect(await build(options, [])).toBe(0);
    expect(built('one/welcome')).toContain('Our own header');
    expect(built('two/welcome')).not.toContain('Our own header');
  });

  it('must be the name of a block that can be replaced', async () => {
    workspace('one', { name: 'one' });
    own('one', 'welcome');
    write(join(workspacesDir, 'one/blocks/Hedaer.svelte'), header);
    await expect(build(options, [])).rejects.toThrow(/no block called Hedaer/);
  });
});

describe('the same name in two workspaces', () => {
  it('is built for both, and exported for the one that is named', async () => {
    for (const id of ['one', 'two']) {
      workspace(id, { name: id });
      own(id, 'welcome');
    }
    expect(await build(options, ['welcome'])).toBe(0);
    expect(existsSync(join(outDir, 'one/welcome/email.html'))).toBe(true);
    expect(existsSync(join(outDir, 'two/welcome/email.html'))).toBe(true);
    await expect(exportCommand(options, 'welcome', { target: 'liquid' })).rejects.toThrow(/--workspace/);
    expect(await exportCommand(options, 'two/welcome', { target: 'liquid' })).toBe(0);
    expect(existsSync(join(outDir, 'exports/two/welcome/liquid/email.html'))).toBe(true);
  });
});

describe('Jump', () => {
  it('is the workspace of the OperaVPS templates', async () => {
    cpSync(join(root, 'workspaces/jump'), join(workspacesDir, 'jump'), { recursive: true });
    cpSync(join(root, 'templates'), templatesDir, { recursive: true });
    expect(await build(options, ['jump/invoice'])).toBe(0);
    expect(built('jump/invoice')).toContain('OperaVPS');
  });
});
