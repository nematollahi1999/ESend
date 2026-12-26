// Starts the app as built by `pnpm build`: brings the database up to date, then runs the
// renderer and the server together, and stops both when either stops.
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

const running: ChildProcess[] = [
  spawn(process.execPath, [`${app}dist/renderer/main.js`], { env: rendererEnv, stdio: 'inherit' }),
  spawn(`${app}dist/server`, { env, stdio: 'inherit' }),
];
const stop = () => running.forEach((child) => child.kill());
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, stop);
for (const child of running) {
  child.on('exit', (code) => {
    process.exitCode ||= code ?? 0;
    stop();
  });
}
