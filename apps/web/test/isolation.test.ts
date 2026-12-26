// Nobody reads or changes what is another's. The routes are taken from the server's own
// table: every one that is not public is tried signed out, as another account and, where
// only owners may, as an editor. A route that is added without its cases fails here. What
// the database holds is compared before and after, not only what the answer says.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { STARTERS } from '@mail/blocks/design/model';
import { beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { newAddress, ORIGIN, query, signUp, visitor, type Visitor } from './harness.ts';

interface Route {
  method: string;
  path: string;
  access: 'public' | 'signed-in' | 'member' | 'owner';
}
const server = fileURLToPath(new URL('../dist/server', import.meta.url));
const table = () => JSON.parse(execFileSync(server, ['routes'], { encoding: 'utf8' })) as Route[];
const keyOf = (route: { method: string; path: string }) => `${route.method} ${route.path}`;

/** Making a route public takes a line here, so that it is meant. */
const PUBLIC = [
  'GET /{$}',
  'GET /sign-up',
  'POST /sign-up',
  'GET /sign-in',
  'POST /sign-in',
  'POST /sign-out',
  'GET /forgot-password',
  'POST /forgot-password',
  'GET /reset-password',
  'POST /reset-password',
  'GET /api/session',
];

type Person = Awaited<ReturnType<typeof signUp>>;

/** A workspace with something of every kind in it, made afresh for each case. */
interface Target {
  slug: string;
  id: string;
  ownerRow: string;
  editorRow: string;
}

let owner: Person;
let editor: Person;
let stranger: Person;
/** The stranger's own workspace, which holds no template. */
let own: Target;
const marks = { name: 'Secret-Harbour', subject: 'Secret-Subject', sample: 'Secret-Sample', field: 'secret_merge_field' };

const memberRow = async (workspace: string, user: string) =>
  (await query<{ id: string }>('select id from member where workspace_id = $1 and user_id = $2', [workspace, user]))[0]!.id;

async function targetOf(person: Person, name: string, helper?: Person): Promise<Target> {
  const slug = await makeWorkspace(person, {
    name,
    mergeFields: [{ name: 'Orders', fields: [{ name: marks.field, label: 'Order', type: 'text', example: '7' }] }],
  });
  const [{ id }] = (await query<{ id: string }>('select id from workspace where slug = $1', [slug])) as [{ id: string }];
  if (helper) {
    await query("insert into member (workspace_id, user_id, email, role) values ($1, $2, $3, 'editor')", [id, helper.id, helper.email]);
  }
  await query('insert into asset (workspace_id, url, width, height) values ($1, $2, 10, 10)', [id, `https://example.com/${slug}.png`]);
  return { slug, id, ownerRow: await memberRow(id, person.id), editorRow: helper ? await memberRow(id, helper.id) : '' };
}

const design = () => ({ ...STARTERS.blank.design, subject: [{ text: marks.subject }] });
const sample = () => ({ ...STARTERS.blank.sample, note: marks.sample });

async function victim(): Promise<Target> {
  const target = await targetOf(owner, marks.name, editor);
  const [{ id }] = (await query<{ id: string }>(
    "insert into template (workspace_id, slug, title, subject) values ($1, 'receipt', 'Receipt', $2) returning id",
    [target.id, marks.subject],
  )) as [{ id: string }];
  await query('insert into template_draft (template_id, design, sample) values ($1, $2, $3)', [id, design(), sample()]);
  return target;
}

/** Every row of every table, so that a table added later is compared too. */
async function everything(): Promise<Record<string, string[]>> {
  const tables = await query<{ table_name: string }>(
    "select table_name from information_schema.tables where table_schema = 'public' order by 1",
  );
  const all: Record<string, string[]> = {};
  for (const { table_name } of tables) {
    all[table_name] = (await query<{ row: string }>(`select to_jsonb(t)::text as row from "${table_name}" t order by 1`)).map((r) => r.row);
  }
  return all;
}

/** All the database holds of one workspace and of the people in it. */
const held = (workspace: string) =>
  query<{ kind: string; row: string }>(
    `select 'workspace' as kind, to_jsonb(w)::text as row from workspace w where id = $1
     union all select 'member', to_jsonb(m)::text from member m where workspace_id = $1
     union all select 'design_system', to_jsonb(d)::text from design_system d where workspace_id = $1
     union all select 'template', to_jsonb(t)::text from template t where workspace_id = $1
     union all select 'draft', to_jsonb(d)::text from template_draft d join template t on t.id = d.template_id where t.workspace_id = $1
     union all select 'asset', to_jsonb(a)::text from asset a where workspace_id = $1
     union all select 'user', to_jsonb(u)::text from "user" u where id in (select user_id from member where workspace_id = $1)
     order by 1, 2`,
    [workspace],
  );

/** An answer holds nothing that only a member may know. */
async function saysNothing(response: Response, target: Target) {
  const said = `${await response.clone().text()} ${JSON.stringify([...response.headers])}`;
  const secrets = [marks.name, marks.subject, marks.sample, marks.field, target.slug, target.id, target.editorRow, owner.email, editor.email];
  for (const secret of secrets) expect(said, `the answer holds ${secret}`).not.toContain(secret);
}

const at = (path: string, workspace: string) => `${path}?workspace=${workspace}`;
const members = (slug: string) => `/w/${slug}/members`;
const counted = async (sql: string, values: unknown[]) => Number((await query<{ n: string }>(`select count(*) as n ${sql}`, values))[0]!.n);

interface Case {
  access: Exclude<Route['access'], 'public'>;
  /** The request, turned on a workspace. */
  send: (who: Visitor, target: Target) => Promise<Response>;
  /** That the rightful person's answer did what the route is for. */
  done: (response: Response, target: Target) => Promise<void>;
  /**
   * The route turned by the stranger on their own workspace, naming what is the other's,
   * and the status that answers it.
   */
  crossed?: { send: (target: Target) => Promise<Response>; status: number };
}

const CASES: Record<string, Case> = {
  'POST /workspaces': {
    access: 'signed-in',
    send: (who, target) => who.form('/workspaces', { name: 'Another', slug: target.slug, id: target.id, workspace: target.slug }),
    done: async (response) => expect(response.status).toBe(303),
  },
  'GET /builder': {
    access: 'signed-in',
    send: (who, target) => who.request(at('/builder', target.slug)),
    done: async (response) => expect(await response.text()).toContain('/builder/app.js'),
  },
  'GET /w/{slug}/members': {
    access: 'owner',
    send: (who, target) => who.request(members(target.slug)),
    done: async (response) => expect(await response.text()).toContain(editor.email),
    crossed: { send: (target) => stranger.request(at(members(own.slug), target.slug)), status: 200 },
  },
  'POST /w/{slug}/members': {
    access: 'owner',
    send: (who, target) => who.form(members(target.slug), { email: newAddress('added'), role: 'owner' }),
    done: async (response, target) => {
      expect(response.status).toBe(200);
      expect(await counted('from member where workspace_id = $1', [target.id])).toBe(3);
    },
    crossed: {
      send: (target) => stranger.form(at(members(own.slug), target.slug), { email: stranger.email, role: 'owner', slug: target.slug }),
      status: 200,
    },
  },
  'POST /w/{slug}/members/role': {
    access: 'owner',
    send: (who, target) => who.form(`${members(target.slug)}/role`, { id: target.editorRow, role: 'owner' }),
    done: async (response, target) => {
      expect(response.status).toBe(200);
      expect(await counted("from member where id = $1 and role = 'owner'", [target.editorRow])).toBe(1);
    },
    crossed: { send: (target) => stranger.form(`${members(own.slug)}/role`, { id: target.editorRow, role: 'owner' }), status: 404 },
  },
  'POST /w/{slug}/members/remove': {
    access: 'owner',
    send: (who, target) => who.form(`${members(target.slug)}/remove`, { id: target.editorRow }),
    done: async (response, target) => {
      expect(response.status).toBe(200);
      expect(await counted('from member where id = $1', [target.editorRow])).toBe(0);
    },
    crossed: { send: (target) => stranger.form(`${members(own.slug)}/remove`, { id: target.editorRow }), status: 404 },
  },
  'GET /api/templates': {
    access: 'member',
    send: (who, target) => who.request(at('/api/templates', target.slug)),
    done: async (response) => expect(await response.text()).toContain(marks.subject),
    // Without a workspace in the address, a person gets their own.
    crossed: { send: () => stranger.request('/api/templates'), status: 200 },
  },
  'POST /api/designs': {
    access: 'member',
    send: (who, target) => who.json('POST', at('/api/designs', target.slug), { name: 'added', starter: 'blank' }),
    done: async (response, target) => {
      expect(response.status).toBe(201);
      expect(await counted("from template where workspace_id = $1 and slug = 'added'", [target.id])).toBe(1);
    },
    crossed: {
      send: (target) =>
        stranger.json('POST', at('/api/designs', own.slug), {
          name: `added-${randomBytes(4).toString('hex')}`,
          starter: 'blank',
          workspace: target.slug,
          workspaceId: target.id,
        }),
      status: 201,
    },
  },
  'GET /api/designs/{name}': {
    access: 'member',
    send: (who, target) => who.request(at('/api/designs/receipt', target.slug)),
    done: async (response) => expect(await response.text()).toContain(marks.sample),
    crossed: { send: () => stranger.request(at('/api/designs/receipt', own.slug)), status: 404 },
  },
  'PUT /api/designs/{name}': {
    access: 'member',
    send: (who, target) =>
      who.json('PUT', at('/api/designs/receipt', target.slug), { design: design(), sample: { ...sample(), saved: 'yes' } }),
    done: async (response, target) => {
      expect(response.status).toBe(200);
      expect(
        await counted("from template t join template_draft d on d.template_id = t.id where t.workspace_id = $1 and d.sample->>'saved' = 'yes'", [
          target.id,
        ]),
      ).toBe(1);
    },
    crossed: { send: () => stranger.json('PUT', at('/api/designs/receipt', own.slug), { design: design(), sample: {} }), status: 404 },
  },
  'POST /api/render': {
    access: 'member',
    send: (who, target) => who.json('POST', at('/api/render', target.slug), { name: 'receipt', design: STARTERS.blank.design, sample: STARTERS.blank.sample }),
    // The workspace's name is its brand, so this answer is drawn from its own data.
    done: async (response) => expect(await response.text()).toContain(marks.name),
    crossed: {
      send: (target) =>
        stranger.json('POST', at('/api/render', own.slug), {
          name: 'receipt',
          design: STARTERS.blank.design,
          sample: STARTERS.blank.sample,
          workspaceName: target.slug,
        }),
      status: 200,
    },
  },
};

/** Signed out in each of the ways there are: no cookie, a made-up one, and one that was ended. */
async function signedOut(): Promise<Visitor[]> {
  const madeUp = visitor();
  madeUp.jar.set('session', randomBytes(32).toString('base64url'));
  const ended = visitor();
  expect((await ended.form('/sign-in', { email: owner.email, password: 'correct-horse-battery' })).status).toBe(303);
  const kept = ended.jar.get('session')!;
  expect((await ended.form('/sign-out', {})).status).toBe(303);
  ended.jar.set('session', kept);
  return [visitor(), madeUp, ended];
}

beforeAll(async () => {
  owner = await signUp('iso-owner');
  editor = await signUp('iso-editor');
  stranger = await signUp('iso-stranger');
  own = await targetOf(stranger, 'Strangers Own');
  // A person's first request can change what is stored: have each made one beforehand.
  for (const person of [owner, editor, stranger]) expect((await person.request('/')).status).toBe(200);
});

describe('the route table', () => {
  it('has the cases here for every route that is not public', () => {
    const routes = table();
    expect(routes.filter((r) => r.access === 'public').map(keyOf).toSorted()).toEqual(PUBLIC.toSorted());
    const guarded = Object.fromEntries(routes.filter((r) => r.access !== 'public').map((r) => [keyOf(r), r.access]));
    expect(guarded).toEqual(Object.fromEntries(Object.entries(CASES).map(([key, c]) => [key, c.access])));
  });

  it('refuses every request that changes something and does not come from a page of the app', async () => {
    const target = await victim();
    const changing = table().filter((r) => r.method !== 'GET');
    const before = await everything();
    for (const route of changing) {
      const path = route.path.replace('{slug}', target.slug).replace('{name}', 'receipt');
      for (const origin of ['https://evil.example', 'null', `${ORIGIN}.evil.example`, `${ORIGIN}/`, undefined]) {
        const response = await owner.request(at(path, target.slug), {
          method: route.method,
          headers: { ...(origin === undefined ? {} : { origin }), 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ name: 'Planted', email: newAddress('planted'), role: 'owner', id: target.editorRow }).toString(),
        });
        expect(response.status, `${keyOf(route)} from ${origin}`).toBe(403);
      }
    }
    expect(await everything()).toEqual(before);
  });
});

