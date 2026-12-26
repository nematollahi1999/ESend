// The local server side of the visual builder. It only ever writes design.json and
// sample.json, inside one template folder, and only for a page it served itself.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { checkDesign, parseDesign, STARTERS, upgradeDesign, type StarterName } from '@mail/blocks/design/model';
import { bundle, type Bundle } from '@mail/builder/bundle';
import { compile, defaultDesignSystem, fill } from '@mail/core';
import { type Loader } from '@mail/core/loader';
import { writeExport, TARGETS } from './commands/export.ts';
import { isVisual, openWorkspace, ownFolder, templatesOf, workspaceIds, type App, type Entry, type Options } from './project.ts';

const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
const BODY_LIMIT = 1_000_000;

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Email builder</title>
<link rel="stylesheet" href="/app.css">
</head>
<body>
<div id="app"></div>
<script type="module" src="/app.js"></script>
</body>
</html>`;

// The email preview is a frame inside this page, so it lives under the same rules.
const PAGE_RULES = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data:",
  "connect-src 'self'",
  "frame-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

class Refused extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function send(response: ServerResponse, status: number, type: string, content: string, headers = {}) {
  response.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...headers,
  });
  response.end(content);
}
const json = (response: ServerResponse, status: number, value: unknown) =>
  send(response, status, 'application/json; charset=utf-8', JSON.stringify(value));

/**
 * The body of a request that changes something. The browser says which page is
 * asking, so another website open in the same browser is turned away.
 */
async function body(request: IncomingMessage): Promise<Record<string, unknown>> {
  if (request.headers.origin !== `http://${request.headers.host}`) throw new Refused(403, 'This request came from another page.');
  if (!request.headers['content-type']?.startsWith('application/json')) throw new Refused(415, 'Send JSON.');
  const chunks: Buffer[] = [];
  let size = 0;
  // Read to the end even when it is too much, so that the answer can be delivered.
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size <= BODY_LIMIT) chunks.push(chunk);
  }
  if (size > BODY_LIMIT) throw new Refused(413, 'That is too large.');
  let value: unknown;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Refused(400, 'The request is not valid JSON.');
  }
  if (typeof value !== 'object' || value === null) throw new Refused(400, 'Send a JSON object.');
  return value as Record<string, unknown>;
}

