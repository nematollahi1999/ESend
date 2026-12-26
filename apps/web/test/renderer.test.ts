// The renderer has no sign-in, so nothing but the server and this computer's own programs
// may reach it. A web page open here can send to it only under a name of its own, one that
// it has pointed at this computer, so no other name is answered.
import { request } from 'node:http';
import { describe, expect, it } from 'vitest';
import { testEnv } from './harness.ts';

const port = Number(testEnv().RENDERER_PORT);

const ask = (host: string, headers: Record<string, string> = {}) =>
  new Promise<number>((resolve, reject) => {
    const sent = request(
      { host: '127.0.0.1', port, path: '/starters', method: 'POST', headers: { host, 'content-type': 'application/json', ...headers } },
      (response) => {
        response.resume();
        resolve(response.statusCode!);
      },
    );
    sent.on('error', reject);
    sent.end('{}');
  });

describe('the renderer', () => {
  it('answers under this computer’s own names', async () => {
    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`]) expect(await ask(host), host).toBe(200);
  });

  it('answers no other name, such as one that a web page has pointed here', async () => {
    for (const host of ['evil.example', `evil.example:${port}`, `127.0.0.1.evil.example:${port}`]) {
      expect(await ask(host), host).toBe(404);
    }
  });
});
