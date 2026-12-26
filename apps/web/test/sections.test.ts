// Saved sections: a group of blocks kept to be inserted again.
import { beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { query, signUp, type Visitor } from './harness.ts';

type Person = Visitor & { email: string; id: string };

const at = (path: string, workspace: string) => `${path}?workspace=${workspace}`;
const read = async <T = any>(response: Response) => (await response.json()) as T;

let person: Person;
let workspace: string;

beforeAll(async () => {
  person = await signUp('sections');
  workspace = await makeWorkspace(person);
});

const sections = async (of = workspace) => (await read(await person.request(at('/api/sections', of)))).sections;
const add = (body: unknown, to = workspace) => person.json('POST', at('/api/sections', to), body);

const words = (field: string) => ({ block: 'Text', props: { text: [{ text: 'Hello ' }, { field }] } });
const banner = {
  block: 'Section',
  children: [words('customer.name'), { block: 'Button', props: { label: [{ text: 'Go' }], link: { field: 'action.url' } } }],
};
const fields = [
  { name: 'customer.name', type: 'text' },
  { name: 'action.url', type: 'url' },
];
const sample = { 'customer.name': 'Sara', 'action.url': 'https://example.com/go' };

describe('a saved section', () => {
  it('is kept with its fields and sample values, listed, and deleted', async () => {
    const made = await add({ name: '  Hello banner ', node: banner, fields, sample });
    expect(made.status).toBe(201);
    const { id } = await read(made);
    expect(await sections()).toEqual([{ id, name: 'Hello banner', node: banner, fields, sample }]);

    const again = await add({ name: 'Hello banner', node: banner, fields, sample });
    expect([again.status, (await read(again)).error]).toEqual([409, expect.stringContaining('Hello banner')]);

    const answer = await person.json('DELETE', at(`/api/sections/${id}`, workspace));
    expect([answer.status, await answer.json()]).toEqual([200, {}]);
    expect(await sections()).toEqual([]);
    for (const gone of [id, 'not-an-id', '%00']) {
      expect((await person.json('DELETE', at(`/api/sections/${gone}`, workspace))).status, gone).toBe(404);
    }
  });

  it('can be any group of blocks that has a place in an email, finished or not', async () => {
    const kept = [
      { block: 'Header', props: { badge: 'New' } },
      { block: 'Footer' },
      words('customer.name'),
      { block: 'Button', props: { label: [{ text: 'No link yet' }] } },
      { block: 'Row', props: { layout: 'half' }, children: [{ block: 'Column', children: [words('customer.name')] }, { block: 'Column', children: [] }] },
    ];
    const other = await makeWorkspace(person);
    for (const [i, node] of kept.entries()) {
      expect((await add({ name: `Kept ${i}`, node, fields, sample: {} }, other)).status, node.block).toBe(201);
    }
    expect((await sections(other)).map((s: any) => s.node)).toEqual(kept);
  });

  it('is refused when it is not blocks, and nothing is kept', async () => {
    const other = await makeWorkspace(person);
    const good = { name: 'Fine', node: banner, fields, sample };
    const wrong: [string, object][] = [
      ['a whole email', { ...good, node: { block: 'Container', children: [] } }],
      ['a column by itself', { ...good, node: { block: 'Column', children: [] } }],
      ['a section in a section', { ...good, node: { block: 'Section', children: [banner] } }],
      ['an unknown block', { ...good, node: { block: 'Script' } }],
      ['its own CSS', { ...good, node: { ...banner, props: { class: 'x' } } }],
      ['a script address', { ...good, node: { block: 'Button', props: { link: { url: 'javascript:alert(1)' } } } }],
      ['words', { ...good, node: 'text' }],
      ['no node', { name: 'Fine', fields, sample }],
      ['wrong fields', { ...good, fields: [{ name: '__proto__', type: 'text' }] }],
      ['a field twice', { ...good, fields: [fields[0], fields[0]] }],
      ['a list for a sample', { ...good, sample: [] }],
      ['no name', { ...good, name: '  ' }],
      ['a long name', { ...good, name: 'x'.repeat(61) }],
      ['a NUL', { ...good, sample: { a: '\u0000' } }],
    ];
    for (const [what, body] of wrong) {
      const answer = await add(body, other);
      expect(answer.status, what).toBe(400);
      expect((await read(answer)).error, what).not.toContain('design.json');
    }
    const huge = await add({ ...good, sample: { big: 'x'.repeat(120_000) } }, other);
    expect(huge.status).toBe(413);
    expect(await sections(other)).toEqual([]);
  });

  it('is one of at most 100 in a workspace', async () => {
    const other = await makeWorkspace(person);
    await query("insert into section (workspace_id, name, node, fields, sample) select id, 'n' || n, '{}', '[]', '{}' from workspace, generate_series(1, 99) n where slug = $1", [other]);
    expect((await add({ name: 'The hundredth', node: banner, fields, sample }, other)).status).toBe(201);
    const full = await add({ name: 'One too many', node: banner, fields, sample }, other);
    expect([full.status, (await read(full)).error]).toEqual([409, expect.stringContaining('100')]);
  });
});
