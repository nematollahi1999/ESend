#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build, check, exportCommand, preview, testSend } from './index.ts';

const HELP = `Usage: pnpm mail <command>

  build [template]                  Write compiled files to dist/
  preview [--port 3030]             Visual builder and live preview in the browser
  check [template]                  Check schemas, sample data, CSS and size
  export <template> --target <t>    handlebars, liquid or html, written to dist/exports/
      [--workspace <name>]          Use the field names in workspaces/<name>/workspace.ts
      [--data <file.json>]          Data for --target html (default: sample.json)
  test-send <template> --to <addr>  Send through the SMTP server in .env (default: Mailpit)
`;

const root = fileURLToPath(new URL('../../..', import.meta.url));

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      to: { type: 'string' },
      port: { type: 'string' },
      target: { type: 'string' },
      workspace: { type: 'string' },
      data: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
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
    case 'export': {
      if (names.length !== 1 || !values.target) throw new Error('Usage: pnpm mail export <template> --target <name>');
      return exportCommand({ root }, names[0]!, { target: values.target, workspace: values.workspace, data: values.data });
    }
    case 'preview': {
      const server = await preview({ root }, Number(values.port ?? 3030));
      console.log(`Builder at ${server.url} — press Ctrl+C to stop.`);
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
