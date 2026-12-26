// The built app on a port of its own with an empty test database, and people who sign up
// through it the way anyone does, reading their email in Mailpit. Needs `docker compose up -d`.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const app = fileURLToPath(new URL('..', import.meta.url));
const server = `${app}dist/server`;

export const DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://mail:mail@127.0.0.1:5439/mail_test';
const PORT = Number(process.env.WEB_TEST_PORT ?? 3045);
export const MAILPIT = process.env.TEST_MAILPIT_URL ?? 'http://127.0.0.1:8125';
export const ORIGIN = `http://localhost:${PORT}`;

/** The environment the tested app and its scripts run in. */
export const testEnv = (): NodeJS.ProcessEnv => ({
  ...process.env,
  // Not vitest's own: seeing a test, Better Auth leaves out its check of origins and callbacks.
  NODE_ENV: 'production',
  TEST: '',
  DATABASE_URL,
  ORIGIN,
  PORT: String(PORT),
  HOST: '127.0.0.1',
  BUILDER_DIR: `${app}dist/builder`,
  RENDERER_PORT: String(PORT + 200),
  RENDERER_URL: `http://127.0.0.1:${PORT + 200}`,
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: process.env.TEST_SMTP_PORT ?? '1125',
  SMTP_USER: '',
  SMTP_PASSWORD: '',
  RATE_LIMIT: 'off',
  // Never a developer's own pictures: a folder of the tests, or a bucket named for them.
  IMAGE_DIR: `${app}dist/test-images`,
  S3_ENDPOINT: process.env.TEST_S3_ENDPOINT ?? '',
  S3_BUCKET: process.env.TEST_S3_BUCKET ?? '',
  S3_REGION: process.env.TEST_S3_REGION ?? 'us-east-1',
  S3_PREFIX: process.env.TEST_S3_PREFIX ?? '',
  S3_PUBLIC_URL: '',
  S3_ACCESS_KEY_ID: process.env.TEST_S3_ACCESS_KEY_ID ?? '',
  S3_SECRET_ACCESS_KEY: process.env.TEST_S3_SECRET_ACCESS_KEY ?? '',
});

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    return (await client.query<T>(sql, values)).rows;
  } finally {
    await client.end();
  }
}

/** Empties the test database and brings it up to date. It touches no other database. */
export async function resetDatabase(): Promise<void> {
  const name = new URL(DATABASE_URL).pathname.slice(1);
  // Whatever TEST_DATABASE_URL says: only a database kept for tests is ever emptied.
  if (!name.endsWith('_test') && !/_test_\w+$/.test(name)) throw new Error(`The tests empty their database, and "${name}" is not named for tests.`);
  await query('drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;');
  execFileSync(server, ['migrate'], { cwd: app, env: testEnv(), stdio: 'pipe' });
}

export function buildApp(): void {
  if (process.env.SKIP_BUILD) return;
  execFileSync('pnpm', ['build'], { cwd: app, env: testEnv(), stdio: 'pipe' });
}

export interface Running {
  url: string;
  /** What the app has written to its log. */
  log: () => string;
  stop: () => Promise<void>;
}

