// Jump's emails must look as they did before the design system. The saved files were
// written before it, from blocks that had their sizes written into them.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile, type Compiled } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { starters } from '../../../workspaces/jump/starters.ts';
import { designSystem as jumpDesign } from '../../../workspaces/jump/design-system.ts';
import { look } from './look.ts';

const root = join(import.meta.dirname, '../../..');
const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));

// Listed by name: the workspace's folder also holds the owner's own templates.
const coded = {
  invoice: join(root, 'workspaces/jump/templates/invoice'),
  'password-reset': join(root, 'workspaces/jump/templates/password-reset'),
  'every-block': join(import.meta.dirname, 'fixtures/every-block'),
  'all-variants': join(import.meta.dirname, 'fixtures/all-variants'),
};

let loader: Loader;
const built = new Map<string, Compiled>();
beforeAll(async () => {
  loader = await createLoader(root);
  for (const [name, starter] of Object.entries(starters)) {
    const directory = join(temporary, name);
    mkdirSync(directory);
    writeFileSync(join(directory, 'design.json'), JSON.stringify(starter.design));
    writeFileSync(join(directory, 'sample.json'), JSON.stringify(starter.sample));
    built.set(name, await compile(await loader.load(directory), jumpDesign));
  }
  for (const [name, directory] of Object.entries(coded)) built.set(name, await compile(await loader.load(directory), jumpDesign));
});
afterAll(async () => {
  await loader.close();
  rmSync(temporary, { recursive: true, force: true });
});

describe.each([...Object.keys(starters), ...Object.keys(coded)])('jump %s', (name) => {
  it('looks as it did before the design system', async () => {
    const compiled = built.get(name)!;
    expect(compiled.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    await expect(look(compiled.html)).toMatchFileSnapshot(`__snapshots__/look/${name}.html.txt`);
    await expect(compiled.text).toMatchFileSnapshot(`__snapshots__/look/${name}.txt`);
  });
});
