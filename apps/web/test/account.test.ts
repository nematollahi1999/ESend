// The account screens, through their forms: what a browser without JavaScript does.
import { describe, expect, it } from 'vitest';
import { confirm, linkFor, mailCount, newAddress, ORIGIN, PASSWORD, query, register, signUp, visitor, type Visitor } from './harness.ts';

const NEW_PASSWORD = 'another-long-password';
const CONFIRM = /Confirm your email/;
const RESET = /Set a new password/;

const session = async (person: Visitor) => (await person.request('/api/session')).json();
const signIn = (person: Visitor, email: string, password = PASSWORD, next?: string) =>
  person.form('/sign-in', { email, password, ...(next === undefined ? {} : { next }) });
const accounts = async (email: string) => (await query('select id from "user" where email = $1', [email])).length;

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
  it('asks to check the email, and the link lets them choose a password, which signs them in', async () => {
    const person = visitor();
    const email = newAddress('new');
    const made = await register(person, email);
    expect(made.status).toBe(200);
    expect(await made.text()).toContain('Check your email');
    expect(await session(person)).toBeNull();

    const page = await person.request(await linkFor(email, CONFIRM));
    expect(await page.text()).toContain('Choose your password');
    const chosen = await confirm(person, email);
    expect(chosen.status).toBe(303);
    expect(chosen.headers.get('location')).toBe('/');
    expect((await session(person)).user).toMatchObject({ email, emailVerified: true, name: 'A person' });
    expect((await signIn(visitor(), email)).status).toBe(303);
  });

  it('goes on to the page that was asked for, once confirmed', async () => {
    const person = visitor();
    const email = newAddress('onward');
    await register(person, email, { next: '/w/some-place?tab=members' });
    expect((await confirm(person, email)).headers.get('location')).toBe('/w/some-place?tab=members');
  });

  it.each([
    ['too-short', 'at least 10 characters'],
    ['p'.repeat(129), 'at most 128 characters'],
  ])('refuses a password of the wrong length (%#), and confirms nothing', async (password, message) => {
    const email = newAddress('length');
    await register(visitor(), email);
    const refused = await confirm(visitor(), email, password);
    expect(refused.status).toBe(400);
    const body = await refused.text();
    expect(body).toContain(message);
    expect(body).not.toContain(password);
    expect(await query('select 1 from "user" where email = $1 and email_verified', [email])).toHaveLength(0);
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

  it('tells nobody whether an address has an account, even who signs it up and tries to sign in', async () => {
    const taken = await signUp('probed');
    const fresh = newAddress('fresh');
    const probe = async (email: string) => {
      await register(visitor(), email, { password: PASSWORD + '-probe' });
      return answer(await signIn(visitor(), email, PASSWORD + '-probe'), email);
    };
    const known = await probe(taken.email);
    expect(known).toEqual(await probe(fresh));
    expect(known.status).toBe(401);
  });

  it.each([
    ['no name', { name: '   ' }, 'Enter your name'],
    ['a very long name', { name: 'n'.repeat(101) }, 'at most 100 characters'],
    ['no address', { email: 'not-an-address' }, 'Enter an email address'],
  ])('refuses %s, says why and keeps what was typed', async (_what, fields, message) => {
    const email = newAddress('refused');
    const refused = await register(visitor(), email, fields);
    expect(refused.status).toBe(400);
    const body = await refused.text();
    expect(body).toContain(message);
    if (!('email' in fields)) expect(body).toContain(email);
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

  it('sends the confirmation again to who asks for a link, and answers the same for any address', async () => {
    const waiting = await unconfirmed();
    const done = await signUp('done');
    const stranger = newAddress('nobody');
    const ask = async (email: string) => answer(await visitor().form('/forgot-password', { email }), email);
    const answers = [await ask(waiting), await ask(done.email), await ask(stranger)];
    expect(answers[0]).toEqual(answers[1]);
    expect(answers[0]).toEqual(answers[2]);
    expect(answers[0]!.status).toBe(200);
    expect(await mailCount(waiting, CONFIRM)).toBe(2);
    expect(await mailCount(done.email, CONFIRM)).toBe(1);
    expect(await mailCount(stranger, CONFIRM)).toBe(0);
    expect(await mailCount(stranger, RESET)).toBe(0);
  });

  it('says so when a confirmation link is not valid', async () => {
    const person = visitor();
    const email = newAddress('stale');
    await register(person, email);
    const link = new URL(await linkFor(email, CONFIRM));
    link.searchParams.set('token', 'not-a-token');
    const page = await person.request(link.href);
    expect(page.status).toBe(200);
    const body = await page.text();
    expect(body).toContain('expired or has been used');
    expect(body).toContain('href="/forgot-password"');
    expect(body).not.toContain('type="password"');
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

    const page = new URL(await linkFor(first.email, RESET));
    expect([page.origin, page.pathname]).toEqual([ORIGIN, '/reset-password']);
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

  it.each(['', '?token=not-a-token'])('offers to ask again when the link is no good (%j)', async (search) => {
    const body = await (await visitor().request(`/reset-password${search}`)).text();
    expect(body).toContain('expired or has been used');
    expect(body).toContain('href="/forgot-password"');
    expect(body).not.toContain('type="password"');
  });
});

describe('a link to choose a password that someone has altered', () => {
  it.each(['https://example.com/', '//example.com', '/.//example.com', '/..//example.com', '/%2e//example.com'])(
    'never sends the person off the site, to %s',
    async (next) => {
      const email = newAddress('altered');
      await register(visitor(), email);
      const link = new URL(await linkFor(email, CONFIRM));
      link.searchParams.set('next', next);
      const person = visitor();
      const chosen = await person.form(link.pathname + link.search, { token: link.searchParams.get('token')!, password: PASSWORD });
      expect([chosen.status, chosen.headers.get('location')]).toEqual([303, '/']);
    },
  );
});

describe('the links that are sent to one address', () => {
  // Anyone can ask for them, for any address: without a limit for each, a stranger can
  // fill someone's mailbox. A link lasts an hour, so who asked five has some that work.
  it('are five an hour, however they are asked for, with the same answer after that', async () => {
    const email = newAddress('flooded');
    const first = await answer(await register(visitor(), email), email);
    for (let n = 0; n < 4; n++) expect((await register(visitor(), email)).status).toBe(200);
    expect(await answer(await register(visitor(), email), email)).toEqual(first);
    for (let n = 0; n < 4; n++) expect((await visitor().form('/forgot-password', { email })).status).toBe(200);
    expect(await mailCount(email, CONFIRM)).toBe(5);
    expect(await query('select 1 from email_token t join "user" u on u.id = t.user_id where u.email = $1', [email])).toHaveLength(5);

    // The newest that arrived is still good.
    expect((await confirm(visitor(), email)).status).toBe(303);
  });
});

describe('how long an answer about an address takes', () => {
  // With an account and without, the server has different work to do, a few milliseconds
  // apart, which can be measured. So neither is answered before a time well past both.
  it('is no sooner than the same floor, whether or not there is an account', async () => {
    const known = await signUp('timed');
    for (const [path, email] of [
      ['/forgot-password', known.email],
      ['/forgot-password', newAddress('nobody')],
      ['/sign-up', known.email],
      ['/sign-up', newAddress('fresh')],
    ] as const) {
      const start = performance.now();
      expect((await visitor().form(path, { name: 'A person', email })).status).toBe(200);
      expect(performance.now() - start, `${path} ${email}`).toBeGreaterThanOrEqual(145);
    }
  });
});
