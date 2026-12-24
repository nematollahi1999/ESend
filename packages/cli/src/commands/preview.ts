import { createServer, type ServerResponse } from 'node:http';
import { fill, createLoader } from '@mail/core';
import { escapeHtml } from '@mail/core/html';
import { builderApi } from '../builder-api.ts';
import { buildTemplate, listTemplates, type Options } from '../project.ts';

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

  async function show(name: string) {
    const result = await buildTemplate(loader, options, name);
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
    if (await builder(request, response, url)) return;
    const templates = listTemplates(options);
    const name = url.searchParams.get('t') ?? templates[0] ?? '';

    if (url.pathname === '/events') {
      response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      response.write(': connected\n\n');
      listeners.add(response);
      request.on('close', () => listeners.delete(response));
      return;
    }
    const known = templates.includes(name);
    if (request.method !== 'GET' || !['/preview', '/email'].includes(url.pathname) || !known) {
      response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
      return;
    }
    try {
      const { email, diagnostics } = await show(name);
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
      response.end(page(templates, name, email, diagnostics));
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
  return {
    url: `http://localhost:${typeof address === 'object' && address ? address.port : port}/`,
    async close() {
      for (const listener of listeners) listener.end();
      server.closeAllConnections();
      server.close();
      await loader.close();
    },
  };
}

function page(
  templates: string[],
  name: string,
  email: { subject: string; preview: string; text: string; html: string } | undefined,
  diagnostics: { severity: string; message: string }[],
): string {
  const links = templates
    .map((t) => `<a href="/preview?t=${encodeURIComponent(t)}"${t === name ? ' aria-current="page"' : ''}>${escapeHtml(t)}</a>`)
    .join(' ');
  const frame = (label: string, width: number) =>
    `<figure><figcaption>${label}, ${width}px</figcaption><iframe sandbox title="${label} preview" width="${width}" height="800" src="/email?t=${encodeURIComponent(name)}"></iframe></figure>`;
  const list = diagnostics.length
    ? `<ul>${diagnostics.map((d) => `<li class="${d.severity}"><strong>${d.severity}</strong> ${escapeHtml(d.message)}</li>`).join('')}</ul>`
    : '<p>No errors or warnings.</p>';
  const size = email ? `${(Buffer.byteLength(email.html, 'utf8') / 1024).toFixed(1)} KB` : 'not built';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Preview: ${escapeHtml(name)}</title>
<style>
  body { font: 14px/1.5 system-ui, sans-serif; margin: 24px; color: #1f2933; }
  nav a { margin-right: 12px; }
  nav a[aria-current] { font-weight: 700; }
  .frames { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
  figure { margin: 0; }
  iframe { border: 1px solid #d9dee5; background: #fff; }
  pre { background: #f2f4f7; padding: 16px; white-space: pre-wrap; max-width: 700px; }
  .error strong { color: #b42318; }
  .warning strong { color: #8a5a00; }
</style>
</head>
<body>
<nav><a href="/">← Builder</a> ${links}</nav>
<h1>${escapeHtml(name)}</h1>
<p>Subject: ${escapeHtml(email?.subject ?? '')}<br>Preview text: ${escapeHtml(email?.preview ?? '')}<br>Size: ${size}</p>
<h2>Diagnostics</h2>
${list}
<div class="frames">${frame('Desktop', 700)}${frame('Mobile', 375)}</div>
<h2>Plain text</h2>
<pre>${escapeHtml(email?.text ?? '')}</pre>
<script>new EventSource('/events').onmessage = () => location.reload();</script>
</body>
</html>`;
}
