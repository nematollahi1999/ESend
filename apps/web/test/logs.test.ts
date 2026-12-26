// The application log holds no address, password, token or anything of a template, also
// when something goes wrong. The app here is one of its own, with a mail server that is
// not there.
import { STARTERS } from '@mail/blocks/design/model';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { newAddress, ORIGIN, PASSWORD, signUp, startApp, type Running } from './harness.ts';

const port = Number(new URL(ORIGIN).port) + 100;
let app: Running;

beforeAll(async () => {
  app = await startApp({ port, env: { SMTP_PORT: '1' } });
});
afterAll(() => app.stop());

const form = (path: string, fields: Record<string, string>) =>
  fetch(app.url + path, { method: 'POST', headers: { origin: app.url }, body: new URLSearchParams(fields), redirect: 'manual' });

describe('the application log', () => {
  it('says that something failed, and nothing of who or what it was about', async () => {
    const person = await signUp('logged');
    const workspace = await makeWorkspace(person, { name: 'Private-Name' });
    const address = newAddress('unsent');
    const token = 'private-token-of-a-link';
    await form('/sign-up', { name: 'Private-Person', email: address });
    await form('/sign-in', { email: person.email, password: 'private-wrong-password' });
    await form('/reset-password', { token, password: PASSWORD });

    // A question that the renderer fails on: a name that cannot be read as words.
    const design = { ...STARTERS.blank.design, title: 'Private-Title', subject: [{ text: 'Private-Subject' }] };
    const failed = await fetch(`${app.url}/api/render?workspace=${workspace}`, {
      method: 'POST',
      headers: { origin: app.url, cookie: `session=${person.jar.get('session')}`, 'content-type': 'application/json' },
      body: JSON.stringify({ name: { toString: 'Private-Draft' }, design, sample: { customer: { firstName: 'Private-Sample' } } }),
    });
    expect(failed.status).toBe(503);

    for (let tries = 0; tries < 100 && !app.log().includes('sending an email'); tries++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const log = app.log();
    expect(log).toContain('sending an email');
    expect(log).toContain('asking the renderer');
    expect(log).toContain('renderer: TypeError');
    for (const secret of [address, person.email, '@example.com', token, person.jar.get('session')!, PASSWORD, 'private-wrong', workspace]) {
      expect(log, secret).not.toContain(secret);
    }
    expect(log).not.toMatch(/Private-/i);
  });
});
