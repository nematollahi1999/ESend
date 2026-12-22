#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build, check, preview, testSend } from './index.ts';

const HELP = `Usage: pnpm mail <command>

  build [template]                  Write compiled files to dist/
  preview [--port 3030]             Local page with live reload
  check [template]                  Check schemas, sample data, CSS and size
  test-send <template> --to <addr>  Send through the SMTP server in .env (default: Mailpit)
`;

const root = fileURLToPath(new URL('../../..', import.meta.url));

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { to: { type: 'string' }, port: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  const [command, ...names] = positionals;
  if (values.help || !command) {
    console.log(HELP);
    return values.help ? 0 : 1;
  }
  switch (command) {
    case 'build':
      return build({ root }, names);
    case 'check':
      return check({ root }, names);
    case 'preview': {
      const server = await preview({ root }, Number(values.port ?? 3030));
      console.log(`Preview at ${server.url} — press Ctrl+C to stop.`);
      return 0;
    }
    case 'test-send': {
      if (names.length !== 1 || !values.to) throw new Error('Usage: pnpm mail test-send <template> --to <address>');
      return testSend({ root }, names[0]!, values.to);
    }
    default:
      console.log(HELP);
      return 1;
  }
}

try {
  process.exitCode = await main();
} catch (problem) {
  console.error(problem instanceof Error ? problem.message : problem);
  process.exitCode = 1;
}
