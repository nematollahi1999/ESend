import { describe, expect, it } from 'vitest';
import { query, signUp } from './harness.ts';

describe('the app', () => {
  it('signs a person up and keeps them signed in once their address is confirmed', async () => {
    const person = await signUp('smoke');
    const session = await (await person.request('/api/auth/get-session')).json();
    expect(session.user).toMatchObject({ email: person.email, emailVerified: true });
    const [account] = await query<{ password: string }>('select password from account where user_id = $1', [person.id]);
    expect(account!.password).not.toContain('correct-horse');
  });
});
