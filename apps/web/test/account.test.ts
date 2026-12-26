// The account screens, through their forms: what a browser without JavaScript does.
import { describe, expect, it } from 'vitest';
import { linkFor, MAILPIT, newAddress, ORIGIN, PASSWORD, query, signUp, visitor, type Visitor } from './harness.ts';

const NEW_PASSWORD = 'another-long-password';
const CONFIRM = /Confirm your email/;
const RESET = /Set a new password/;

const session = async (person: Visitor) => (await person.request('/api/auth/get-session')).json();
const signIn = (person: Visitor, email: string, password = PASSWORD, next?: string) =>
  person.form('/sign-in?/signIn', { email, password, ...(next === undefined ? {} : { next }) });
const register = (person: Visitor, email: string, fields: Record<string, string> = {}) =>
  person.form('/sign-up', { name: 'A person', email, password: PASSWORD, ...fields });
const accounts = async (email: string) => (await query('select id from "user" where email = $1', [email])).length;

/** How many emails with this subject an address has had, once any on their way have arrived. */
async function mailCount(address: string, subject: RegExp): Promise<number> {
  await new Promise((resolve) => setTimeout(resolve, 800));
  const found = (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)).json()) as {
    messages: { Subject: string }[];
  };
  return found.messages.filter((m) => subject.test(m.Subject)).length;
}

/** All that an answer says, without the typed address and what differs between any two answers. */
async function answer(response: Response, address: string) {
  return {
    status: response.status,
    location: response.headers.get('location'),
    cookies: response.headers.getSetCookie(),
    body: (await response.text()).replaceAll(address, 'ADDRESS').replace(/nonce="[^"]*"/g, 'nonce'),
  };
}

/** Signed up but not confirmed. */
async function unconfirmed(): Promise<string> {
  const email = newAddress('unconfirmed');
  expect((await register(visitor(), email)).status).toBe(200);
  await linkFor(email, CONFIRM);
  return email;
}

describe('signing up', () => {
  it('asks to check the email, and the link confirms the address and signs in', async () => {
    const person = visitor();
    const email = newAddress('new');
    const made = await register(person, email);
    expect(made.status).toBe(200);
    expect(await made.text()).toContain('Check your email');
    expect(await session(person)).toBeNull();

    const confirmed = await person.request(await linkFor(email, CONFIRM));
    expect(confirmed.status).toBe(302);
    const landed = await person.request(confirmed.headers.get('location')!);
    expect(landed.status).toBe(303);
    expect(landed.headers.get('location')).toBe('/');
    expect((await session(person)).user).toMatchObject({ email, emailVerified: true, name: 'A person' });
  });

  it('goes on to the page that was asked for, once confirmed', async () => {
    const person = visitor();
    const email = newAddress('onward');
    await register(person, email, { next: '/w/some-place?tab=members' });
    const confirmed = await person.request(await linkFor(email, CONFIRM));
    const landed = await person.request(confirmed.headers.get('location')!);
    expect(landed.headers.get('location')).toBe('/w/some-place?tab=members');
  });

  it('gives a taken address the same answer as an unknown one, and changes nothing', async () => {
    const taken = await signUp('taken');
    const fresh = newAddress('fresh');
    const known = await answer(await register(visitor(), taken.email), taken.email);
    const unknown = await answer(await register(visitor(), fresh), fresh);
    expect(known).toEqual(unknown);
    expect(known.status).toBe(200);
    expect(await accounts(taken.email)).toBe(1);
    expect(await mailCount(taken.email, CONFIRM)).toBe(1);
  });

  it.each([
    ['a short password', { password: 'too-short' }, 'at least 10 characters'],
    ['a very long password', { password: 'p'.repeat(129) }, 'at most 128 characters'],
    ['no name', { name: '   ' }, 'Enter your name'],
    ['a very long name', { name: 'n'.repeat(101) }, 'at most 100 characters'],
    ['no address', { email: 'not-an-address' }, 'Enter an email address'],
  ])('refuses %s, says why and keeps what was typed but the password', async (_what, fields, message) => {
    const email = newAddress('refused');
    const refused = await register(visitor(), email, fields);
    expect(refused.status).toBe(400);
    const body = await refused.text();
    expect(body).toContain(message);
    if (!('email' in fields)) expect(body).toContain(email);
    expect(body).not.toContain('password' in fields ? fields.password : PASSWORD);
    expect(await accounts(email)).toBe(0);
  });
});