/** Starts a program and waits for it to say that it listens. */
async function run(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<{ log: () => string; stop: () => Promise<void> }> {
  let written = '';
  const child: ChildProcess = spawn(command, args, { cwd: app, env, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const stream of [child.stdout, child.stderr]) stream!.on('data', (chunk: Buffer) => (written += chunk.toString('utf8')));
  const stopped = new Promise<void>((resolve) => child.once('exit', () => resolve()));
  const stop = async () => {
    child.kill();
    await stopped;
  };
  for (let tries = 0; tries < 100; tries++) {
    if (child.exitCode !== null) throw new Error(`The app stopped: ${written}`);
    if (/listening on/i.test(written)) return { log: () => written, stop };
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await stop();
  throw new Error(`The app did not start: ${written}`);
}

/**
 * The server and its renderer. A second app, for a test that needs other settings, takes
 * a port of its own.
 */
export async function startApp({ port = PORT, env = {} as Record<string, string> } = {}): Promise<Running> {
  const settings = {
    ...testEnv(),
    PORT: String(port),
    ORIGIN: `http://localhost:${port}`,
    RENDERER_PORT: String(port + 200),
    RENDERER_URL: `http://127.0.0.1:${port + 200}`,
    ...env,
  };
  const renderer = await run(process.execPath, [`${app}dist/renderer/main.js`], settings);
  const running = await run(server, [], settings).catch(async (problem: unknown) => {
    await renderer.stop();
    throw problem;
  });
  return {
    url: settings.ORIGIN,
    log: () => renderer.log() + running.log(),
    stop: async () => {
      await running.stop();
      await renderer.stop();
    },
  };
}

/** The first link of the newest email to this address whose subject matches. */
export async function linkFor(address: string, subject: RegExp): Promise<string> {
  for (let tries = 0; tries < 100; tries++) {
    const found = (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)).json()) as {
      messages: { ID: string; Subject: string }[];
    };
    const message = found.messages.find((m) => subject.test(m.Subject));
    if (message) {
      const { Text } = (await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()) as { Text: string };
      const link = /https?:\/\/\S+/.exec(Text)?.[0];
      if (link) return link;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`No email to ${address} matching ${subject}. Is Mailpit running?`);
}

export const newAddress = (name: string) => `${name}-${randomBytes(6).toString('hex')}@example.com`;
export const PASSWORD = 'correct-horse-battery';

/** A browser, as far as cookies go. Redirects are not followed, so that they can be checked. */
export function visitor() {
  const jar = new Map<string, string>();
  const request = async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (jar.size) headers.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const response = await fetch(new URL(path, ORIGIN), { redirect: 'manual', ...init, headers });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const at = pair!.indexOf('=');
      const [name, value] = [pair!.slice(0, at), pair!.slice(at + 1)];
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
    return response;
  };
  return {
    request,
    jar,
    /** A JSON request from a page of the app. */
    json: (method: string, path: string, body?: unknown) =>
      request(path, {
        method,
        headers: { origin: ORIGIN, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    /** A form sent from a page of the app. */
    form: (path: string, fields: Record<string, string>) =>
      request(path, {
        method: 'POST',
        headers: { origin: ORIGIN, accept: 'text/html', 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields).toString(),
      }),
  };
}
export type Visitor = ReturnType<typeof visitor>;

/** How many emails with this subject an address has had, once any on their way have arrived. */
export async function mailCount(address: string, subject: RegExp): Promise<number> {
  await new Promise((resolve) => setTimeout(resolve, 800));
  const found = (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)).json()) as {
    messages: { Subject: string }[];
  };
  return found.messages.filter((m) => subject.test(m.Subject)).length;
}

/** Opens the newest confirmation link of an address and chooses a password on the page it leads to. */
export async function confirm(person: Visitor, email: string, password = PASSWORD): Promise<Response> {
  const page = new URL(await linkFor(email, /Confirm your email/));
  return person.form(page.pathname + page.search, { token: page.searchParams.get('token')!, password });
}

/** Asks for an account, as the sign-up form does. */
export const register = (person: Visitor, email: string, fields: Record<string, string> = {}) =>
  person.form('/sign-up', { name: 'A person', email, ...fields });

/** Signs a new person up, confirms their address and leaves them signed in. */
export async function signUp(name = 'person'): Promise<Visitor & { email: string; id: string }> {
  const email = newAddress(name);
  const person = visitor();
  const made = await register(person, email, { name });
  if (!made.ok) throw new Error(`Sign-up answered ${made.status}: ${await made.text()}`);
  const confirmed = await confirm(person, email);
  if (confirmed.status !== 303) throw new Error(`Choosing a password answered ${confirmed.status}`);
  const [row] = await query<{ id: string }>('select id from "user" where email = $1', [email]);
  return { ...person, email, id: row!.id };
}
