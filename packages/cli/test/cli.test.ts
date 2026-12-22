import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build, check, preview, testSend } from '@mail/cli';

const root = join(import.meta.dirname, '../../..');
const fixtures = 'packages/core/test/fixtures';
const out = mkdtempSync(join(tmpdir(), 'mail-build-'));
afterAll(() => rmSync(out, { recursive: true, force: true }));

const capture = () => {
  const lines: string[] = [];
  return { lines, log: (line: string) => void lines.push(line), text: () => lines.join('\n') };
};

describe('build', () => {
  it('writes the compiled files', async () => {
    const output = capture();
    expect(await build({ root, outDir: out, log: output.log }, ['invoice'])).toBe(0);
    expect(readFileSync(join(out, 'invoice/email.html'), 'utf8')).toContain('[[v:invoice.number]]');
    expect(readFileSync(join(out, 'invoice/email.txt'), 'utf8')).toContain('<!--tpl:each items item-->');
    const compiled = JSON.parse(readFileSync(join(out, 'invoice/compiled.json'), 'utf8')) as Record<string, unknown>;
    expect(Object.keys(compiled)).toEqual(expect.arrayContaining(['html', 'text', 'subject', 'preview', 'schema', 'diagnostics']));
  });

  it('fails on an unknown field, names it and writes nothing', async () => {
    const output = capture();
    const options = { root, templatesDir: fixtures, outDir: out, log: output.log };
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
    expect(output.text()).toMatch(/✓ invoice \(\d+\.\d KB with sample data\)/);
  });

  it('fails on unsupported CSS', async () => {
    const output = capture();
    expect(await check({ root, templatesDir: fixtures, log: output.log }, ['flex'])).toBe(1);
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
    expect(received).toContain('Subject: Invoice 1042 from Example Hosting');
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
  cpSync(join(root, 'templates/invoice'), join(copies, 'invoice'), { recursive: true });
  const sample = join(copies, 'invoice/sample.json');
  const original = readFileSync(sample, 'utf8');
  const options = { root, templatesDir: copies };
  afterAll(() => rmSync(copies, { recursive: true, force: true }));

  it('shows both widths, text and diagnostics, and reloads on change', async () => {
    const server = await preview(options, 0);
    try {
      const page = await (await fetch(server.url)).text();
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
      const template = join(copies, 'invoice/template.svelte');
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
