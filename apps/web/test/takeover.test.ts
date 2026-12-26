// Someone who signs up with an address that is not theirs gets nothing by it: only who
// reads the mailbox can choose the password, so only they can ever confirm the account.
import { describe, expect, it } from 'vitest';
import { confirm, linkFor, mailCount, newAddress, query, register, signUp, visitor, type Visitor } from './harness.ts';

const CONFIRM = /Confirm your email/;
const THEIRS = 'the-strangers-own-password';
const MINE = 'the-owners-own-password';

/** The sign-up form, with a password added to it as anyone can add one. */
const rawSignUp = async (email: string, password: string) =>
  expect((await register(visitor(), email, { password })).status).toBe(200);
const signIn = (who: Visitor, email: string, password: string) => who.form('/sign-in', { email, password });
const verified = async (email: string) =>
  (await query<{ email_verified: boolean }>('select email_verified from "user" where email = $1', [email]))[0]?.email_verified;

/** A workspace somebody else added this address to, before its owner had an account. */
async function invite(email: string): Promise<string> {
  const host = await signUp('host');
  expect((await host.form('/workspaces', { name: 'Shared Work' })).status).toBe(303);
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
  expect((await signIn(visitor(), email, MINE)).status).toBe(303);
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
    const link = await linkFor(email, CONFIRM);
    for (const method of ['GET', 'HEAD', 'GET']) expect((await scanner.request(link, { method })).status).toBe(200);
    expect(await verified(email)).toBe(false);
  });

  it('shows who has not confirmed that they choose a password, however the link was asked for', async () => {
    const email = newAddress('asked-again');
    await rawSignUp(email, THEIRS);
    const person = visitor();
    await person.form('/forgot-password', { email });
    expect(await mailCount(email, CONFIRM)).toBe(2);
    expect(await (await person.request(await linkFor(email, CONFIRM))).text()).toContain('Choose your password');
  });

  it('keeps the password a stranger typed nowhere, and takes a link only once', async () => {
    const email = newAddress('once');
    await rawSignUp(email, THEIRS);
    expect((await query<{ kept: boolean }>('select password_hash is not null as kept from "user" where email = $1', [email]))[0]!.kept).toBe(false);
    const link = new URL(await linkFor(email, CONFIRM));
    const token = link.searchParams.get('token')!;
    const tries = await Promise.all([MINE, THEIRS].map((password) => visitor().form('/reset-password', { token, password })));
    expect(tries.map((t) => t.status).toSorted()).toEqual([303, 400]);

  });
});
