// What two things happening at once must not do. Where the moment is too short to hit by
// chance, a second connection holds a row, as the other request would.
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { DATABASE_URL, PASSWORD, query, signUp, visitor } from './harness.ts';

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
  let answered = false;
  void request.finally(() => (answered = true));
  for (let tries = 0; tries < 200 && !answered; tries++) {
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
