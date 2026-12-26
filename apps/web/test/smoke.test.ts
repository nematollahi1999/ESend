import { describe, expect, it } from 'vitest';
import { query, signUp } from './harness.ts';

describe('the app', () => {
  it('signs a person up and keeps them signed in once their address is confirmed', async () => {
    const person = await signUp('smoke');
    const session = await (await person.request('/api/session')).json();
    expect(session.user).toMatchObject({ email: person.email, emailVerified: true });
    const [account] = await query<{ password_hash: string }>('select password_hash from "user" where id = $1', [person.id]);
    expect(account!.password_hash).toMatch(/^\$argon2id\$/);
    expect(account!.password_hash).not.toContain('correct-horse');
    // Neither is a session or an emailed link kept as it is sent.
    const [cookie] = person.jar.values();
    const [held] = await query<{ found: string }>('select count(*) as found from session where token_hash = convert_to($1, \'UTF8\')', [cookie]);
    expect(held!.found).toBe('0');
  });
});