describe.each(Object.entries(CASES))('%s', (key, route) => {
  it('turns a signed-out visitor away', async () => {
    const target = await victim();
    const visitors = await signedOut();
    const before = await everything();
    for (const nobody of visitors) {
      const response = await route.send(nobody, target);
      if (key.includes('/api/')) {
        expect([response.status, await response.clone().json()]).toEqual([401, { error: 'Sign in again.' }]);
      } else {
        expect([response.status, response.headers.get('location')]).toEqual([303, '/sign-in']);
      }
      await saysNothing(response, target);
    }
    expect(await everything()).toEqual(before);
  });

  it('gives another account nothing of it', async () => {
    const target = await victim();
    const before = await held(target.id);
    const all = await everything();
    const response = await route.send(stranger, target);
    if (route.access === 'signed-in') {
      // Anyone signed in may do this. It does nothing to anyone else.
      expect(response.status).toBeLessThan(400);
    } else {
      expect(response.status).toBe(404);
      expect(await everything()).toEqual(all);
    }
    await saysNothing(response, target);
    expect(await held(target.id)).toEqual(before);
  });

  if (route.crossed) {
    const crossed = route.crossed;
    it('cannot be reached through a workspace of one’s own', async () => {
      const target = await victim();
      const before = await held(target.id);
      const response = await crossed.send(target);
      expect(response.status).toBe(crossed.status);
      await saysNothing(response, target);
      expect(await held(target.id)).toEqual(before);
    });
  }

  if (route.access === 'owner') {
    it('refuses an editor', async () => {
      const target = await victim();
      const before = await everything();
      const response = await route.send(editor, target);
      expect(response.status).toBe(403);
      expect(await response.text()).not.toContain(owner.email);
      expect(await everything()).toEqual(before);
    });
  }

  // Without this, a case that names an address nobody can reach would pass everything above.
  it('works for who it is meant for', async () => {
    const target = await victim();
    const who = route.access === 'owner' || route.access === 'signed-in' ? owner : editor;
    await route.done(await route.send(who, target), target);
  });
});

describe('the public routes', () => {
  it('say nothing of anyone’s workspace to who is not in it', async () => {
    const target = await victim();
    const paths = table()
      .filter((r) => r.method === 'GET' && r.access === 'public')
      .map((r) => r.path.replace('{$}', ''));
    for (const who of [visitor(), stranger]) {
      for (const path of paths) await saysNothing(await who.request(at(path, target.slug)), target);
    }
  });
});
