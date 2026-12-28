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
import { call } from './publishing-helpers.ts';
import { mailCount, newAddress, ORIGIN, query, signUp, visitor, type Visitor } from './harness.ts';
import { png, send, upload } from './pictures.ts';

interface Route {
  method: string;
  path: string;
  access: 'public' | 'signed-in' | 'member' | 'owner' | 'key';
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
  // Emails are read by people who are signed in to nothing. An image is served to whoever
  // has its address, which holds a random id.
  'GET /images/{id}',
  'GET /icons/{file}',
];

type Person = Awaited<ReturnType<typeof signUp>>;

/** A workspace with something of every kind in it, made afresh for each case. */
interface Target {
  slug: string;
  id: string;
  ownerRow: string;
  editorRow: string;
  imageId: string;
  sectionId: string;
  keyId: string;
}

let owner: Person;
let editor: Person;
let stranger: Person;
/** The stranger's own workspace, which holds no template. */
let own: Target;
const marks = {
  name: 'Secret-Harbour',
  subject: 'Secret-Subject',
  sample: 'Secret-Sample',
  field: 'secret_merge_field',
  style: 'Secret-Style',
  section: 'Secret-Section',
  picture: 'Secret-Picture.png',
  key: 'Secret-Key',
};

const memberRow = async (workspace: string, user: string) =>
  (await query<{ id: string }>('select id from member where workspace_id = $1 and user_id = $2', [workspace, user]))[0]!.id;

