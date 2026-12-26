import { createServer, type ServerResponse } from 'node:http';
import { fill } from '@mail/core';
import { createLoader } from '@mail/core/loader';
import { escapeHtml } from '@mail/core/html';
import { builderApi } from '../builder-api.ts';
import { buildTemplate, openWorkspace, templatesOf, workspaceIds, type Entry, type Options } from '../project.ts';

export interface Preview {
  url: string;
  close(): Promise<void>;
}

/**
 * The local server: the visual builder at /, and at /preview a page that rebuilds
 * and reloads when a file changes.
 */
export async function preview(options: Options, port = 3030): Promise<Preview> {
  const loader = await createLoader(options.root, { watch: true });
  const listeners = new Set<ServerResponse>();
  let pending: NodeJS.Timeout | undefined;
  loader.server.watcher.on('all', (_, path) => {
    if (!/\.(svelte|ts|json)$/.test(path) || /[\\/](dist|node_modules|test-results)[\\/]/.test(path)) return;
    clearTimeout(pending);
    pending = setTimeout(() => {
      for (const listener of listeners) listener.write('data: reload\n\n');
    }, 100);
  });

  async function show(entry: Entry) {
    const result = await buildTemplate(loader, entry);
    let email = result.compiled;
    const diagnostics = [...result.diagnostics];
    if (result.compiled && result.template) {
      try {
        email = { ...result.compiled, ...fill(result.compiled, result.template.sample) };
      } catch (problem) {
        diagnostics.push({ severity: 'error', code: 'sample', message: (problem as Error).message });
      }
    }
    return { email, diagnostics };
  }

  const builder = builderApi(loader, options);

  const server = createServer(async (request, response) => {
    // Only answer to local names, so that another website cannot read the page.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? '')) {
      response.writeHead(403).end();
      return;
    }
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (await builder.handle(request, response, url)) return;

    if (url.pathname === '/events') {
      response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      response.write(': connected\n\n');
      listeners.add(response);
      request.on('close', () => listeners.delete(response));
      return;
    }
    const missing = () => response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    if (request.method !== 'GET' || !['/preview', '/email'].includes(url.pathname)) return void missing();
    try {
      const ids = workspaceIds(options);
      const workspace = url.searchParams.get('workspace') ?? ids[0] ?? '';
      if (!ids.includes(workspace)) return void missing();
      const entries = templatesOf(options, await openWorkspace(loader, options, workspace));
      const name = url.searchParams.get('t') ?? entries[0]?.name;
      const entry = entries.find((e) => e.name === name);
      if (!entry) return void missing();
      const { email, diagnostics } = await show(entry);
      if (url.pathname === '/email') {
        response.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:",
          'cache-control': 'no-store',
        });
        response.end(email?.html ?? '<p>This template does not build.</p>');
        return;
      }
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      response.end(page(workspace, entries.map((e) => e.name), entry.name, email, diagnostics));
    } catch (problem) {
      response.writeHead(500, { 'content-type': 'text/plain' }).end((problem as Error).message);
    }
  });

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
    });
  } catch (problem) {
    await loader.close();
    throw problem;
  }
  const address = server.address();
  const warming = builder.warm();
  return {
    url: `http://localhost:${typeof address === 'object' && address ? address.port : port}/`,
    async close() {
      for (const listener of listeners) listener.end();
      server.closeAllConnections();
      server.close();
      await warming;
      await loader.close();
    },
  };
}

function page(
  workspace: string,
  templates: string[],
  name: string,
  email: { subject: string; preview: string; text: string; html: string } | undefined,
  diagnostics: { severity: string; message: string }[],
): string {
  const query = (t: string) => `t=${encodeURIComponent(t)}&workspace=${encodeURIComponent(workspace)}`;
  const links = templates
    .map((t) => `<a href="/preview?${escapeHtml(query(t))}"${t === name ? ' aria-current="page"' : ''}>${escapeHtml(t)}</a>`)
    .join(' ');
  const frame = (label: string, width: number) =>
    `<figure><figcaption>${label}, ${width}px</figcaption><iframe sandbox title="${label} preview" width="${width}" height="800" src="/email?${escapeHtml(query(name))}"></iframe></figure>`;
  const list = diagnostics.length
    ? `<ul class="card">${diagnostics.map((d) => `<li class="${d.severity}"><strong>${d.severity}</strong> ${escapeHtml(d.message)}</li>`).join('')}</ul>`
    : '<p class="card">No errors or warnings.</p>';
  const size = email ? `${(Buffer.byteLength(email.html, 'utf8') / 1024).toFixed(1)} KB` : 'not built';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Preview: ${escapeHtml(name)}</title>
<style>
  :root { --ink: #0f172a; --muted: #526077; --line: #e2e8f0; --navy: #0f172a; --accent: #0f766e; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #eef1f6; color: var(--ink); font: 14px/1.5 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
  nav { display: flex; flex-wrap: wrap; gap: 4px; padding: 10px 24px; background: var(--navy); }
  nav a { padding: 5px 12px; border-radius: 8px; color: #cbd5e1; font-weight: 500; text-decoration: none; }
  nav a:hover { background: #1e293b; color: #fff; }
  nav a[aria-current] { background: var(--accent); color: #fff; font-weight: 650; }
  a:focus-visible { outline: 2px solid #2dd4bf; outline-offset: 2px; }
  main { padding: 24px; }
  h1 { margin: 0 0 12px; font-size: 22px; }
  h2 { margin: 20px 0 8px; font-size: 14px; }
  .card { max-width: 1120px; margin: 0; padding: 12px 16px; background: #fff; border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 1px 2px rgb(15 23 42 / 0.06); }
  ul.card { list-style: none; }
  .frames { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; margin-top: 20px; }
  figure { margin: 0; overflow: hidden; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; box-shadow: 0 6px 20px rgb(15 23 42 / 0.09); }
  figcaption { padding: 6px 12px; background: #f8fafc; border-bottom: 1px solid var(--line); color: var(--muted); font-size: 12px; font-weight: 600; }
  iframe { display: block; border: 0; background: #fff; }
  pre { white-space: pre-wrap; }
  .error strong { color: #b42318; }
  .warning strong { color: #92580a; }
</style>
</head>
<body>
<nav aria-label="Templates"><a href="/#/${encodeURIComponent(workspace)}">← Builder</a> ${links}</nav>
<main>
<h1>${escapeHtml(name)}</h1>
<p class="card">Subject: ${escapeHtml(email?.subject ?? '')}<br>Preview text: ${escapeHtml(email?.preview ?? '')}<br>Size: ${size}</p>
<h2>Diagnostics</h2>
${list}
<div class="frames">${frame('Desktop', 700)}${frame('Mobile', 375)}</div>
<h2>Plain text</h2>
<pre class="card">${escapeHtml(email?.text ?? '')}</pre>
</main>
<script>new EventSource('/events').onmessage = () => location.reload();</script>
</body>
</html>`;
}
