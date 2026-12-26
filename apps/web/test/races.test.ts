// What two things happening at once must not do. Where the moment is too short to hit by
// chance, a second connection holds a row, as the other request would.
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { DATABASE_URL, newAddress, PASSWORD, query, signUp, visitor, type Visitor } from './harness.ts';

/** Another request at work: what it holds stays held until it is done. */
async function meanwhile() {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  await client.query('begin');
  return {
    run: (sql: string, values: unknown[] = []) => client.query(sql, values),
    done: async () => {
      await client.query('commit');
      await client.end();
    },
  };
}

/** Waits for a query of the app to stand at a lock, or for its answer if it never does. */
async function waitsOrAnswers(request: Promise<Response>): Promise<void> {
  const state = { answered: false };
  const ended = () => (state.answered = true);
  void request.then(ended, ended);
  for (let tries = 0; tries < 200 && !state.answered; tries++) {
    const [{ n }] = (await query<{ n: string }>(
      "select count(*) as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
    )) as [{ n: string }];
    if (Number(n) > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

describe('a password that is changed while someone signs in with the old one', () => {
  it('leaves them no session', async () => {
    const person = await signUp('raced');
    const thief = visitor();
    // What choosing a new password does: it takes the account, ends its sessions and
    // writes the new hash, all at once.
    const reset = await meanwhile();
    await reset.run('select 1 from "user" where id = $1 for update', [person.id]);
    const entering = thief.form('/sign-in', { email: person.email, password: PASSWORD });
    await waitsOrAnswers(entering);
    await reset.run('delete from session where user_id = $1', [person.id]);
    await reset.run(`update "user" set password_hash = '$argon2id$v=19$m=19456,t=2,p=1$bm90aGluZw$bm90aGluZw' where id = $1`, [person.id]);
    await reset.done();

    expect((await entering).status).toBe(401);
    expect(await query('select 1 from session where user_id = $1', [person.id])).toHaveLength(0);
  });
});

type Person = Awaited<ReturnType<typeof signUp>>;

const workspaceId = async (slug: string) => (await query<{ id: string }>('select id from workspace where slug = $1', [slug]))[0]!.id;
const addAs = async (workspace: string, person: Person, role: string) =>
  (
    await query<{ id: string }>('insert into member (workspace_id, user_id, email, role) values ($1, $2, $3, $4) returning id', [
      workspace,
      person.id,
      person.email,
      role,
    ])
  )[0]!.id;
const rowOf = async (workspace: string, person: Person) =>
  (await query<{ id: string }>('select id from member where workspace_id = $1 and user_id = $2', [workspace, person.id]))[0]!.id;
const owners = async (workspace: string) =>
  (await query("select 1 from member where workspace_id = $1 and role = 'owner' and user_id is not null", [workspace])).length;
const setRole = (who: Visitor, slug: string, id: string, role: string) => who.form(`/w/${slug}/members/role`, { id, role });
const remove = (who: Visitor, slug: string, id: string) => who.form(`/w/${slug}/members/remove`, { id });

describe('the last owner', () => {
  it('stays when two owners demote or remove each other at once', async () => {
    const first = await signUp('pair-one');
    const second = await signUp('pair-two');
    for (const act of [
      (who: Person, slug: string, id: string) => setRole(who, slug, id, 'editor'),
      (who: Person, slug: string, id: string) => remove(who, slug, id),
    ]) {
      for (let round = 0; round < 4; round++) {
        const slug = await makeWorkspace(first, {});
        const id = await workspaceId(slug);
        await addAs(id, second, 'owner');
        const [firsts, seconds] = [await rowOf(id, first), await rowOf(id, second)];
        const answers = await Promise.all([act(first, slug, seconds), act(second, slug, firsts)]);
        for (const answer of answers) expect(answer.status).toBeLessThan(500);
        expect(await owners(id)).toBeGreaterThan(0);
      }
    }
  });

  // Takes three other changes at the same moment to happen: they are made by hand here, by
  // one that holds the workspace and then the row that the request reaches first.
  it('stays when the owners change while a change waits for them', async () => {
    const first = await signUp('moved-one');
    const second = await signUp('moved-two');
    const third = await signUp('moved-three');
    const slug = await makeWorkspace(first, {});
    const id = await workspaceId(slug);
    await addAs(id, second, 'owner');
    const thirds = await addAs(id, third, 'editor');

    const other = await meanwhile();
    await other.run('select 1 from workspace where id = $1 for update', [id]);
    await other.run('select 1 from member where workspace_id = $1 and user_id = $2 for update', [id, first.id]);
    const demoting = setRole(first, slug, thirds, 'editor');
    await waitsOrAnswers(demoting);
    await other.run("update member set role = 'owner' where id = $1", [thirds]);
    await other.run("update member set role = 'editor' where workspace_id = $1 and user_id <> $2", [id, third.id]);
    await other.done();

    expect((await demoting).status).toBe(409);
    expect(await owners(id)).toBe(1);
  });
});

describe('the limits on a workspace, with requests that come at once', () => {
  it('stops at 100 members', async () => {
    const owner = await signUp('crowd');
    const slug = await makeWorkspace(owner, {});
    const id = await workspaceId(slug);
    await query(
      "insert into member (workspace_id, email, role) select $1, 'filler-' || n || '@example.com', 'editor' from generate_series(1, 95) n",
      [id],
    );
    const added = await Promise.all(
      Array.from({ length: 12 }, () => owner.form(`/w/${slug}/members`, { email: newAddress('crowd'), role: 'editor' })),
    );
    expect(added.map((r) => r.status).toSorted()).toEqual([...Array<number>(4).fill(200), ...Array<number>(8).fill(409)]);
    expect(await query('select 1 from member where workspace_id = $1', [id])).toHaveLength(100);
  });

  it('stops at 200 templates', async () => {
    const owner = await signUp('hoard');
    const slug = await makeWorkspace(owner, {});
    const id = await workspaceId(slug);
    await query("insert into template (workspace_id, slug, title, subject) select $1, 'filler-' || n, 'x', 'x' from generate_series(1, 196) n", [id]);
    const made = await Promise.all(
      Array.from({ length: 8 }, (_, n) => owner.json('POST', `/api/designs?workspace=${slug}`, { name: `burst-${n}`, starter: 'blank' })),
    );
    expect(made.map((r) => r.status).toSorted()).toEqual([...Array<number>(4).fill(201), ...Array<number>(4).fill(409)]);
    expect(await query('select 1 from template where workspace_id = $1', [id])).toHaveLength(200);
  });
});
