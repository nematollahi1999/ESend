// Starts the app as built by `pnpm build`: brings the database up to date, then runs the
// renderer and the server together. A renderer that stops is started again, and the server
// goes on answering meanwhile. When the server stops, everything stops.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('..', import.meta.url));
const port = process.env.RENDERER_PORT || '3041';
const env: NodeJS.ProcessEnv = {
  ...process.env,
  RENDERER_PORT: port,
  RENDERER_URL: `http://127.0.0.1:${port}`,
  BUILDER_DIR: `${app}dist/builder`,
  // A folder that is not written out in full is meant beside the server's .env.
  IMAGE_DIR: resolve(app, '../server', process.env.IMAGE_DIR || 'data/images'),
};

try {
  execFileSync(`${app}dist/server`, ['migrate'], { env, stdio: 'inherit' });
} catch {
  // What went wrong has been said.
  process.exit(1);
}

// The renderer holds no secrets, so it is not handed the server's.
const rendererEnv = Object.fromEntries(['PATH', 'NODE_ENV', 'TZ', 'RENDERER_PORT'].flatMap((name) => (env[name] === undefined ? [] : [[name, env[name]]])));

/** The wait before starting the renderer again: longer each time it soon stops once more. */
const FIRST_WAIT = 500;
const LONGEST_WAIT = 30_000;
/** A renderer that lasted this long had started well, so the next wait is short again. */
const SETTLED = 60_000;

let stopping = false;
let wait = FIRST_WAIT;
let again: NodeJS.Timeout | undefined;
let renderer: ChildProcess;

const server = spawn(`${app}dist/server`, { env, stdio: 'inherit' });

function startRenderer(): void {
  const since = Date.now();
  renderer = spawn(process.execPath, [`${app}dist/renderer/main.js`], { env: rendererEnv, stdio: 'inherit' });
  renderer.on('exit', (code, signal) => {
    if (stopping) return;
    if (Date.now() - since >= SETTLED) wait = FIRST_WAIT;
    console.error(`The renderer stopped (${signal ?? code}). Starting it again in ${wait / 1000} s.`);
    again = setTimeout(startRenderer, wait);
    wait = Math.min(wait * 2, LONGEST_WAIT);
  });
}
startRenderer();

function stop(): void {
  stopping = true;
  clearTimeout(again);
  renderer.kill();
  server.kill();
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, stop);
server.on('exit', (code) => {
  // Stopped by anything but us, such as for want of memory, is a failure.
  if (!stopping) process.exitCode = code || 1;
  stop();
});
