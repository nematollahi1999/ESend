// The same design gives the same email in the built web app, which bundles the blocks, as in
// the command line, which loads them through Vite: the HTML and the text, byte for byte.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, fill, type ParsedWorkspace } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { parseWorkspace } from '@mail/core/workspace';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { signUp } from './harness.ts';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const json = (path: string) => JSON.parse(readFileSync(join(root, path), 'utf8')) as Record<string, unknown>;
const shared = { design: json('templates/order-confirmation/design.json'), sample: json('templates/order-confirmation/sample.json') };

let loader: Loader;
let person: Awaited<ReturnType<typeof signUp>>;
const apps: Record<string, { settings: ParsedWorkspace; slug: string }> = {};

beforeAll(async () => {
  loader = await createLoader(root);
  person = await signUp('parity');
  for (const id of ['jump', 'meadow']) {
    const settings = parseWorkspace(await loader.module(`workspaces/${id}/workspace.ts`), id);
    // The web app has no place for these yet, so a workspace that used them could not match.
    expect(settings.variants, `${id} has saved styles`).toEqual([]);
    expect(existsSync(join(root, 'workspaces', id, 'blocks')), `${id} has its own blocks`).toBe(false);
    const slug = await makeWorkspace(person, { name: settings.name, designSystem: settings.designSystem });
    apps[id] = { settings, slug };
  }
});
afterAll(() => loader.close());

/** What `pnpm mail preview` shows of a design. */
async function commandLine(id: string, name: string, design: object, sample: Record<string, unknown>) {
  const template = await loader.design(name, design, sample, { marks: true, variants: apps[id]!.settings.variants });
  return fill(await compile(template, apps[id]!.settings.designSystem), sample);
}

/** The same design saved in the web app, read back from the database and drawn there. */
async function webApp(id: string, name: string, design: object, sample: object) {
  const address = (path: string) => `${path}?workspace=${apps[id]!.slug}`;
  const ok = async (response: Response) => {
    expect(response.status, await response.clone().text()).toBeLessThan(300);
    return (await response.json()) as any;
  };
  await ok(await person.json('POST', address('/api/designs'), { name, starter: 'blank' }));
  await ok(await person.json('PUT', address(`/api/designs/${name}`), { design, sample }));
  const saved = await ok(await person.request(address(`/api/designs/${name}`)));
  return ok(await person.json('POST', address('/api/render'), { name, design: saved.design, sample: saved.sample }));
}

async function same(id: string, name: string, design: object, sample: Record<string, unknown>) {
  const expected = await commandLine(id, name, design, sample);
  const drawn = await webApp(id, name, design, sample);
  expect(drawn.html).toBe(expected.html);
  expect(drawn.text).toBe(expected.text);
  expect([drawn.subject, drawn.preview]).toEqual([expected.subject, expected.preview]);
  // And what was compared is an email, filled in.
  expect(drawn.html.length).toBeGreaterThan(2000);
  expect(drawn.html).not.toContain('[[v:');
}

describe('the built web app and the command line', () => {
  it('draw every starting point of jump the same', async () => {
    const starters = Object.entries(apps.jump!.settings.starters);
    expect(starters.map(([id]) => id)).toEqual(['otp', 'invoice-created', 'reinstall']);
    for (const [id, { design, sample }] of starters) await same('jump', id, design, sample);
  });

  it.each(['jump', 'meadow'])('draw the shared order confirmation the same with %s', async (id) => {
    await same(id, 'order-confirmation', shared.design, shared.sample);
  });
});