describe('signing in and out', () => {
  it('signs in, and the sign-out button ends the session', async () => {
    const { email } = await signUp('inout');
    const person = visitor();
    const entered = await signIn(person, `  ${email.toUpperCase()} `);
    expect(entered.status).toBe(303);
    expect(entered.headers.get('location')).toBe('/');
    expect((await session(person)).user.email).toBe(email);

    const kept = new Map(person.jar);
    const left = await person.form('/sign-out', {});
    expect(left.status).toBe(303);
    expect(left.headers.get('location')).toBe('/sign-in');
    expect(person.jar.size).toBe(0);
    // The session is ended on the server too: the old cookie is worth nothing.
    for (const [name, value] of kept) person.jar.set(name, value);
    expect(await session(person)).toBeNull();
  });

  it('refuses a sign-out sent by another site', async () => {
    const person = await signUp('forged');
    const forged = await person.request('/sign-out', {
      method: 'POST',
      headers: { origin: 'https://example.com', 'content-type': 'application/x-www-form-urlencoded' },
    });
    expect(forged.status).toBe(403);
    expect((await session(person)).user.email).toBe(person.email);
  });

  it('says the same of a wrong password and an unknown address', async () => {
    const { email } = await signUp('wrong');
    const stranger = newAddress('nobody');
    const known = await answer(await signIn(visitor(), email, 'not-the-password'), email);
    const unknown = await answer(await signIn(visitor(), stranger, 'not-the-password'), stranger);
    expect(known).toEqual(unknown);
    expect(known.status).toBe(401);
    expect(known.body).toContain('The email address or password is not right');
    expect(known.body).not.toContain('not-the-password');
  });

  it('offers to send the confirmation again to someone who has not confirmed', async () => {
    const email = await unconfirmed();
    const person = visitor();
    const refused = await signIn(person, email);
    expect(refused.status).toBe(403);
    const body = await refused.text();
    expect(body).toContain('Confirm your email address first');
    expect(body).toContain('?/resend');
    expect(await session(person)).toBeNull();
    // Signing up sent one and this try another.
    expect(await mailCount(email, CONFIRM)).toBe(2);

    expect((await person.form('/sign-in?/resend', { email })).status).toBe(200);
    expect(await mailCount(email, CONFIRM)).toBe(3);
  });

  it('gives the same answer to a resend for any address, and sends only to the unconfirmed', async () => {
    const waiting = await unconfirmed();
    const done = await signUp('done');
    const stranger = newAddress('nobody');
    const resend = async (email: string) => answer(await visitor().form('/sign-in?/resend', { email }), email);
    const answers = [await resend(waiting), await resend(done.email), await resend(stranger)];
    expect(answers[0]).toEqual(answers[1]);
    expect(answers[0]).toEqual(answers[2]);
    expect(answers[0]!.status).toBe(200);
    expect(await mailCount(waiting, CONFIRM)).toBe(2);
    expect(await mailCount(done.email, CONFIRM)).toBe(1);
    expect(await mailCount(stranger, CONFIRM)).toBe(0);
  });

  it('says so when a confirmation link is not valid', async () => {
    const person = visitor();
    const email = newAddress('stale');
    await register(person, email, { next: '/w/kept' });
    const link = new URL(await linkFor(email, CONFIRM));
    link.searchParams.set('token', 'not-a-token');
    const back = await person.request(link.href);
    expect(back.status).toBe(302);
    const page = await person.request(back.headers.get('location')!);
    expect(page.status).toBe(200);
    const body = await page.text();
    expect(body).toContain('That link has expired or is not valid');
    expect(body).toContain('value="/w/kept"');
  });

  it('sends a signed-in person away from sign-in and sign-up', async () => {
    const person = await signUp('already');
    for (const path of ['/sign-in', '/sign-up']) {
      const away = await person.request(path);
      expect(away.status).toBe(303);
      expect(away.headers.get('location')).toBe('/');
    }
    const other = newAddress('second');
    expect((await register(person, other)).headers.get('location')).toBe('/');
    expect(await accounts(other)).toBe(0);
  });

  it('only ever goes on to a path of this site', async () => {
    const person = await signUp('redirected');
    const outside = ['https://example.com/', '//example.com', '/\\example.com', '/.//example.com', 'javascript:alert(1)'];
    for (const next of outside) {
      const entered = await signIn(visitor(), person.email, PASSWORD, next);
      expect(entered.status, next).toBe(303);
      expect(entered.headers.get('location'), next).toBe('/');
      const already = await person.request(`/sign-in?next=${encodeURIComponent(next)}`);
      expect(already.headers.get('location'), next).toBe('/');
    }
    const inside = await signIn(visitor(), person.email, PASSWORD, '/w/a-place');
    expect(inside.headers.get('location')).toBe('/w/a-place');
  });
});