/** `named` is what its style, saved section and picture are called. */
async function targetOf(person: Person, name: string, helper?: Person, named = marks): Promise<Target> {
  const slug = await makeWorkspace(person, {
    name,
    mergeFields: [{ name: 'Orders', fields: [{ name: marks.field, label: 'Order', type: 'text', example: '7' }] }],
  });
  const [{ id }] = (await query<{ id: string }>('select id from workspace where slug = $1', [slug])) as [{ id: string }];
  if (helper) {
    await query("insert into member (workspace_id, user_id, email, role) values ($1, $2, $3, 'editor')", [id, helper.id, helper.email]);
  }
  const image = await upload(person, slug, png(), 'image/png', named.picture);
  await query('insert into variant (workspace_id, position, block, name, settings) values ($1, 0, $2, $3, $4)', [
    id,
    'Button',
    'mine',
    JSON.stringify({ block: 'Button', name: 'mine', label: named.style }),
  ]);
  const [section] = await query<{ id: string }>('insert into section (workspace_id, name, node, fields, sample) values ($1, $2, $3, $4, $5) returning id', [
    id,
    named.section,
    JSON.stringify({ block: 'Divider' }),
    '[]',
    '{}',
  ]);
  const [apiKey] = await query<{ id: string }>('insert into api_key (workspace_id, name, first, hash) values ($1, $2, $3, $4) returning id', [
    id,
    named.key,
    'esk_abcd',
    randomBytes(32),
  ]);
  return {
    keyId: apiKey!.id,
    slug,
    id,
    ownerRow: await memberRow(id, person.id),
    editorRow: helper ? await memberRow(id, helper.id) : '',
    imageId: image.id,
    sectionId: section!.id,
  };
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
  expect((await owner.json('POST', at('/api/designs/receipt/publish', target.slug), {})).status).toBe(201);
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
     union all select 'variant', to_jsonb(v)::text from variant v where workspace_id = $1
     union all select 'section', to_jsonb(s)::text from section s where workspace_id = $1
     union all select 'api_key', to_jsonb(k)::text from api_key k where workspace_id = $1
     union all select 'version', to_jsonb(v)::text from template_version v join template t on t.id = v.template_id where t.workspace_id = $1
     union all select 'user', to_jsonb(u)::text from "user" u where id in (select user_id from member where workspace_id = $1)
     order by 1, 2`,
    [workspace],
  );

/** An answer holds nothing that only a member may know. */
async function saysNothing(response: Response, target: Target) {
  const said = `${await response.clone().text()} ${JSON.stringify([...response.headers])}`;
  const secrets = [...Object.values(marks), target.slug, target.id, target.editorRow, target.imageId, target.sectionId, target.keyId, owner.email, editor.email];
  for (const secret of secrets) expect(said, `the answer holds ${secret}`).not.toContain(secret);
}

const at = (path: string, workspace: string) => `${path}?workspace=${workspace}`;
const members = (slug: string) => `/w/${slug}/members`;
const counted = async (sql: string, values: unknown[]) => Number((await query<{ n: string }>(`select count(*) as n ${sql}`, values))[0]!.n);
/** The file is still there, whatever was tried. */
const served = async (imageId: string) => expect((await visitor().request(`/images/${imageId}`)).status).toBe(200);

const picture = (imageId: string) => ({ block: 'Image', props: { src: { url: `asset:${imageId}` }, alt: '' } });
/** A design system that shows a picture, as the editor would send it. The first save says revision 1. */
const showing = (imageId: string) => ({
  designSystem: { brand: { name: 'Mine', logo: { src: `asset:${imageId}`, width: 40, alt: '' } } },
  variants: [],
  revision: '1',
});
const withPicture = (imageId: string) => {
  const email = structuredClone(STARTERS.blank.design) as any;
  email.root.children[1].children.push(picture(imageId));
  return email;
};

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
  'POST /api/send-test': {
    access: 'member',
    send: (who, target) => who.json('POST', at('/api/send-test', target.slug), { name: 'receipt', design: design(), sample: sample() }),
    // It goes to whoever asked, and the answer says where.
    done: async (response) => {
      expect(response.status).toBe(200);
      const { to } = (await response.json()) as { to: string };
      expect([owner.email, editor.email]).toContain(to);
      expect(await mailCount(to, /Secret-Subject/)).toBeGreaterThan(0);
    },
    crossed: {
      send: (target) =>
        stranger.json('POST', at('/api/send-test', own.slug), { name: 'receipt', design: withPicture(target.imageId), sample: STARTERS.blank.sample }),
      status: 400,
    },
  },
  'POST /api/designs/{name}/publish': {
    access: 'member',
    send: (who, target) => who.json('POST', at('/api/designs/receipt/publish', target.slug), {}),
    done: async (response, target) => {
      expect(response.status).toBe(201);
      expect(await counted('from template_version v join template t on t.id = v.template_id where t.workspace_id = $1', [target.id])).toBe(2);
    },
    crossed: { send: () => stranger.json('POST', at('/api/designs/receipt/publish', own.slug), {}), status: 404 },
  },
  'GET /api/designs/{name}/versions': {
    access: 'member',
    send: (who, target) => who.request(at('/api/designs/receipt/versions', target.slug)),
    done: async (response) => expect(await response.text()).toContain('1.0.0'),
    crossed: { send: () => stranger.request(at('/api/designs/receipt/versions', own.slug)), status: 404 },
  },
  'POST /api/designs/{name}/versions/{version}/restore': {
    access: 'member',
    send: (who, target) => who.json('POST', at('/api/designs/receipt/versions/1.0.0/restore', target.slug), {}),
    done: async (response) => expect([response.status, await response.json()]).toEqual([201, { version: '1.1.0' }]),
    crossed: { send: () => stranger.json('POST', at('/api/designs/receipt/versions/1.0.0/restore', own.slug), {}), status: 404 },
  },
  'POST /api/designs/{name}/export': {
    access: 'member',
    send: (who, target) => who.json('POST', at('/api/designs/receipt/export', target.slug), { target: 'handlebars' }),
    done: async (response) => expect(await response.text()).toContain(marks.subject),
    crossed: { send: () => stranger.json('POST', at('/api/designs/receipt/export', own.slug), { target: 'handlebars' }), status: 404 },
  },
  'GET /w/{slug}/keys': {
    access: 'owner',
    send: (who, target) => who.request(`/w/${target.slug}/keys`),
    done: async (response) => expect(await response.text()).toContain(marks.key),
  },
  'POST /w/{slug}/keys': {
    access: 'owner',
    send: (who, target) => who.form(`/w/${target.slug}/keys`, { name: 'Added' }),
    done: async (response, target) => {
      expect(response.status).toBe(200);
      expect(await counted('from api_key where workspace_id = $1', [target.id])).toBe(2);
    },
  },
  'POST /w/{slug}/keys/revoke': {
    access: 'owner',
    send: (who, target) => who.form(`/w/${target.slug}/keys/revoke`, { id: target.keyId }),
    done: async (response, target) => {
      expect(response.status).toBe(200);
      expect(await counted('from api_key where id = $1 and revoked_at is not null', [target.keyId])).toBe(1);
    },
    crossed: { send: (target) => stranger.form(`/w/${own.slug}/keys/revoke`, { id: target.keyId }), status: 404 },
  },
  'GET /api/design-system': {
    access: 'member',
    send: (who, target) => who.request(at('/api/design-system', target.slug)),
    done: async (response) => expect(await response.text()).toContain(marks.style),
    crossed: { send: () => stranger.request(at('/api/design-system', own.slug)), status: 200 },
  },
  'PUT /api/design-system': {
    access: 'member',
    send: (who, target) =>
      who.json('PUT', at('/api/design-system', target.slug), { designSystem: { brand: { name: 'Changed' } }, variants: [], revision: '1' }),
    done: async (response, target) => {
      expect(response.status).toBe(200);
      expect(await counted("from design_system where workspace_id = $1 and values->'brand'->>'name' = 'Changed'", [target.id])).toBe(1);
      expect(await counted('from variant where workspace_id = $1', [target.id])).toBe(0);
    },
    // A picture of theirs cannot be taken into one's own.
    crossed: { send: (target) => stranger.json('PUT', at('/api/design-system', own.slug), showing(target.imageId)), status: 400 },
  },
  'GET /api/images': {
    access: 'member',
    send: (who, target) => who.request(at('/api/images', target.slug)),
    done: async (response) => expect(await response.text()).toContain(marks.picture),
    crossed: { send: () => stranger.request(at('/api/images', own.slug)), status: 200 },
  },
  'POST /api/images': {
    access: 'member',
    send: (who, target) => send(who, target.slug, png()),
    done: async (response, target) => {
      expect(response.status).toBe(201);
      expect(await counted('from asset where workspace_id = $1', [target.id])).toBe(2);
    },
    crossed: {
      send: (target) => send(stranger, `${own.slug}&workspaceId=${target.id}`, png()),
      status: 201,
    },
  },
  'DELETE /api/images/{id}': {
    access: 'member',
    send: (who, target) => who.json('DELETE', at(`/api/images/${target.imageId}`, target.slug)),
    done: async (response, target) => {
      expect(response.status).toBe(200);
      expect(await counted('from asset where id = $1', [target.imageId])).toBe(0);
    },
    crossed: { send: (target) => stranger.json('DELETE', at(`/api/images/${target.imageId}`, own.slug)), status: 404 },
  },
  'GET /api/sections': {
    access: 'member',
    send: (who, target) => who.request(at('/api/sections', target.slug)),
    done: async (response) => expect(await response.text()).toContain(marks.section),
    crossed: { send: () => stranger.request(at('/api/sections', own.slug)), status: 200 },
  },
  'POST /api/sections': {
    access: 'member',
    send: (who, target) => who.json('POST', at('/api/sections', target.slug), { name: 'Added', node: { block: 'Divider' }, fields: [], sample: {} }),
    done: async (response, target) => {
      expect(response.status).toBe(201);
      expect(await counted("from section where workspace_id = $1 and name = 'Added'", [target.id])).toBe(1);
    },
    crossed: {
      send: (target) =>
        stranger.json('POST', at('/api/sections', own.slug), { name: 'Theirs', node: picture(target.imageId), fields: [], sample: {} }),
      status: 400,
    },
  },
  'DELETE /api/sections/{id}': {
    access: 'member',
    send: (who, target) => who.json('DELETE', at(`/api/sections/${target.sectionId}`, target.slug)),
    done: async (response, target) => {
      expect(response.status).toBe(200);
      expect(await counted('from section where id = $1', [target.sectionId])).toBe(0);
    },
    crossed: { send: (target) => stranger.json('DELETE', at(`/api/sections/${target.sectionId}`, own.slug)), status: 404 },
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
  own = await targetOf(stranger, 'Strangers Own', undefined, { ...marks, style: 'Own-Style', section: 'Own-Section', picture: 'Own-Picture.png' });
  // A person's first request can change what is stored: have each made one beforehand.
  for (const person of [owner, editor, stranger]) expect((await person.request('/')).status).toBe(200);
});

describe('the route table', () => {
  it('has the cases here for every route that is not public', () => {
    const routes = table();
    expect(routes.filter((r) => r.access === 'public').map(keyOf).toSorted()).toEqual(PUBLIC.toSorted());
    const guarded = Object.fromEntries(routes.filter((r) => r.access !== 'public' && r.access !== 'key').map((r) => [keyOf(r), r.access]));
    expect(guarded).toEqual(Object.fromEntries(Object.entries(CASES).map(([key, c]) => [key, c.access])));
  });

  // What `held` compares is listed by hand, and a table left out of it is not compared.
  it('has here every table that holds a workspace’s data', async () => {
    const tables = await query<{ table_name: string }>(
      "select table_name from information_schema.columns where table_schema = 'public' and column_name = 'workspace_id' order by 1",
    );
    const kinds = new Set((await held((await victim()).id)).map((row) => row.kind));
    expect(tables.map((t) => t.table_name).filter((name) => !kinds.has(name))).toEqual([]);
  });

  it('refuses every request that changes something and does not come from a page of the app', async () => {
    const target = await victim();
    // Routes that take a key are called by programs, which name no page. They look at no
    // cookie, which is what this protects: see below.
    const changing = table().filter((r) => r.method !== 'GET' && r.access !== 'key');
    const before = await everything();
    for (const route of changing) {
      const id = route.path.includes('/images/') ? target.imageId : target.sectionId;
      const path = route.path.replace('{slug}', target.slug).replace('{name}', 'receipt').replace('{version}', '1.0.0').replace('{id}', id);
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
    await served(target.imageId);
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
      await served(target.imageId);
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

describe('another’s picture', () => {
  it('cannot be drawn or saved into anything of one’s own', async () => {
    const target = await victim();
    await stranger.json('POST', at('/api/designs', own.slug), { name: `used-${target.imageId}`, starter: 'blank' });
    const taken = withPicture(target.imageId);
    const name = `used-${target.imageId}`;
    const before = await everything();
    const answers = [
      await stranger.json('PUT', at(`/api/designs/${name}`, own.slug), { design: taken, sample: {} }),
      await stranger.json('POST', at('/api/render', own.slug), { name, design: taken, sample: STARTERS.blank.sample }),
      await stranger.json('POST', at('/api/render', own.slug), {
        name,
        design: STARTERS.blank.design,
        sample: STARTERS.blank.sample,
        designSystem: showing(target.imageId).designSystem,
      }),
      await stranger.json('PUT', at('/api/design-system', own.slug), showing(target.imageId)),
      await stranger.json('POST', at('/api/sections', own.slug), { name: 'Taken', node: picture(target.imageId), fields: [], sample: {} }),
    ];
    // The same words as for a picture that is nowhere.
    for (const answer of answers) {
      expect([answer.status, await answer.json()]).toEqual([
        400,
        { error: 'A picture used here is not one of this workspace\'s. Upload it, or choose another.' },
      ]);
    }
    expect(await everything()).toEqual(before);
  });
});

describe('the public routes', () => {
  it('say nothing of anyone’s workspace to who is not in it', async () => {
    const target = await victim();
    const paths = table()
      .filter((r) => r.method === 'GET' && r.access === 'public')
      .map((r) => r.path.replace('{$}', '').replace('{id}', target.imageId).replace('{file}', 'website.png'));
    for (const who of [visitor(), stranger]) {
      for (const path of paths) await saysNothing(await who.request(at(path, target.slug)), target);
    }
  });
});

describe('what a key reaches', () => {
  const ROUTES: Record<string, (key: string) => Promise<Response>> = {
    'GET /api/v1/templates': (key) => call(key, 'templates'),
    'GET /api/v1/templates/{name}/schema': (key) => call(key, 'templates/receipt/schema'),
    'POST /api/v1/templates/{name}/render': (key) => call(key, 'templates/receipt/render', { data: sample() }),
  };
  const keyFor = async (person: Person, workspace: string) => {
    const page = await (await person.form(`/w/${workspace}/keys`, { name: 'Theirs' })).text();
    return /esk_[A-Za-z0-9_-]{43}/.exec(page)![0];
  };

  it('has here every route that takes a key, and no other takes one', () => {
    expect(table().filter((r) => r.access === 'key').map(keyOf).toSorted()).toEqual(Object.keys(ROUTES).toSorted());
  });

  it.each(Object.entries(ROUTES))('%s gives a key of another workspace nothing of it', async (_, send) => {
    const target = await victim();
    const theirs = await keyFor(stranger, own.slug);
    const before = await held(target.id);
    const response = await send(theirs);
    expect([200, 404]).toContain(response.status);
    await saysNothing(response, target);
    expect(await held(target.id)).toEqual(before);
  });

  it.each(Object.entries(ROUTES))('%s turns away whoever has no key of its own, a signed-in owner too', async (route, send) => {
    const target = await victim();
    const before = await everything();
    const [method, path] = route.split(' ') as [string, string];
    const signedIn = await owner.request(path.replace('{name}', 'receipt'), {
      method,
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      ...(method === 'GET' ? {} : { body: JSON.stringify({ data: sample() }) }),
    });
    for (const response of [signedIn, await send(''), await send(`esk_${randomBytes(32).toString('base64url')}`)]) {
      expect(response.status).toBe(401);
      await saysNothing(response, target);
    }
    expect(await everything()).toEqual(before);
  });
});
