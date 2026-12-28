// The builder's addresses in the built app: what it saves and draws, and whom it refuses.
import { STARTERS } from '@mail/blocks/design/model';
import { beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { ORIGIN, query, signUp, visitor, type Visitor } from './harness.ts';

type Person = Visitor & { email: string; id: string };

const mergeFields = [{ name: 'Orders', fields: [{ name: 'order_id', label: 'Order', type: 'text', example: '7' }] }];
const at = (path: string, workspace: string) => `${path}?workspace=${workspace}`;
/** What an answer holds. Only for tests, which check it straight after. */
const read = async <T = any>(response: Response) => (await response.json()) as T;

let owner: Person;
let other: Person;
let shop: string;
let theirs: string;

beforeAll(async () => {
  owner = await signUp('builder-owner');
  other = await signUp('builder-other');
  shop = await makeWorkspace(owner, { name: 'Shop', mergeFields });
  theirs = await makeWorkspace(other, { name: 'Theirs' });
});

describe('the builder’s server', () => {
  it('lists a person’s workspaces, takes the first without one, and offers the starters', async () => {
    const answer = await owner.request('/api/templates');
    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(answer.headers.get('x-content-type-options')).toBe('nosniff');
    const list = await read(answer);
    expect(list.workspace).toEqual({ id: shop, name: 'Shop' });
    expect(list.workspaces).toEqual([{ id: shop, name: 'Shop' }]);
    expect(list.templates).toEqual([]);
    expect(list.starters.map((s: { id: string }) => s.id)).toEqual(Object.keys(STARTERS));
    expect(list.starters[0].design).toBeTruthy();
  });

  it('creates a template from a starter, saves it, reads it back and draws it', async () => {
    const made = await owner.json('POST', at('/api/designs', shop), { name: 'receipt', starter: 'invoice' });
    expect([made.status, await made.clone().json()]).toEqual([201, { name: 'receipt' }]);
    expect(made.headers.get('cache-control')).toBe('no-store');

    const opened = await read(await owner.request(at('/api/designs/receipt', shop)));
    expect(opened.mergeFields).toEqual(mergeFields);
    expect(opened.variants).toEqual([]);
    expect(opened.sample).toEqual(STARTERS.invoice.sample);

    const design = { ...opened.design, subject: [{ text: 'Your order has shipped' }] };
    const sample = { ...opened.sample, extra: 'kept' };
    const saved = await owner.json('PUT', at('/api/designs/receipt', shop), { design, sample });
    expect([saved.status, await saved.json()]).toEqual([200, { saved: true }]);

    const again = await read(await owner.request(at('/api/designs/receipt', shop)));
    expect(again.design).toEqual(design);
    expect(again.sample).toEqual(sample);

    const list = await read(await owner.request(at('/api/templates', shop)));
    expect(list.templates).toMatchObject([{ name: 'receipt', visual: true, shared: false, subject: 'Your order has shipped' }]);

    const drawn = await owner.json('POST', at('/api/render', shop), { name: 'receipt', design: again.design, sample: again.sample });
    expect(drawn.status).toBe(200);
    const email = await read(drawn);
    expect(email.subject).toBe('Your order has shipped');
    expect(email.html).toContain('<!--edit:');
    expect(email.text.length).toBeGreaterThan(20);
    // The workspace's name is its brand.
    expect(email.html).toContain('Shop');
  });

  it('refuses a name that is taken, one that is no name, and a starting point that is not there', async () => {
    await owner.json('POST', at('/api/designs', shop), { name: 'twice', starter: 'blank' });
    const again = await owner.json('POST', at('/api/designs', shop), { name: 'twice', starter: 'blank' });
    expect([again.status, (await read(again)).error]).toEqual([409, 'A template called twice already exists.']);
    expect((await owner.json('POST', at('/api/designs', shop), { name: '../x', starter: 'blank' })).status).toBe(400);
    expect((await owner.json('POST', at('/api/designs', shop), { name: 'new', starter: 'toString' })).status).toBe(400);
    expect((await owner.request(at('/api/designs/none', shop))).status).toBe(404);
  });

  it('turns a signed-out visitor away everywhere', async () => {
    const nobody = visitor();
    const { design, sample } = STARTERS.blank;
    const answers = [
      await nobody.request(at('/api/templates', shop)),
      await nobody.request(at('/api/designs/receipt', shop)),
      await nobody.json('POST', at('/api/designs', shop), { name: 'no', starter: 'blank' }),
      await nobody.json('PUT', at('/api/designs/receipt', shop), { design, sample }),
      await nobody.json('POST', at('/api/render', shop), { name: 'receipt', design, sample }),
    ];
    for (const answer of answers) expect([answer.status, await answer.json()]).toEqual([401, { error: 'Sign in again.' }]);
  });

  it('answers someone who is not a member as for a workspace that is not there', async () => {
    const { design, sample } = STARTERS.blank;
    const tries = (workspace: string) => [
      other.request(at('/api/templates', workspace)),
      other.request(at('/api/designs/receipt', workspace)),
      other.json('POST', at('/api/designs', workspace), { name: 'intruder', starter: 'blank' }),
      other.json('PUT', at('/api/designs/receipt', workspace), { design, sample }),
      other.json('POST', at('/api/render', workspace), { name: 'receipt', design, sample }),
    ];
    const before = await query('select * from template_draft order by template_id');
    for (const answers of [tries(shop), tries('no-such-workspace')]) {
      for (const answer of await Promise.all(answers)) {
        expect([answer.status, await answer.json()]).toEqual([404, { error: 'There is no such workspace.' }]);
      }
    }
    // Their own workspace does not reach the other one's template by name.
    expect((await other.request(at('/api/designs/receipt', theirs))).status).toBe(404);
    expect((await other.json('PUT', at('/api/designs/receipt', theirs), { design, sample })).status).toBe(404);
    expect(await query('select * from template_draft order by template_id')).toEqual(before);
  });

  it('lets an editor edit', async () => {
    const editor = await signUp('builder-editor');
    const workspace = await makeWorkspace(editor, { role: 'editor' });
    expect((await editor.json('POST', at('/api/designs', workspace), { name: 'mine', starter: 'blank' })).status).toBe(201);
  });

  it('tells a person without a workspace to make one, in words the builder does not take for a wrong address', async () => {
    const newcomer = await signUp('builder-newcomer');
    const answer = await newcomer.request('/api/templates');
    expect([answer.status, await answer.json()]).toEqual([404, { error: 'You have no workspaces yet. Make one on the dashboard.' }]);
  });

  it('refuses a request from another page, or one that is not JSON', async () => {
    const { design, sample } = STARTERS.blank;
    const writes = [
      ['POST', '/api/designs', { name: 'elsewhere', starter: 'blank' }],
      ['PUT', '/api/designs/receipt', { design, sample }],
      ['POST', '/api/render', { name: 'receipt', design, sample }],
    ] as const;
    for (const [method, path, body] of writes) {
      const send = (headers: Record<string, string>) => owner.request(at(path, shop), { method, headers, body: JSON.stringify(body) });
      expect((await send({ origin: 'https://evil.example', 'content-type': 'application/json' })).status, path).toBe(403);
      expect((await send({ 'content-type': 'application/json' })).status, path).toBe(403);
      expect((await send({ origin: ORIGIN, 'content-type': 'text/plain' })).status, path).toBe(415);
    }
  });

  it('refuses what is too large, whether or not the server itself stops reading', async () => {
    const before = await query('select * from template_draft order by template_id');
    // Over the builder's limit, and over the server's own BODY_SIZE_LIMIT.
    for (const size of [1_050_000, 1_200_000]) {
      for (const [method, path] of [['PUT', '/api/designs/receipt'], ['POST', '/api/render'], ['POST', '/api/designs']] as const) {
        const answer = await owner.json(method, at(path, shop), { design: {}, sample: { big: 'x'.repeat(size) } });
        expect([answer.status, await answer.json()], `${method} ${path} ${size}`).toEqual([413, { error: 'That is too large.' }]);
      }
    }
    expect(await query('select * from template_draft order by template_id')).toEqual(before);
  });

  it('saves nothing of a design that is not valid', async () => {
    const before = await query('select * from template_draft order by template_id');
    const { design, sample } = STARTERS.blank;
    const crowd = { block: 'Spacer', props: {} };
    const wrong = [
      { design: { ...design, root: { block: 'Container', children: Array.from({ length: 1000 }, () => crowd) } }, sample },
      { design: { ...design, root: { block: 'Script', props: {} } }, sample },
      { design: { ...design, css: 'body{}' }, sample },
      { design, sample: [] },
      { design: 'text', sample },
      { sample },
    ];
    for (const body of wrong) {
      for (const answer of [
        await owner.json('PUT', at('/api/designs/receipt', shop), body),
        await owner.json('POST', at('/api/render', shop), { name: 'receipt', ...body }),
      ]) {
        expect(answer.status).toBe(400);
        // The web app keeps no files, so it names none.
        expect((await read(answer)).error).not.toContain('design.json');
      }
    }
    expect(await query('select * from template_draft order by template_id')).toEqual(before);
  });

  // A subject can be a megabyte, a workspace holds 200 templates and one request lists them.
  it('lists the start of a very long subject, and keeps the whole of it', async () => {
    const workspace = await makeWorkspace(owner, { name: 'Long' });
    await owner.json('POST', at('/api/designs', workspace), { name: 'long', starter: 'blank' });
    const { sample } = STARTERS.blank;
    const design = { ...STARTERS.blank.design, subject: [{ text: 'é'.repeat(5000) }] };
    expect((await owner.json('PUT', at('/api/designs/long', workspace), { design, sample })).status).toBe(200);
    const list = await read(await owner.request(at('/api/templates', workspace)));
    expect(list.templates[0].subject).toBe('é'.repeat(200));
    expect((await read(await owner.request(at('/api/designs/long', workspace)))).design.subject).toEqual(design.subject);
  });

  // The database holds no NUL character, half of a surrogate pair or endless number. That is
  // the sender's mistake and not a fault of the server, which logs those.
  it('answers what cannot be stored as a mistake of who sent it', async () => {
    for (const nothing of ['%00', '%ff']) {
      expect((await owner.request(`/w/${nothing}/members`)).status, nothing).toBe(404);
      expect((await owner.request(at('/api/templates', nothing))).status, nothing).toBe(404);
      expect((await owner.request(at(`/api/designs/${nothing}`, shop))).status, nothing).toBe(404);
      const { design, sample } = STARTERS.blank;
      expect((await owner.json('PUT', at(`/api/designs/${nothing}`, shop), { design, sample })).status, nothing).toBe(404);
    }
    await owner.json('POST', at('/api/designs', shop), { name: 'odd', starter: 'blank' });
    const before = await query('select * from template_draft order by template_id');
    const design = JSON.stringify(STARTERS.blank.design);
    for (const [what, body] of [
      ['a NUL in the sample', `{"design":${design},"sample":{"a":"\\u0000"}}`],
      ['half a pair', `{"design":${design},"sample":{"a":"\\ud800"}}`],
      ['a huge number', `{"design":${design},"sample":{"a":1e1000000}}`],
      ['a NUL in the title', `{"design":${design.replace('"title":"', '"title":"\\u0000')},"sample":{}}`],
    ]) {
      const answer = await owner.request(at('/api/designs/odd', shop), {
        method: 'PUT',
        headers: { origin: ORIGIN, 'content-type': 'application/json' },
        body,
      });
      expect([answer.status, await answer.json()], what).toEqual([400, { error: 'This holds a character or a number that cannot be saved.' }]);
    }
    expect(await query('select * from template_draft order by template_id')).toEqual(before);
  });

  // Pieces side by side are kept as one, so it is that one which has to be short enough:
  // otherwise a design is saved that can never be drawn or saved again.
  it('refuses, when saving and drawing, pieces of text that are too long once joined', async () => {
    await owner.json('POST', at('/api/designs', shop), { name: 'joined', starter: 'blank' });
    const { design, sample } = STARTERS.blank;
    const long = { ...design, subject: [{ text: 'a'.repeat(3000) }, { text: 'b'.repeat(3000) }] };
    expect((await owner.json('PUT', at('/api/designs/joined', shop), { design: long, sample })).status).toBe(400);
    expect((await owner.json('POST', at('/api/render', shop), { name: 'joined', design: long, sample })).status).toBe(400);
  });

  it('exports nothing that was not published', async () => {
    const answer = await owner.json('POST', at('/api/designs/receipt/export', shop), { target: 'html' });
    expect(answer.status).toBe(409);
  });
});