describe('a forgotten password', () => {
  it('is replaced by way of the email, which ends every session', async () => {
    const first = await signUp('forgetful');
    const second = visitor();
    await signIn(second, first.email);
    expect((await session(second)).user.email).toBe(first.email);

    const person = visitor();
    const asked = await person.form('/forgot-password', { email: first.email });
    expect(asked.status).toBe(200);
    expect(await asked.text()).toContain('Check your email');

    const back = await person.request(await linkFor(first.email, RESET));
    const page = new URL(back.headers.get('location')!, ORIGIN);
    expect(page.pathname).toBe('/reset-password');
    const token = page.searchParams.get('token')!;
    const shown = await person.request(page.pathname + page.search);
    expect(shown.headers.get('cache-control')).toBe('no-store');
    expect(await shown.text()).toContain(`value="${token}"`);

    const short = await person.form('/reset-password', { token, password: 'too-short' });
    expect(short.status).toBe(400);
    expect(await short.text()).toContain('at least 10 characters');
    expect((await session(first)).user.email).toBe(first.email);

    const set = await person.form('/reset-password', { token, password: NEW_PASSWORD });
    expect(set.status).toBe(303);
    expect(set.headers.get('location')).toBe('/sign-in?reset=done');
    expect(await (await person.request('/sign-in?reset=done')).text()).toContain('Your new password is set');

    expect(await session(first)).toBeNull();
    expect(await session(second)).toBeNull();
    expect((await signIn(visitor(), first.email)).status).toBe(401);
    expect((await signIn(visitor(), first.email, NEW_PASSWORD)).status).toBe(303);

    const again = await person.form('/reset-password', { token, password: 'a-third-long-password' });
    expect(again.status).toBe(400);
    expect(await again.text()).toContain('expired or has been used');
    expect((await signIn(visitor(), first.email, NEW_PASSWORD)).status).toBe(303);
  });

  it('gives a known and an unknown address the same answer', async () => {
    const known = await signUp('asked');
    const stranger = newAddress('nobody');
    const ask = async (email: string) => answer(await visitor().form('/forgot-password', { email }), email);
    const one = await ask(known.email);
    expect(one).toEqual(await ask(stranger));
    expect(one.status).toBe(200);
    expect(await mailCount(known.email, RESET)).toBe(1);
    expect(await mailCount(stranger, RESET)).toBe(0);
  });

  it.each(['', '?error=INVALID_TOKEN'])('offers to ask again when the link is no good (%j)', async (search) => {
    const body = await (await visitor().request(`/reset-password${search}`)).text();
    expect(body).toContain('expired or has been used');
    expect(body).toContain('href="/forgot-password"');
    expect(body).not.toContain('type="password"');
  });
});
