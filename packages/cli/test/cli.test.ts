import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build, check, exportCommand, preview, testSend } from '@mail/cli';

const root = join(import.meta.dirname, '../../..');
const fixtures = 'packages/core/test/fixtures';
const out = mkdtempSync(join(tmpdir(), 'mail-build-'));
afterAll(() => rmSync(out, { recursive: true, force: true }));
// Jump shares a template from templates/, so a run with another folder for those leaves the apps out.
const noWorkspaces = join(out, 'no-workspaces');

const capture = () => {
  const lines: string[] = [];
  return { lines, log: (line: string) => void lines.push(line), text: () => lines.join('\n') };
};

describe('build', () => {
  it('writes the compiled files', async () => {
    const output = capture();
    const code = await build({ root, outDir: out, log: output.log }, ['invoice']);
    expect(code, output.text()).toBe(0);
    expect(readFileSync(join(out, 'jump/invoice/email.html'), 'utf8')).toContain('[[v:invoice.number]]');
    expect(readFileSync(join(out, 'jump/invoice/email.txt'), 'utf8')).toContain('<!--tpl:each items item-->');
    const compiled = JSON.parse(readFileSync(join(out, 'jump/invoice/compiled.json'), 'utf8')) as Record<string, unknown>;
    expect(Object.keys(compiled)).toEqual(expect.arrayContaining(['html', 'text', 'subject', 'preview', 'schema', 'diagnostics']));
  });

  it('fails on an unknown field, names it and writes nothing', async () => {
    const output = capture();
    const options = { root, templatesDir: fixtures, workspacesDir: noWorkspaces, outDir: out, log: output.log };
    expect(await build(options, ['unknown-field'])).toBe(1);
    expect(output.text()).toContain('"nickname"');
    expect(existsSync(join(out, 'unknown-field'))).toBe(false);
  });

  it('refuses a template name it does not know', async () => {
    await expect(build({ root }, ['../../etc'])).rejects.toThrow(/No template called/);
  });
});

describe('check', () => {
  it('passes the invoice and reports its size', async () => {
    const output = capture();
    expect(await check({ root, log: output.log }, [])).toBe(0);
    expect(output.text()).toMatch(/✓ jump\/invoice \(\d+\.\d KB with sample data\)/);
  });

  it('fails on unsupported CSS', async () => {
    const output = capture();
    expect(await check({ root, templatesDir: fixtures, workspacesDir: noWorkspaces, log: output.log }, ['flex'])).toBe(1);
    expect(output.text()).toContain('flexbox');
  });
});

