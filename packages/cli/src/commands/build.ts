import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildTemplate, report, selectTemplates, withLoader, type Options } from '../project.ts';

/** Writes each compiled template to dist/<name>/. Returns the exit code. */
export async function build(options: Options, names: string[]): Promise<number> {
  const log = options.log ?? console.log;
  const out = resolve(options.root, options.outDir ?? 'dist');
  const selected = selectTemplates(options, names);

  return withLoader(options.root, async (loader) => {
    let failed = 0;
    for (const name of selected) {
      const result = await buildTemplate(loader, options, name);
      const directory = join(out, name);
      report(log, name, result.diagnostics);
      // Never leave an old build behind for a template that now fails.
      rmSync(directory, { recursive: true, force: true });
      if (!result.ok) {
        failed++;
        log(`✗ ${name} was not built`);
        continue;
      }
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, 'email.html'), result.compiled.html);
      writeFileSync(join(directory, 'email.txt'), `${result.compiled.text}\n`);
      writeFileSync(join(directory, 'compiled.json'), `${JSON.stringify(result.compiled, null, 2)}\n`);
      log(`✓ ${name} → ${directory}`);
    }
    return failed ? 1 : 0;
  });
}