/** Written beside the file and then renamed, so that a crash leaves the old one whole. */
function save(path: string, value: unknown) {
  writeFileSync(`${path}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(`${path}.tmp`, path);
}

function parsed(design: unknown) {
  try {
    return parseDesign(design);
  } catch (problem) {
    throw new Refused(400, (problem as Error).message);
  }
}

function object(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Refused(400, `"${name}" must be an object.`);
  return value as Record<string, unknown>;
}

export function builderApi(loader: Loader, options: Options) {
  let page: Promise<Bundle> | undefined;
  const built = () => (page ??= bundle().catch((problem) => ((page = undefined), Promise.reject(problem as Error))));

  /** The workspace a request is about. Without one it is the first. */
  async function workspaceOf(url: URL): Promise<App> {
    const ids = workspaceIds(options);
    const id = url.searchParams.get('workspace') ?? ids[0];
    if (id === undefined) throw new Refused(404, 'There are no workspaces. Add workspaces/<name>/workspace.ts.');
    if (!ids.includes(id)) throw new Refused(404, 'There is no such workspace.');
    return openWorkspace(loader, options, id);
  }

  const find = (app: App, name: string): Entry => {
    const entry = templatesOf(options, app).find((e) => e.name === name);
    if (!entry) throw new Refused(404, 'There is no such template.');
    return entry;
  };
  const visual = (app: App, name: string) => {
    const { folder } = find(app, name);
    if (!isVisual(folder)) throw new Refused(404, 'That template is written in code.');
    return folder;
  };

  /** What the dashboard shows of a template. One that cannot be read is still listed. */
  async function summary({ name, folder, shared }: Entry) {
    const drawn = isVisual(folder);
    const changed = readdirSync(folder).map((file) => statSync(join(folder, file)).mtimeMs);
    let subject: string | null = null;
    try {
      if (drawn) {
        const design = parseDesign(JSON.parse(readFileSync(join(folder, 'design.json'), 'utf8')));
        subject = design.subject.map((p) => ('text' in p ? p.text : `{${p.field}}`)).join('');
      } else {
        const meta = (await loader.module(join(folder, 'meta.ts'))) as { subject: string };
        subject = meta.subject.replace(/\[\[v:([\w.]+)\]\]/g, '{$1}');
      }
    } catch {
      // Opening the template says what is wrong with it.
    }
    return { name, visual: drawn, shared, subject, updated: new Date(Math.max(...changed)).toISOString() };
  }

  /** A blank email first, then the workspace's own starting points, then the rest. */
  const startersOf = (app: App) => {
    const { blank, ...rest } = STARTERS;
    return { blank, ...rest, ...app.settings.starters };
  };
  const listStarters = (app: App) => {
    const own = Object.keys(app.settings.starters);
    const all = startersOf(app) as Record<string, { label: string; about?: string; design: object; sample: object }>;
    const ids = [...new Set(['blank', ...own, ...Object.keys(STARTERS)])];
    return ids.map((id) => ({ id, ...all[id]! }));
  };

  /** A workspace whose file has a mistake is still listed, under its folder's name. */
  const listWorkspaces = () =>
    Promise.all(
      workspaceIds(options).map(async (id) => ({
        id,
        name: await openWorkspace(loader, options, id).then((app) => app.name, () => id),
      })),
    );

  function create(app: App, { name, starter }: Record<string, unknown>) {
    if (typeof name !== 'string' || !NAME.test(name)) {
      throw new Refused(400, 'Use lower-case letters, digits and hyphens for the name, such as order-shipped.');
    }
    const starters = startersOf(app);
    if (typeof starter !== 'string' || !Object.hasOwn(starters, starter)) throw new Refused(400, 'Choose a starting point.');
    const { design, sample } = starters[starter as StarterName];
    const checked = parsed(design);
    const taken = () => new Refused(409, `A template called ${name} already exists.`);
    if (templatesOf(options, app).some((e) => e.name === name)) throw taken();
    const folder = join(ownFolder(options, app.id), name);
    mkdirSync(ownFolder(options, app.id), { recursive: true });
    try {
      mkdirSync(folder);
    } catch (problem) {
      if ((problem as NodeJS.ErrnoException).code !== 'EEXIST') throw problem;
      throw taken();
    }
    save(join(folder, 'design.json'), checked);
    save(join(folder, 'sample.json'), sample);
    return { name };
  }

  async function render(app: App | undefined, { name, design, sample }: Record<string, unknown>) {
    const data = object(sample, 'sample');
    const checked = parsed(design);
    const template = await loader.design(String(name), checked, data, { marks: true, components: app?.components, variants: app?.variants });
    const compiled = await compile(template, app?.designSystem ?? defaultDesignSystem);
    const problems = checkDesign(checked, app?.variants);
    let email: { html: string; text: string; subject: string; preview: string } = compiled;
    try {
      email = fill(compiled, data);
    } catch (problem) {
      // The tokens stay visible. The message names fields, never their values.
      problems.push({ path: '', message: (problem as Error).message });
    }
    return {
      html: email.html,
      text: email.text,
      subject: email.subject,
      preview: email.preview,
      size: Buffer.byteLength(email.html.replace(/<!--\/?edit:[^>]*-->/g, ''), 'utf8'),
      problems,
      diagnostics: compiled.diagnostics.filter((d) => d.code !== 'design'),
    };
  }

  async function exportTo(app: App, name: string, { target }: Record<string, unknown>) {
    if (typeof target !== 'string' || !TARGETS.includes(target)) {
      throw new Refused(400, `The target must be one of ${TARGETS.join(', ')}.`);
    }
    const lines: string[] = [];
    const result = await writeExport(loader, { ...options, log: (line) => lines.push(line) }, find(app, name), { target });
    if (result.code) throw new Refused(422, lines.join('\n'));
    const read = (file: string) => readFileSync(join(result.directory, file), 'utf8');
    return {
      directory: result.directory,
      notes: lines.flatMap((line) => /^\s*warning \S+: (.*)$/.exec(line)?.[1] ?? []),
      files: Object.fromEntries(['email.html', 'email.txt', 'subject.txt', 'preview.txt'].map((file) => [file, read(file)])),
    };
  }

  /** The first render takes seconds while the compiler loads, so the server does one at once. */
  const warm = async () => {
    const { design, sample } = STARTERS.blank;
    await render(undefined, { name: 'warm-up', design, sample }).catch(() => {});
  };

  /** Answers the builder's own addresses. Returns false for anything else. */
  async function handle(request: IncomingMessage, response: ServerResponse, url: URL): Promise<boolean> {
    const { pathname } = url;
    const method = request.method ?? 'GET';
    const design = /^\/api\/designs\/([^/]+)(\/export)?$/.exec(pathname);
    try {
      if (method === 'GET' && pathname === '/') {
        send(response, 200, 'text/html; charset=utf-8', PAGE, { 'content-security-policy': PAGE_RULES });
      } else if (method === 'GET' && pathname === '/app.js') {
        send(response, 200, 'text/javascript; charset=utf-8', (await built()).js);
      } else if (method === 'GET' && pathname === '/app.css') {
        send(response, 200, 'text/css; charset=utf-8', (await built()).css);
      } else if (method === 'GET' && pathname === '/api/templates') {
        const app = await workspaceOf(url);
        json(response, 200, {
          workspace: { id: app.id, name: app.name },
          workspaces: await listWorkspaces(),
          templates: await Promise.all(templatesOf(options, app).map(summary)),
          starters: listStarters(app),
        });
      } else if (method === 'POST' && pathname === '/api/designs') {
        const wanted = await body(request);
        json(response, 201, create(await workspaceOf(url), wanted));
      } else if (method === 'POST' && pathname === '/api/render') {
        const wanted = await body(request);
        json(response, 200, await render(await workspaceOf(url), wanted));
      } else if (method === 'POST' && design?.[2]) {
        const wanted = await body(request);
        json(response, 200, await exportTo(await workspaceOf(url), design[1]!, wanted));
      } else if (method === 'GET' && design && !design[2]) {
        const app = await workspaceOf(url);
        const directory = visual(app, design[1]!);
        const read = (file: string) => JSON.parse(readFileSync(join(directory, file), 'utf8')) as unknown;
        const sample = existsSync(join(directory, 'sample.json')) ? read('sample.json') : {};
        json(response, 200, { design: upgradeDesign(read('design.json')), sample, mergeFields: app.settings.mergeFields, variants: app.variants.map(({ block, name, label }) => ({ block, name, label })) });
      } else if (method === 'PUT' && design && !design[2]) {
        const wanted = await body(request);
        const directory = visual(await workspaceOf(url), design[1]!);
        const next = parsed(wanted.design);
        const sample = object(wanted.sample, 'sample');
        save(join(directory, 'design.json'), next);
        save(join(directory, 'sample.json'), sample);
        json(response, 200, { saved: true });
      } else {
        return false;
      }
    } catch (problem) {
      const status = problem instanceof Refused ? problem.status : 500;
      json(response, status, { error: (problem as Error).message });
    }
    return true;
  }

  return { handle, warm };
}