describe('test-send', () => {
  // A minimal SMTP server, so the test needs no Docker.
  let server: Server;
  let received = '';
  let refuse = false;
  beforeAll(async () => {
    server = createServer((socket) => {
      let inData = false;
      socket.write('220 test\r\n');
      socket.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        if (inData) {
          received += text;
          if (received.endsWith('\r\n.\r\n')) {
            inData = false;
            socket.write('250 ok\r\n');
          }
        } else if (/^DATA/i.test(text)) {
          inData = true;
          socket.write('354 go\r\n');
        } else if (/^RCPT/i.test(text) && refuse) socket.write('550 no such user someone@example.test\r\n');
        else if (/^QUIT/i.test(text)) socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  });
  afterAll(() => void server.close());
  const env = () => ({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String((server.address() as AddressInfo).port) });

  it('sends HTML and plain text without printing the address', async () => {
    const output = capture();
    expect(await testSend({ root, log: output.log }, 'invoice', 'someone@example.test', env())).toBe(0);
    expect(received).toContain('Subject: Invoice 1042 from OperaVPS');
    expect(received).toContain('Content-Type: text/plain');
    expect(received).toContain('Content-Type: text/html');
    expect(output.text()).not.toContain('someone');
  });

  it('keeps the address out of the output when the server refuses it', async () => {
    refuse = true;
    const output = capture();
    expect(await testSend({ root, log: output.log }, 'invoice', 'someone@example.test', env())).toBe(1);
    expect(output.text()).toContain('Could not send');
    expect(output.text()).not.toContain('someone');
  });

  it.each(['a@b.test, c@d.test', 'not-an-address', 'a@b.test\r\nBcc: c@d.test'])('refuses the recipient %j', async (to) => {
    await expect(testSend({ root }, 'invoice', to, env())).rejects.toThrow(/single email address/);
  });
});

describe('preview', () => {
  // A copy to edit, inside the repository so that its imports still resolve.
  const copies = mkdtempSync(join(root, 'packages/cli/test/.tmp-'));
  const app = join(copies, 'demo');
  cpSync(join(root, 'workspaces/jump/templates/invoice'), join(app, 'templates/invoice'), { recursive: true });
  writeFileSync(join(app, 'workspace.ts'), "import { defineWorkspace } from '@mail/core/workspace';\nexport default defineWorkspace({ name: 'Demo' });\n");
  const sample = join(app, 'templates/invoice/sample.json');
  const original = readFileSync(sample, 'utf8');
  const options = { root, workspacesDir: copies };
  afterAll(() => rmSync(copies, { recursive: true, force: true }));

  it('shows both widths, text and diagnostics, and reloads on change', async () => {
    const server = await preview(options, 0);
    try {
      const page = await (await fetch(`${server.url}preview`)).text();
      expect(page).toContain('width="700"');
      expect(page).toContain('width="375"');
      expect(page).toContain('Plain text');
      expect(page).toContain('rounded corners');
      expect(await (await fetch(`${server.url}email?t=invoice`)).text()).toContain('Hi Sara,');
      expect((await fetch(`${server.url}email?t=nope`)).status).toBe(404);

      const events = await fetch(`${server.url}events`);
      const reader = events.body!.getReader();
      await reader.read(); // the greeting
      writeFileSync(sample, original.replace('Sara', 'Nasrin'));
      expect(new TextDecoder().decode((await reader.read()).value)).toContain('reload');
      expect(await (await fetch(`${server.url}email?t=invoice`)).text()).toContain('Hi Nasrin,');

      // A code change, not only a data change: Vite must forget the old module.
      const template = join(app, 'templates/invoice/template.svelte');
      writeFileSync(template, readFileSync(template, 'utf8').replace('label="View invoice"', 'label="Open invoice"'));
      await expect
        .poll(async () => (await fetch(`${server.url}email?t=invoice`)).text(), { timeout: 10_000 })
        .toContain('Open invoice');
      await reader.cancel();
    } finally {
      await server.close();
    }
  });

  it('answers only to local host names', async () => {
    const server = await preview({ root }, 0);
    try {
      const status = await new Promise<number>((resolve, reject) => {
        request(server.url, { headers: { host: 'evil.example' } }, (r) => {
          r.resume();
          resolve(r.statusCode!);
        }).on('error', reject).end();
      });
      expect(status).toBe(403);
    } finally {
      await server.close();
    }
  });
});

describe('export', () => {
  const directories = {
    templatesDir: 'packages/cli/test/fixtures/templates',
    workspacesDir: 'packages/cli/test/fixtures/workspaces',
  };
  const run = async (name: string, options: Parameters<typeof exportCommand>[2], where: object = directories) => {
    const output = capture();
    const code = await exportCommand({ root, outDir: out, ...where, log: output.log }, name, options);
    return { code, text: output.text() };
  };
  const written = (path: string) => readFileSync(join(out, 'exports', path), 'utf8');

  // An app's own template needs no mapping: it is written with the app's field names.
  it('writes the four parts with the language’s own syntax', async () => {
    expect((await run('invoice', { target: 'handlebars' }, {})).code).toBe(0);
    expect(written('jump/invoice/handlebars/email.html')).toContain('{{customer.firstName}}');
    expect(written('jump/invoice/handlebars/email.txt')).toContain('{{#each items as |item|}}');
    expect(written('jump/invoice/handlebars/subject.txt')).toContain('{{{invoice.number}}}');
    expect(written('jump/invoice/handlebars/preview.txt')).toContain('{{{invoice.total}}}');
  });

  it('uses the field mapping of a workspace', async () => {
    expect((await run('password-reset', { target: 'liquid', workspace: 'shop' })).code).toBe(0);
    const html = written('shop/password-reset/liquid/email.html');
    expect(html).toContain('{{ user.name | escape }}');
    expect(html).toContain('href="{{ reset_url | escape }}"');
    expect(html).toContain('<!--template: password-reset 1.0.0-->');
  });

  it('fails on a missing required field, names it and leaves no old output', async () => {
    mkdirSync(join(out, 'exports/incomplete/password-reset/liquid'), { recursive: true });
    writeFileSync(join(out, 'exports/incomplete/password-reset/liquid/email.html'), 'old');
    const result = await run('password-reset', { target: 'liquid', workspace: 'incomplete' });
    expect(result.code).toBe(1);
    expect(result.text).toContain('"reset.expiresIn"');
    expect(existsSync(join(out, 'exports/incomplete/password-reset/liquid'))).toBe(false);
  });

  it('fills the sample data, or a data file, for plain HTML', async () => {
    expect((await run('password-reset', { target: 'html' })).code).toBe(0);
    expect(written('default/password-reset/html/email.html')).toContain('Hi Sara,');

    const data = join(out, 'data.json');
    writeFileSync(data, JSON.stringify({ customer: { firstName: 'Nasrin' }, reset: { url: 'https://x.test/', expiresIn: '1 day' } }));
    await run('password-reset', { target: 'html', data });
    expect(written('default/password-reset/html/email.html')).toContain('Hi Nasrin,');
  });

  it('never repeats the contents of a data file it cannot read', async () => {
    const data = join(out, 'broken.json');
    writeFileSync(data, '{ "customer": { "firstName": SECRETNAME } }');
    const failure = await run('password-reset', { target: 'html', data }).then(
      () => undefined,
      (problem: Error) => problem,
    );
    expect(failure?.message).toBe('The --data file is not valid JSON.');
    expect(String(failure?.cause ?? '')).not.toContain('SECRETNAME');
  });

  it('gives a shared template the look of the workspace it is exported for', async () => {
    expect((await run('password-reset', { target: 'html', workspace: 'shop' })).code).toBe(0);
    expect(written('shop/password-reset/html/email.html')).toContain('Shop');
    expect(written('shop/password-reset/html/email.html')).not.toContain('OPERA');
  });

  it('does not offer WHMCS before Phase 0 is answered', async () => {
    await expect(run('invoice', { target: 'whmcs' })).rejects.toThrow('spikes/whmcs/CHECKLIST.md');
  });

  it.each([
    ['an unknown target', { target: 'mustache' }, /handlebars, liquid, html/],
    ['an unknown workspace', { target: 'liquid', workspace: 'nope' }, /No workspace called/],
    ['a workspace path', { target: 'liquid', workspace: '../shop' }, /No workspace called/],
    ['an invalid workspace file', { target: 'liquid', workspace: 'invalid' }, /is not valid/],
    ['data for a language export', { target: 'liquid', data: 'x.json' }, /--data/],
  ])('refuses %s', async (_, options, message) => {
    await expect(run('password-reset', options)).rejects.toThrow(message);
  });
});
