// The start script, which runs the server and the renderer side by side. Linux only: it
// reads /proc to find the two programs, so that no other one is ever stopped.
import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { ORIGIN, testEnv } from './harness.ts';

const app = fileURLToPath(new URL('..', import.meta.url));
const port = Number(new URL(ORIGIN).port) + 130;
const rendererPort = port + 200;

let started: ChildProcess | undefined;

async function start() {
  let written = '';
  const child = spawn(process.execPath, ['scripts/start.ts'], {
    cwd: app,
    env: { ...testEnv(), PORT: String(port), ORIGIN: `http://localhost:${port}`, RENDERER_PORT: String(rendererPort) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  started = child;
  for (const stream of [child.stdout, child.stderr]) stream!.on('data', (chunk: Buffer) => (written += chunk.toString('utf8')));
  await until(() => written.includes(`Listening on http://127.0.0.1:${port}`) && written.includes('Renderer listening'), () => written);
  return { child, log: () => written };
}

async function until(done: () => boolean | Promise<boolean>, else_: () => string = () => ''): Promise<void> {
  for (let tries = 0; tries < 200; tries++) {
    if (await done()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`It did not happen. ${else_()}`);
}

/** The program the script started whose command holds these words. */
function childOf(script: ChildProcess, words: string): number | undefined {
  const children = readFileSync(`/proc/${script.pid}/task/${script.pid}/children`, 'utf8').split(' ').filter(Boolean).map(Number);
  return children.find((pid) => readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(words));
}

const alive = (pid: number) => {
  try {
    return !readFileSync(`/proc/${pid}/stat`, 'utf8').includes(') Z ');
  } catch {
    return false;
  }
};

const draws = () =>
  fetch(`http://127.0.0.1:${rendererPort}/starters`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    .then((response) => response.ok)
    .catch(() => false);
const serves = () =>
  fetch(`http://127.0.0.1:${port}/sign-in`)
    .then((response) => response.ok)
    .catch(() => false);

const ended = (child: ChildProcess) =>
  child.exitCode !== null || child.signalCode !== null ? Promise.resolve() : new Promise((resolve) => child.once('exit', resolve));

afterEach(async () => {
  if (!started) return;
  started.kill();
  await ended(started);
});

describe('the start script', () => {
  it('starts the renderer again when it stops, and keeps the server answering meanwhile', async () => {
    const { child, log } = await start();
    for (const round of [1, 2]) {
      const renderer = childOf(child, 'renderer/main.js')!;
      process.kill(renderer, 'SIGKILL');
      await until(() => !alive(renderer));
      expect(await serves(), `the server, after the renderer stopped ${round} times`).toBe(true);
      await until(draws, log);
      expect(childOf(child, 'renderer/main.js')).not.toBe(renderer);
    }
    expect(child.exitCode).toBeNull();
  });

  it('stops the renderer too when the server stops', async () => {
    const { child } = await start();
    const renderer = childOf(child, 'renderer/main.js')!;
    process.kill(childOf(child, 'dist/server')!, 'SIGKILL');
    await ended(child);
    await until(() => !alive(renderer));
    expect(child.exitCode).not.toBe(0);
  });

  it('stops both when it is asked to stop, and starts neither again', async () => {
    const { child } = await start();
    const running = [childOf(child, 'renderer/main.js')!, childOf(child, 'dist/server')!];
    child.kill('SIGTERM');
    await ended(child);
    await until(() => running.every((pid) => !alive(pid)));
    expect(child.exitCode).toBe(0);
    expect(await draws()).toBe(false);
  });
});
