// The limit on tries, which the other tests run without: an app of its own with it on.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { STARTERS } from '@mail/blocks/design/model';
import { makeWorkspace } from './builder-workspace.ts';
import { newAddress, ORIGIN, signUp, startApp, type Running } from './harness.ts';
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
