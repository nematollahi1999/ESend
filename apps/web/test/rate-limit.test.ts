// The limit on tries, which the other tests run without: an app of its own with it on.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newAddress, ORIGIN, startApp, type Running } from './harness.ts';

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
