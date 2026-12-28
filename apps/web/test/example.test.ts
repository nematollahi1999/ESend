// PRD Milestone 4: a short example in `examples/` fetches an email and sends it to Mailpit.
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { mailCount, newAddress, ORIGIN } from './harness.ts';
import { makeKey, publish, shop } from './publishing-helpers.ts';

const example = fileURLToPath(new URL('../../../examples/send-receipt.mjs', import.meta.url));

it('asks the API for a receipt and sends it', async () => {
  const { person, workspace } = await shop('example');
  const key = await makeKey(person, workspace);
  await publish(person, workspace);
  const to = newAddress('customer');
  const env = { ...process.env, MAIL_API_URL: ORIGIN, MAIL_API_KEY: key, TEMPLATE: 'receipt', TO: to, SMTP_PORT: process.env.TEST_SMTP_PORT ?? '1125' };
  const { stdout } = await promisify(execFile)(process.execPath, [example], { env });
  expect(stdout).toContain('Sent version 1.0.0');
  expect(stdout).not.toContain(to);
  expect(await mailCount(to, /^Your receipt for \$54\.00$/)).toBe(1);
});
