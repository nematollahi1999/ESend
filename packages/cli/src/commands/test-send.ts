import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fill } from '@mail/core';
import { createTransport } from 'nodemailer';
import { buildTemplate, report, selectTemplate, withLoader, type Options } from '../project.ts';

// The recipient address is never printed, and neither are SMTP server replies,
// which often repeat it.

/** Sends a template, filled with its sample data. Returns the exit code. */
export async function testSend(
  options: Options,
  name: string,
  to: string,
  env: NodeJS.ProcessEnv = loadEnv(options.root),
  workspace?: string,
): Promise<number> {
  const log = options.log ?? console.log;
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+$/.test(to)) throw new Error('--to must be a single email address.');

  return withLoader(options.root, async (loader) => {
    const result = await buildTemplate(loader, await selectTemplate(loader, options, name, workspace));
    report(log, name, result.diagnostics);
    if (!result.ok) {
      log(`✗ ${name} was not sent because it does not build`);
      return 1;
    }
    const email = fill(result.compiled, result.template.sample);
    const host = env.SMTP_HOST || '127.0.0.1';
    const port = Number(env.SMTP_PORT || 1025);
    const transport = createTransport({
      host,
      port,
      secure: env.SMTP_SECURE === 'true',
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? '' } : undefined,
      connectionTimeout: 10_000,
    });
    try {
      await transport.sendMail({
        from: env.MAIL_FROM || 'Email templates <templates@localhost>',
        to,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });
      log(`✓ Sent ${name} through ${host}:${port}`);
      return 0;
    } catch (problem) {
      const { code, responseCode } = problem as { code?: string; responseCode?: number };
      log(`✗ Could not send through ${host}:${port}: ${code ?? 'unknown error'}${responseCode ? ` (SMTP ${responseCode})` : ''}`);
      return 1;
    } finally {
      transport.close();
    }
  });
}

function loadEnv(root: string): NodeJS.ProcessEnv {
  const file = join(root, '.env');
  // Values already set in the environment win over the file.
  if (existsSync(file)) process.loadEnvFile(file);
  return process.env;
}
