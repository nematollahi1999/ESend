// The local server behind the visual builder.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build, preview, type Preview } from '@mail/cli';

const root = join(import.meta.dirname, '../../..');
const temporary = mkdtempSync(join(root, 'packages/cli/test/.tmp-'));
const workspacesDir = join(temporary, 'workspaces');
const templatesDir = join(workspacesDir, 'demo/templates');
const workspaceFile = join(workspacesDir, 'demo/workspace.ts');
const workspace = (colour: string, mergeFields: unknown[] = []) =>
  `import { defineWorkspace } from '@mail/core/workspace';\nexport default defineWorkspace({ name: 'Demo', designSystem: { colors: { brand: '${colour}' } }, mergeFields: ${JSON.stringify(mergeFields)} });\n`;
const options = { root, workspacesDir, templatesDir: join(temporary, 'shared'), outDir: join(temporary, 'dist'), log: () => {} };
let server: Preview;
let origin = '';

beforeAll(async () => {
  mkdirSync(templatesDir, { recursive: true });
  writeFileSync(workspaceFile, workspace('#aa00aa'));
  server = await preview(options, 0);
  origin = server.url.replace(/\/$/, '');
});
afterAll(async () => {
  await server.close();
  rmSync(temporary, { recursive: true, force: true });
});

/** `http.request`, because fetch() will not send a made-up Origin or Host. */
function send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const text = typeof body === 'string' ? body : body === undefined ? undefined : JSON.stringify(body);
  return new Promise<{ status: number; body: any; text: string; type: string }>((resolve, reject) => {
    const sent = request(
      origin + path,
      { method, headers: { origin, 'content-type': 'application/json', ...headers } },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          const received = Buffer.concat(chunks).toString('utf8');
          const type = response.headers['content-type'] ?? '';
          resolve({
            status: response.statusCode!,
            body: type.startsWith('application/json') ? JSON.parse(received) : undefined,
            text: received,
            type,
          });
        });
      },
    );
    sent.on('error', reject);
    sent.end(text);
  });
}
const file = (name: string, which = 'design.json') => join(templatesDir, name, which);
const read = (name: string) => JSON.parse(readFileSync(file(name), 'utf8'));
const loadDesign = async (name: string) => (await send('GET', `/api/designs/${name}`)).body;

