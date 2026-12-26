// Someone who signs up with an address that is not theirs gets nothing by it: only who
// reads the mailbox can choose the password, so only they can ever confirm the account.
import { describe, expect, it } from 'vitest';
import { confirm, linkFor, mailCount, newAddress, query, signUp, visitor, type Visitor } from './harness.ts';

const CONFIRM = /Confirm your email/;
const THEIRS = 'the-strangers-own-password';
const MINE = 'the-owners-own-password';

/** Straight to Better Auth, as anyone can. */
const rawSignUp = async (email: string, password: string) =>
  expect((await visitor().json('POST', '/api/auth/sign-up/email', { email, password, name: 'Somebody' })).status).toBe(200);
const signIn = (who: Visitor, email: string, password: string) => who.json('POST', '/api/auth/sign-in/email', { email, password });
const verified = async (email: string) =>
  (await query<{ email_verified: boolean }>('select email_verified from "user" where email = $1', [email]))[0]?.email_verified;

/** A workspace somebody else added this address to, before its owner had an account. */
async function invite(email: string): Promise<string> {
  const host = await signUp('host');
  expect((await host.form('/?/create', { name: 'Shared Work' })).status).toBe(303);
  const [row] = await query<{ slug: string; id: string }>(
    'select w.slug, w.id from workspace w join member m on m.workspace_id = w.id where m.user_id = $1',
    [host.id],
  );
  await query("insert into member (workspace_id, email, role) values ($1, $2, 'editor')", [row!.id, email]);
  return row!.slug;
}

async function ownerWins(email: string, slug: string): Promise<void> {
  const owner = visitor();
  expect((await confirm(owner, email, MINE)).status).toBe(303);
  expect(await (await owner.request('/')).text()).toContain(slug);

  const stranger = visitor();
  expect((await signIn(stranger, email, THEIRS)).status).toBe(401);
  expect(stranger.jar.size).toBe(0);
  expect((await signIn(visitor(), email, MINE)).status).toBe(200);
}

describe('an address signed up by a stranger', () => {
  it('cannot be used by them, before or after its owner confirms it', async () => {
    const email = newAddress('victim');
    const slug = await invite(email);
    await rawSignUp(email, THEIRS);
    expect((await signIn(visitor(), email, THEIRS)).status).toBe(401);
    await ownerWins(email, slug);
  });

  it('stays the owner’s when the stranger signs it up again after them', async () => {
    const email = newAddress('second');
    const slug = await invite(email);
    await rawSignUp(email, MINE);
    await linkFor(email, CONFIRM);
    await rawSignUp(email, THEIRS);
    expect(await mailCount(email, CONFIRM)).toBe(2);
    await ownerWins(email, slug);
  });

  it('is not confirmed by a program that only opens the links of an email', async () => {
    const email = newAddress('scanned');
    await rawSignUp(email, THEIRS);
    const scanner = visitor();
    const back = await scanner.request(await linkFor(email, CONFIRM));
    await scanner.request(back.headers.get('location')!);
    expect(await verified(email)).toBe(false);
  });

  it('shows who has not confirmed that they choose a password, however the link was asked for', async () => {
    const email = newAddress('asked-again');
    await rawSignUp(email, THEIRS);
    const person = visitor();
    await person.form('/forgot-password', { email });
    expect(await mailCount(email, CONFIRM)).toBe(2);
    const back = await person.request(await linkFor(email, CONFIRM));
    expect(await (await person.request(back.headers.get('location')!)).text()).toContain('Choose your password');
  });

  it('has no other way to be confirmed', async () => {
    const email = newAddress('other-way');
    await rawSignUp(email, THEIRS);
    expect((await visitor().request('/api/auth/verify-email?token=anything')).status).toBe(404);
    // Asking for the confirmation again sends the same kind of link.
    expect((await visitor().json('POST', '/api/auth/send-verification-email', { email })).status).toBe(200);
    expect(await mailCount(email, CONFIRM)).toBe(2);
    await confirm(visitor(), email, MINE);
    expect(await verified(email)).toBe(true);
    expect((await signIn(visitor(), email, THEIRS)).status).toBe(401);
  });
});
