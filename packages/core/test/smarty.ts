// Runs templates through real Smarty in a container (tests/smarty).
import { execFile, execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

const IMAGE = 'mail-smarty-tests';
const context = join(import.meta.dirname, '../../../tests/smarty');

export interface SmartyResult {
  output?: string;
  error?: string;
  warnings: string[];
}

const run = promisify(execFile);

// Never skip quietly: without Smarty the exports are not tested.
const needsDocker = (problem: unknown) => {
  const { stderr, message } = problem as { stderr?: Buffer | string; message: string };
  return new Error(`The Smarty tests need a running Docker. ${stderr?.toString() || message}`, { cause: problem });
};

/** A first build downloads two images, so give the hook that calls this plenty of time. */
export const BUILD_TIMEOUT = 5 * 60_000;

export async function buildSmarty(): Promise<void> {
  try {
    await run('docker', ['build', '-q', '-t', IMAGE, context]);
  } catch (problem) {
    throw needsDocker(problem);
  }
}

export function renderSmarty(cases: { template: string; data: unknown }[]): SmartyResult[] {
  try {
    const out = execFileSync('docker', ['run', '--rm', '-i', '--network', 'none', IMAGE], {
      input: JSON.stringify(cases),
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return JSON.parse(out.toString('utf8')) as SmartyResult[];
  } catch (problem) {
    throw needsDocker(problem);
  }
}