describe('the builder page', () => {
  it('is served with its script, and nothing may frame it', async () => {
    const page = await fetch(server.url);
    expect(await page.text()).toContain('id="app"');
    expect(page.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    const script = await send('GET', '/app.js');
    expect(script.status).toBe(200);
    expect(script.type).toContain('javascript');
    const style = await send('GET', '/app.css');
    expect(style.status).toBe(200);
    // The fonts come from this server too: the page's rules allow no other.
    const fonts = [...style.text.matchAll(/url\(\s*["']?([^"')]+\.woff2)["']?\s*\)/g)].map((found) => found[1]!);
    expect(fonts.length).toBeGreaterThan(1);
    for (const address of fonts) {
      const font = await send('GET', address);
      expect([address, font.status, font.type]).toEqual([address, 200, 'font/woff2']);
    }
    expect((await send('GET', '/none.woff2')).status).toBe(404);
  });
});

describe('templates', () => {
  it('creates one from a starting point and lists it', async () => {
    const created = await send('POST', '/api/designs', { name: 'welcome', starter: 'blank' });
    expect(created.status).toBe(201);
    expect(existsSync(file('welcome'))).toBe(true);
    expect(existsSync(file('welcome', 'sample.json'))).toBe(true);
    const list = (await send('GET', '/api/templates')).body;
    expect(list.templates).toEqual([
      { name: 'welcome', visual: true, shared: false, subject: 'Your subject', updated: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) },
    ]);
    expect(list.starters.map((s: { id: string }) => s.id)).toContain('invoice');
  });

  it('describes each one, and a broken one does not hide the rest', async () => {
    const coded = join(templatesDir, 'invoice');
    const broken = join(templatesDir, 'zz-broken');
    cpSync(join(root, 'workspaces/jump/templates/invoice'), coded, { recursive: true });
    mkdirSync(broken);
    writeFileSync(join(broken, 'design.json'), '{oops');
    try {
      const list = (await send('GET', '/api/templates')).body;
      expect(list.templates.map((t: { name: string; subject: string | null }) => [t.name, t.subject])).toEqual([
        ['invoice', 'Invoice {invoice.number} from OperaVPS'],
        ['welcome', 'Your subject'],
        ['zz-broken', null],
      ]);
    } finally {
      rmSync(coded, { recursive: true, force: true });
      rmSync(broken, { recursive: true, force: true });
    }
  });

  it('never overwrites a template that exists', async () => {
    const before = readFileSync(file('welcome'), 'utf8');
    expect((await send('POST', '/api/designs', { name: 'welcome', starter: 'invoice' })).status).toBe(409);
    expect(readFileSync(file('welcome'), 'utf8')).toBe(before);
  });

  it.each(['../escape', 'Has Space', '', '.hidden', 'a/b'])('refuses the name "%s"', async (name) => {
    expect((await send('POST', '/api/designs', { name, starter: 'blank' })).status).toBe(400);
  });

  it('saves a change', async () => {
    const { design, sample } = await loadDesign('welcome');
    design.title = 'Welcome';
    sample.customer.firstName = 'Nasrin';
    expect((await send('PUT', '/api/designs/welcome', { design, sample })).status).toBe(200);
    expect(read('welcome').title).toBe('Welcome');
    expect(JSON.parse(readFileSync(file('welcome', 'sample.json'), 'utf8')).customer.firstName).toBe('Nasrin');
  });

  it('keeps the old file when a change is not a design', async () => {
    const { design, sample } = await loadDesign('welcome');
    design.subject = [{ text: '[[v:secret]]' }];
    const refused = await send('PUT', '/api/designs/welcome', { design, sample });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toContain('[[v:');
    expect(read('welcome').subject).toEqual([{ text: 'Your subject' }]);
  });

  it('leaves coded templates alone', async () => {
    const copy = join(templatesDir, 'invoice');
    cpSync(join(root, 'workspaces/jump/templates/invoice'), copy, { recursive: true });
    try {
      const before = readdirSync(copy).map((f) => readFileSync(join(copy, f), 'utf8'));
      const { design, sample } = await loadDesign('welcome');
      const refused = await send('PUT', '/api/designs/invoice', { design, sample });
      expect(refused.status).toBe(404);
      expect(refused.body.error).toContain('written in code');
      expect((await send('GET', '/api/designs/invoice')).status).toBe(404);
      expect(readdirSync(copy).map((f) => readFileSync(join(copy, f), 'utf8'))).toEqual(before);
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
    expect((await send('GET', '/api/designs/nope')).status).toBe(404);
  });
});

describe('requests from somewhere else', () => {
  it.each([
    ['another website', { origin: 'https://evil.example' }, 403],
    ['no origin', { origin: '' }, 403],
    ['a form post', { 'content-type': 'text/plain' }, 415],
    ['another host name', { host: 'evil.example' }, 403],
  ])('refuses %s', async (_, headers, status) => {
    const before = readFileSync(file('welcome'), 'utf8');
    const { design, sample } = await loadDesign('welcome');
    design.title = 'Taken over';
    expect((await send('PUT', '/api/designs/welcome', { design, sample }, headers)).status).toBe(status);
    expect(readFileSync(file('welcome'), 'utf8')).toBe(before);
  });

  it('refuses a body that is too large or not JSON', async () => {
    expect((await send('POST', '/api/render', `{"a":"${'x'.repeat(1_100_000)}"}`)).status).toBe(413);
    expect((await send('POST', '/api/render', '{oops')).status).toBe(400);
  });
});

describe('the live preview', () => {
  it('gives the filled email with block markers', async () => {
    const { design, sample } = await loadDesign('welcome');
    const rendered = await send('POST', '/api/render', { name: 'welcome', design, sample });
    expect(rendered.status).toBe(200);
    expect(rendered.body.html).toContain('Hi Nasrin,');
    expect(rendered.body.html).toContain('<!--edit:1.0-->');
    expect(rendered.body.subject).toBe('Your subject');
    expect(rendered.body.problems).toEqual([]);
    expect(rendered.body.diagnostics.filter((d: { severity: string }) => d.severity === 'error')).toEqual([]);
  });

  it('says which block is not finished, and still draws the rest', async () => {
    const { design, sample } = await loadDesign('welcome');
    design.root.children[1].children.push({ block: 'Button', props: { label: [{ text: 'Go' }] } });
    const rendered = await send('POST', '/api/render', { name: 'welcome', design, sample });
    expect(rendered.body.problems).toEqual([{ path: '1.2', message: 'This button has no link yet.' }]);
    expect(rendered.body.html).toContain('Your heading');
  });

  it('still shows the email when sample data is missing', async () => {
    const { design } = await loadDesign('welcome');
    const rendered = await send('POST', '/api/render', { name: 'welcome', design, sample: {} });
    expect(rendered.status).toBe(200);
    expect(rendered.body.problems.map((p: { message: string }) => p.message).join()).toContain('customer');
  });
});

describe('workspaces', () => {
  it('says which workspace it is showing', async () => {
    const list = (await send('GET', '/api/templates?workspace=demo')).body;
    expect(list.workspace).toEqual({ id: 'demo', name: 'Demo' });
    expect(list.workspaces).toEqual([{ id: 'demo', name: 'Demo' }]);
  });

  it.each(['nope', '../demo', ''])('refuses the workspace "%s"', async (id) => {
    expect((await send('GET', `/api/templates?workspace=${encodeURIComponent(id)}`)).status).toBe(404);
    expect((await send('POST', `/api/designs?workspace=${encodeURIComponent(id)}`, { name: 'x', starter: 'blank' })).status).toBe(404);
  });

  it('gives the merge fields of the workspace with a design', async () => {
    expect((await loadDesign('welcome')).mergeFields).toEqual([]);
    const field = { name: 'order_number', label: 'Order number', type: 'text', example: 'A-1001' };
    writeFileSync(workspaceFile, workspace('#aa00aa', [{ name: 'Orders', fields: [field] }]));
    await expect.poll(async () => (await loadDesign('welcome')).mergeFields, { timeout: 10_000 }).toEqual([{ name: 'Orders', fields: [field] }]);
  });

  it('draws with the design system of the workspace, as it is now', async () => {
    const { design, sample } = await loadDesign('welcome');
    const colour = async () => (await send('POST', '/api/render', { name: 'welcome', design, sample })).body.html as string;
    expect(await colour()).toContain('#aa00aa');
    writeFileSync(workspaceFile, workspace('#00aaaa'));
    await expect.poll(colour, { timeout: 10_000 }).toContain('#00aaaa');
  });
});

describe('using a visual template', () => {
  it('builds from the command line like any other', async () => {
    expect(await build(options, ['welcome'])).toBe(0);
    expect(readFileSync(join(options.outDir, 'demo/welcome/email.html'), 'utf8')).not.toContain('<!--edit:');
  });

  it('exports from the builder', async () => {
    const exported = await send('POST', '/api/designs/welcome/export', { target: 'handlebars' });
    expect(exported.status).toBe(200);
    expect(exported.body.files['email.html']).toContain('{{customer.firstName}}');
    expect(exported.body.directory).toContain(join('welcome', 'handlebars'));
  });

  it('says why when it cannot be exported', async () => {
    writeFileSync(file('welcome'), JSON.stringify({ ...read('welcome'), fields: [] }));
    const exported = await send('POST', '/api/designs/welcome/export', { target: 'handlebars' });
    expect(exported.status).toBe(422);
    expect(exported.body.error).toContain('customer.firstName');
    expect((await send('POST', '/api/designs/welcome/export', { target: 'whmcs' })).status).toBe(400);
  });
});
