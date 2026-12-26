// A workspace's design system and block styles: read, saved, previewed before saving, and
// drawn with.
import { STARTERS } from '@mail/blocks/design/model';
import { beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { ORIGIN, query, signUp, type Visitor } from './harness.ts';

type Person = Visitor & { email: string; id: string };

const at = (path: string, workspace: string) => `${path}?workspace=${workspace}`;
/** What an answer holds. Only for tests, which check it straight after. */
const read = async <T = any>(response: Response) => (await response.json()) as T;

let person: Person;

beforeAll(async () => {
  person = await signUp('design');
});

const system = async (workspace: string) => {
  const response = await person.request(at('/api/design-system', workspace));
  expect(response.status).toBe(200);
  return read(response);
};
const save = (workspace: string, body: unknown) => person.json('PUT', at('/api/design-system', workspace), body);

/** A button that a style can be saved for and drawn with. */
const rounder = { block: 'Button', name: 'round', label: 'Round', style: { shape: { radius: { button: 37 } } } };
const { design: blank, sample } = STARTERS['password-reset'];
const rounded = () => {
  const design = structuredClone(blank) as any;
  design.root.children[1].children[3].props.variant = 'round';
  return design;
};
const draw = async (workspace: string, extra: object = {}, design: object = blank) =>
  person.json('POST', at('/api/render', workspace), { name: 'reset', design, sample, ...extra });

/** Made the way anyone makes one, so that it holds what a new workspace holds. */
async function created(name: string): Promise<string> {
  expect((await person.form('/workspaces', { name })).status).toBe(303);
  const [row] = await query<{ slug: string }>('select slug from workspace where name = $1 and created_by = $2', [name, person.id]);
  return row!.slug;
}

describe('a workspace’s design system', () => {
  it('is complete, with the workspace’s name, no styles, a revision and where pictures are', async () => {
    const workspace = await created('Fresh Shop');
    const answer = await system(workspace);
    expect(answer.name).toBe('Fresh Shop');
    expect(answer.designSystem.brand.name).toBe('Fresh Shop');
    expect(answer.designSystem.components.social.style).toBe('icons');
    expect(answer.variants).toEqual([]);
    expect(typeof answer.revision).toBe('string');
    expect(answer.imageBases).toEqual({ asset: `${ORIGIN}/images/`, icon: `${ORIGIN}/icons/` });
  });

  it('is saved with its styles, and both are what the builder then draws with', async () => {
    const workspace = await created('Saved Shop');
    await person.json('POST', at('/api/designs', workspace), { name: 'reset', starter: 'password-reset' });
    const before = await system(workspace);
    const designSystem = structuredClone(before.designSystem);
    designSystem.colors.brand = '#123456';
    const variants = [{ block: 'Text', name: 'loud', label: 'Loud', base: 'body', style: { type: { body: { size: 29 } } } }, rounder];

    const saved = await save(workspace, { designSystem, variants, revision: before.revision });
    expect(saved.status).toBe(200);
    const { revision } = await read(saved);
    expect(revision).not.toBe(before.revision);

    const after = await system(workspace);
    expect(after.revision).toBe(revision);
    expect(after.designSystem).toEqual(designSystem);
    // In the order they were sent.
    expect(after.variants).toEqual(variants);

    const opened = await read(await person.request(at('/api/designs/reset', workspace)));
    expect(opened.variants).toEqual(variants);

    const plain = await read(await draw(workspace));
    expect(plain.html).toContain('#123456');
    expect(plain.html).not.toContain('border-radius: 37px');
    const styled = await read(await draw(workspace, {}, rounded()));
    expect(styled.problems).toEqual([]);
    expect(styled.html).toContain('border-radius: 37px');

    // A style that is taken away is gone.
    expect((await save(workspace, { designSystem, variants: [], revision })).status).toBe(200);
    expect((await system(workspace)).variants).toEqual([]);
    expect((await read(await draw(workspace, {}, rounded()))).problems[0].message).toContain('no Button style called "round"');
  });

  it('refuses a save made from an older one, and lets one of two at once through', async () => {
    const workspace = await created('Stale Shop');
    const first = await system(workspace);
    const colored = (brand: string, revision: string) => {
      const designSystem = structuredClone(first.designSystem);
      designSystem.colors.brand = brand;
      return save(workspace, { designSystem, variants: [], revision });
    };
    expect((await colored('#111111', first.revision)).status).toBe(200);
    for (const revision of [first.revision, '999', 'junk', '']) {
      const stale = await colored('#222222', revision);
      expect(stale.status, revision).toBe(409);
      expect((await read(stale)).error).toContain('changed');
    }
    expect((await system(workspace)).designSystem.colors.brand).toBe('#111111');

    const { revision } = await system(workspace);
    const both = await Promise.all([colored('#333333', revision), colored('#444444', revision)]);
    expect(both.map((r) => r.status).toSorted()).toEqual([200, 409]);
    const winner = both[0]!.status === 200 ? '#333333' : '#444444';
    expect((await system(workspace)).designSystem.colors.brand).toBe(winner);
  });

  it('names a wrong value, and saves nothing of a save that holds one', async () => {
    const workspace = await created('Wrong Shop');
    const before = await system(workspace);
    const stored = () => query('select d.*, (select count(*) from variant v where v.workspace_id = d.workspace_id) as styles from design_system d join workspace w on w.id = d.workspace_id where w.slug = $1', [workspace]);
    const rows = await stored();
    const change = (edit: (designSystem: any) => void) => {
      const designSystem = structuredClone(before.designSystem);
      designSystem.colors.brand = '#abcdef';
      edit(designSystem);
      return designSystem;
    };
    const good = change(() => {});
    const wrong: [string, object][] = [
      ['designSystem.colors.ink', { designSystem: change((d) => (d.colors.ink = 'red; }')), variants: [] }],
      ['designSystem.shape.radius.card', { designSystem: change((d) => (d.shape.radius.card = 4000)), variants: [] }],
      ['designSystem.brand.homeUrl', { designSystem: change((d) => (d.brand.homeUrl = 'javascript:alert(1)')), variants: [] }],
      ['Unrecognized', { designSystem: change((d) => (d.css = 'body{}')), variants: [] }],
      ['icon:nothing', { designSystem: change((d) => (d.brand.footer = { lines: [], social: [{ label: 'X', icon: 'icon:nothing', url: 'https://example.com/' }] })), variants: [] }],
      ['designSystem', { designSystem: 'text', variants: [] }],
      ['variants', { designSystem: good }],
      ['Section', { designSystem: good, variants: [{ block: 'Section', name: 'wide', label: 'Wide' }] }],
      ['two styles', { designSystem: good, variants: [rounder, rounder] }],
      ['already has', { designSystem: good, variants: [{ block: 'Button', name: 'primary', label: 'Mine' }] }],
      ['variants.0.style.shape.radius.button', { designSystem: good, variants: [{ ...rounder, style: { shape: { radius: { button: -1 } } } }] }],
      ['variants.0.style', { designSystem: good, variants: [{ ...rounder, style: { colors: { brand: '#000000' } } }] }],
      ['cannot be saved', { designSystem: change((d) => (d.brand.name = 'a\u0000b')), variants: [] }],
    ];
    for (const [said, body] of wrong) {
      const answer = await save(workspace, { ...body, revision: before.revision });
      expect(answer.status, said).toBe(400);
      expect((await read(answer)).error, said).toContain(said);
      // The preview says the same of the same.
      if (said !== 'cannot be saved' && said !== 'variants') {
        const drawn = await draw(workspace, body);
        expect(drawn.status, said).toBe(400);
        expect((await read(drawn)).error, said).toContain(said);
      }
    }
    expect(await stored()).toEqual(rows);
    expect((await person.json('POST', at('/api/render', workspace), { name: 'x', design: blank, sample, variants: 'no' })).status).toBe(400);
  });

  it('can be previewed before it is saved, which saves nothing', async () => {
    const workspace = await created('Preview Shop');
    const before = await system(workspace);
    const designSystem = structuredClone(before.designSystem);
    designSystem.colors.brand = '#0f0f0f';
    designSystem.brand.name = 'Not Saved Yet';

    const drawn = await read(await draw(workspace, { designSystem, variants: [rounder] }, rounded()));
    expect(drawn.html).toContain('#0f0f0f');
    expect(drawn.html).toContain('Not Saved Yet');
    expect(drawn.html).toContain('border-radius: 37px');
    expect(Object.keys(drawn).toSorted()).toEqual(['diagnostics', 'html', 'preview', 'problems', 'size', 'subject', 'text']);
    expect(await system(workspace)).toEqual(before);
  });

  // Saved by Milestone 2: only what differed, or nothing, or no row.
  it('loads and draws what was saved before it could be edited here', async () => {
    const partial = await makeWorkspace(person, { name: 'Old Partial', designSystem: { brand: { name: 'Older Brand' }, colors: { brand: '#ff0000' } } });
    const empty = await makeWorkspace(person, { name: 'Old Empty' });
    const none = await makeWorkspace(person, { name: 'Old None' });
    await query('delete from design_system where workspace_id = (select id from workspace where slug = $1)', [none]);

    for (const [workspace, brand] of [
      [partial, 'Older Brand'],
      [empty, 'Old Empty'],
      [none, 'Old None'],
    ] as const) {
      const answer = await system(workspace);
      expect(answer.designSystem.brand.name, workspace).toBe(brand);
      expect(answer.designSystem.components.social, workspace).toBeTruthy();
      const drawn = await draw(workspace);
      expect(drawn.status, workspace).toBe(200);
      expect((await read(drawn)).html, workspace).toContain(brand);
      expect((await save(workspace, { designSystem: answer.designSystem, variants: [], revision: answer.revision })).status, workspace).toBe(200);
      expect((await system(workspace)).designSystem, workspace).toEqual(answer.designSystem);
    }
    expect((await system(partial)).designSystem.colors.brand).toBe('#ff0000');
  });
});

describe('a new workspace', () => {
  it('has the starters, and each of them is drawn without an error', async () => {
    const workspace = await created('Starter Shop');
    const list = await read(await person.request(at('/api/templates', workspace)));
    const ids = list.starters.map((s: { id: string }) => s.id);
    expect(ids).toEqual(expect.arrayContaining(['verify-email', 'password-reset', 'one-time-code', 'receipt', 'invitation']));
    for (const starter of list.starters) {
      const drawn = await person.json('POST', at('/api/render', workspace), { name: starter.id, design: starter.design, sample: starter.sample });
      expect(drawn.status, starter.id).toBe(200);
      const email = await read(drawn);
      expect(email.problems, starter.id).toEqual([]);
      expect(email.diagnostics.filter((d: { severity: string }) => d.severity === 'error'), starter.id).toEqual([]);
    }
  });
});
