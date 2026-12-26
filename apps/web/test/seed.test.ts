// `pnpm seed:jump <address>` makes the Jump workspace of an account, from workspaces/jump.
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { starters } from '../../../workspaces/jump/starters.ts';
import { mergeFields } from '../../../workspaces/jump/merge-fields.ts';
import { describe, expect, it } from 'vitest';
import { newAddress, PASSWORD, query, signUp, testEnv, visitor } from './harness.ts';

const app = fileURLToPath(new URL('..', import.meta.url));
const seed = (...args: string[]) => spawnSync('pnpm', ['--silent', 'seed:jump', ...args], { cwd: app, env: testEnv(), encoding: 'utf8' });
const rows = async () =>
  query<{ total: string }>('select (select count(*) from workspace) + (select count(*) from template) as total').then(([row]) => row!.total);

describe('the Jump seed', () => {
  it('gives an account a Jump workspace with its look, its fields and its starting points', async () => {
    const person = await signUp('seed');
    const output = execFileSync('pnpm', ['--silent', 'seed:jump', person.email.toUpperCase()], { cwd: app, env: testEnv(), encoding: 'utf8' });
    expect(output.toLowerCase()).not.toContain(person.email);

    const list = (await (await person.request('/api/templates')).json()) as any;
    expect(list.workspace.name).toBe('Jump');
    expect(list.workspace.id).toMatch(/^jump-[0-9a-f]{8}$/);
    expect(output).toContain(`/builder#/${list.workspace.id}`);
    // Only the starting points: none of the templates in workspaces/jump/templates.
    expect(list.templates.map((t: { name: string }) => t.name)).toEqual(Object.keys(starters).toSorted());

    const [system] = await query<{ values: any }>(
      'select d.values from design_system d join workspace w on w.id = d.workspace_id where w.slug = $1',
      [list.workspace.id],
    );
    expect(system!.values.brand.name).toBe('OPERAVPS');

    for (const [name, starter] of Object.entries(starters)) {
      const opened = (await (await person.request(`/api/designs/${name}?workspace=${list.workspace.id}`)).json()) as any;
      expect(opened.sample).toEqual(starter.sample);
      expect(opened.design.title).toBe((starter.design as { title: string }).title);
      expect(opened.mergeFields.slice(-mergeFields.length)).toEqual(mergeFields);
      expect(opened.mergeFields.length).toBeGreaterThan(mergeFields.length);
      const drawn = await person.json('POST', `/api/render?workspace=${list.workspace.id}`, { name, design: opened.design, sample: opened.sample });
      const email = (await drawn.json()) as any;
      expect(email.problems).toEqual([]);
      expect(email.html).toContain('cdn.portino.app');
    }

    // A second run adds nothing.
    const before = await rows();
    const again = seed(person.email);
    expect(again.status).toBe(1);
    expect(again.stderr).toContain('already has a Jump workspace');
    expect(await rows()).toBe(before);
  });

  it('writes nothing for an address without a confirmed account, or without an address', async () => {
    const unconfirmed = newAddress('seed-unconfirmed');
    await visitor().json('POST', '/api/auth/sign-up/email', { email: unconfirmed, password: PASSWORD, name: 'x' });
    const before = await rows();
    for (const [args, said] of [
      [[newAddress('seed-nobody')], 'No account'],
      [[unconfirmed], 'not been confirmed'],
      [[], 'Usage'],
    ] as const) {
      const run = seed(...args);
      expect([run.status, run.stderr], said).toEqual([1, expect.stringContaining(said)]);
      expect(run.stdout + run.stderr).not.toContain('@example.com');
    }
    expect(await rows()).toBe(before);
  });
});
