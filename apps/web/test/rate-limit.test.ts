// The limit on tries, which the other tests run without: an app of its own with it on.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { STARTERS } from '@mail/blocks/design/model';
import { makeWorkspace } from './builder-workspace.ts';
import { linkFor, newAddress, ORIGIN, PASSWORD, signUp, startApp, type Running } from './harness.ts';
import { call, makeKey, open, publish, shop } from './publishing-helpers.ts';

const port = Number(new URL(ORIGIN).port) + 100;
let app: Running;

beforeAll(async () => {
  app = await startApp({ port, env: { RATE_LIMIT: 'on' } });
});
afterAll(() => app.stop());

describe('the limit on tries', () => {
  it('counts by the address the request came from, whatever the request says it is', async () => {
    const statuses: number[] = [];
    for (let n = 1; n <= 5; n++) {
      const response = await fetch(`${app.url}/sign-in`, {
        method: 'POST',
        headers: {
          origin: app.url,
          'content-type': 'application/x-www-form-urlencoded',
          'x-forwarded-for': `203.0.113.${n}`,
          'x-client-address': `203.0.113.${n}`,
        },
        body: new URLSearchParams({ email: newAddress('guess'), password: 'a-guess-at-a-password' }).toString(),
      });
      statuses.push(response.status);
    }
    expect(statuses).toEqual([401, 401, 401, 429, 429]);
  });
});

// Guesses at one account's password can come from any number of addresses.
describe('the limit on guesses at one account', () => {
  let behind: Running;
  beforeAll(async () => {
    // Behind a proxy, so that each try here can come from an address of its own.
    behind = await startApp({ port: port + 40, env: { RATE_LIMIT: 'on', TRUSTED_PROXY_HEADER: 'X-Forwarded-For' } });
  });
  afterAll(() => behind.stop());

  let from = 0;
  const post = (path: string, fields: Record<string, string>) =>
    fetch(behind.url + path, {
      method: 'POST',
      redirect: 'manual',
      headers: { origin: behind.url, 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': `198.51.100.${++from}` },
      body: new URLSearchParams(fields).toString(),
    });
  const signIn = async (email: string, password: string) => {
    const response = await post('/sign-in', { email, password });
    return { status: response.status, page: (await response.text()).replaceAll(email, '…') };
  };
  const guess = async (email: string, times: number) => {
    const statuses: number[] = [];
    for (let n = 0; n < times; n++) statuses.push((await signIn(email, 'a-guess-at-a-password')).status);
    return statuses;
  };
  const wrong = (times: number) => Array<number>(times).fill(401);

  it('stops after ten, from wherever they come, and also for the right password', async () => {
    const person = await signUp('guessed-at');
    expect(await guess(person.email, 10)).toEqual(wrong(10));
    const refused = await signIn(person.email, 'a-guess-at-a-password');
    expect(refused.status).toBe(429);
    expect(refused.page).toContain('15 minutes');
    expect((await signIn(person.email, PASSWORD)).status).toBe(429);
    // Written another way, it is the same account.
    expect((await signIn(` ${person.email.toUpperCase()} `, PASSWORD)).status).toBe(429);

    // An address with no account is answered the same, so this tells nobody who has one.
    const nobody = newAddress('nobody');
    expect(await guess(nobody, 10)).toEqual(wrong(10));
    const same = await signIn(nobody, 'a-guess-at-a-password');
    expect([same.status, same.page]).toEqual([429, refused.page]);
  });

  it('starts over for someone who signs in', async () => {
    const person = await signUp('mistypes');
    expect(await guess(person.email, 9)).toEqual(wrong(9));
    expect((await signIn(person.email, PASSWORD)).status).toBe(303);
    expect(await guess(person.email, 9)).toEqual(wrong(9));
    expect((await signIn(person.email, PASSWORD)).status).toBe(303);
  });

  it('starts over for the owner of the mailbox, who sets a new password', async () => {
    const person = await signUp('locked-out');
    await guess(person.email, 10);
    expect((await signIn(person.email, PASSWORD)).status).toBe(429);
    expect((await post('/forgot-password', { email: person.email })).status).toBe(200);
    const link = new URL(await linkFor(person.email, /password/i));
    const chosen = await post(link.pathname + link.search, { token: link.searchParams.get('token')!, password: 'another-long-password' });
    expect(chosen.status).toBe(303);
    expect((await signIn(person.email, 'another-long-password')).status).toBe(303);
  });
});

describe('the limit on test emails', () => {
  it('lets an account send ten in a while, and then asks it to wait', async () => {
    const person = await signUp('sends-many');
    const workspace = await makeWorkspace(person);
    const send = () =>
      person.request(`${app.url}/api/send-test?workspace=${workspace}`, {
        method: 'POST',
        headers: { origin: app.url, 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'hello', design: STARTERS.blank.design, sample: STARTERS.blank.sample }),
      });
    const statuses: number[] = [];
    for (let n = 1; n <= 11; n++) statuses.push((await send()).status);
    expect(statuses).toEqual([...Array<number>(10).fill(200), 429]);
  });
});

describe('the limit on a key', () => {
  it('lets one key make 600 requests in a minute, and then says when to come back', async () => {
    const { person, workspace } = await shop('busy-app');
    const key = await makeKey(person, workspace);
    const other = await makeKey(person, workspace, 'Another');
    const { sample } = await open(person, workspace);
    await publish(person, workspace);
    const send = (given: string) => call(given, 'templates/receipt/render', { data: sample }, { url: app.url });

    const statuses: number[] = [];
    for (let sent = 0; sent < 600; sent += 20) statuses.push(...(await Promise.all(Array.from({ length: 20 }, async () => (await send(key)).status))));
    expect(statuses.filter((status) => status === 200).length).toBe(600);
    const refused = await send(key);
    expect([refused.status, refused.headers.get('retry-after')]).toEqual([429, '60']);
    // The count is the key's own.
    expect((await send(other)).status).toBe(200);
  }, 120_000);
});
