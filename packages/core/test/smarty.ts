// Runs templates through real Smarty in a container (tests/smarty).
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const IMAGE = 'mail-smarty-tests';
const context = join(import.meta.dirname, '../../../tests/smarty');

export interface SmartyResult {
  output?: string;
  error?: string;
  warnings: string[];
}

let built = false;

export function renderSmarty(cases: { template: string; data: unknown }[]): SmartyResult[] {
  try {
    if (!built) execFileSync('docker', ['build', '-q', '-t', IMAGE, context], { stdio: 'pipe' });
    built = true;
    const out = execFileSync('docker', ['run', '--rm', '-i', '--network', 'none', IMAGE], {
      input: JSON.stringify(cases),
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return JSON.parse(out.toString('utf8')) as SmartyResult[];
  } catch (problem) {
    // Never skip quietly: without Smarty the exports are not tested.
    const { stderr, message } = problem as { stderr?: Buffer; message: string };
    throw new Error(`The Smarty tests need a running Docker. ${stderr?.toString() || message}`, { cause: problem });
  }
}
