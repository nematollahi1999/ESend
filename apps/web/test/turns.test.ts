// The renderer draws everyone's emails on one thread. One account has one question there
// at a time, so that it cannot fill the queue in front of the others. The app here is one
// of its own, asking a renderer that this test stands in for and answers when it likes.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { STARTERS } from '@mail/blocks/design/model';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { ORIGIN, signUp, startApp, type Running } from './harness.ts';

const port = Number(new URL(ORIGIN).port) + 100;

interface Question {
  path: string;
  workspaceName?: string;
  answer: () => void;
}
let waiting: Question[] = [];
let stand: Server;
let app: Running;

type Person = Awaited<ReturnType<typeof signUp>>;
let one: Person;
let two: Person;
let ones: string;
let twos: string;

const { design, sample } = STARTERS.blank;
const answers: Record<string, unknown> = {
  '/render': { html: '', text: '', subject: '', preview: '', size: 0, problems: [], diagnostics: [], images: [] },
  '/check': { name: '', title: 'x', subject: 'x', design },
};

beforeAll(async () => {
  stand = createServer((request, response) => {
    const parts: Buffer[] = [];
    request.on('data', (part: Buffer) => parts.push(part));
    request.on('end', () => {
      const { workspaceName } = JSON.parse(Buffer.concat(parts).toString('utf8')) as { workspaceName?: string };
      waiting.push({
        path: request.url!,
        workspaceName,
        answer: () => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answers[request.url!])),
      });
    });
  });
  await new Promise<void>((resolve) => stand.listen(0, '127.0.0.1', resolve));
  app = await startApp({ port, env: { RENDERER_URL: `http://127.0.0.1:${(stand.address() as AddressInfo).port}` } });
  one = await signUp('turns-one');
  two = await signUp('turns-two');
  ones = await makeWorkspace(one, { name: 'One' });
  twos = await makeWorkspace(two, { name: 'Two' });
});
afterAll(async () => {
  await app.stop();
  stand.closeAllConnections();
  stand.close();
});
beforeEach(() => {
  waiting = [];
});

const send = (who: Person, method: string, path: string, workspace: string, signal?: AbortSignal) =>
  fetch(`${app.url}${path}?workspace=${workspace}`, {
    method,
    signal,
    headers: { origin: app.url, cookie: `session=${who.jar.get('session')}`, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'draft', design, sample }),
  });
const draw = (who: Person, workspace: string, signal?: AbortSignal) => send(who, 'POST', '/api/render', workspace, signal);
const pause = (ms = 500) => new Promise((resolve) => setTimeout(resolve, ms));
/** Answers whatever arrives until all of these are over. */
async function answerAll<T>(requests: Promise<T>[]): Promise<T[]> {
  const state = { over: false };
  const all = Promise.all(requests);
  const ended = () => (state.over = true);
  void all.then(ended, ended);
  while (!state.over) {
    for (const question of waiting.splice(0)) question.answer();
    await pause(20);
  }
  return all;
}

describe('what one account asks of the renderer', () => {
  it('is one question at a time, with a few more waiting and no others', async () => {
    const requests = Array.from({ length: 20 }, () => draw(one, ones));
    await pause(1000);
    expect(waiting).toHaveLength(1);
    const statuses = (await answerAll(requests)).map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(8);
    expect(statuses.filter((s) => s === 429)).toHaveLength(12);
  });

  it('does not make another account wait for the turn', async () => {
    const mine = [draw(one, ones), draw(one, ones)];
    await pause();
    const theirs = draw(two, twos);
    await pause();
    expect(waiting.map((q) => q.workspaceName).toSorted()).toEqual(['One', 'Two']);
    expect((await answerAll([...mine, theirs])).map((r) => r.status)).toEqual([200, 200, 200]);
  });

  // The renderer cannot be told to stop, so giving up must not make room for more.
  it('keeps the turn of a question whose asker has left, until it is answered', async () => {
    const leaving = new AbortController();
    const left = draw(one, ones, leaving.signal).catch(() => 'left');
    await pause();
    leaving.abort();
    expect(await left).toBe('left');
    const next = draw(one, ones);
    const saved = send(one, 'PUT', '/api/designs/none', ones);
    await pause();
    expect(waiting.map((q) => q.path)).toEqual(['/render']);
    const [drawn, save] = await answerAll([next, saved]);
    expect([drawn!.status, save!.status]).toEqual([200, 404]);
  });
});
