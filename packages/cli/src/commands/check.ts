import { checkData, fill } from '@mail/core';
import { buildTemplate, report, selectTemplates, withLoader, type Options } from '../project.ts';

/** Gmail clips larger emails. */
export const SIZE_LIMIT = 100 * 1024;

/** Checks schemas, sample data, CSS and size. Returns the exit code. */
export async function check(options: Options, names: string[]): Promise<number> {
  const log = options.log ?? console.log;
  const selected = selectTemplates(options, names);

  return withLoader(options.root, async (loader) => {
    let failed = 0;
    for (const name of selected) {
      const result = await buildTemplate(loader, options, name);
      report(log, name, result.diagnostics);
      const errors: string[] = [];
      let size = 0;

      if (result.compiled && result.template) {
        const { compiled, template } = result;
        const parsed = template.schema.safeParse(template.sample);
        for (const issue of parsed.error?.issues ?? []) {
          errors.push(`sample.json: "${issue.path.join('.')}" ${issue.message}`);
        }
        const issues = checkData(compiled.schema, template.sample);
        if (parsed.success) for (const i of issues) errors.push(`sample.json: "${i.path}" ${i.problem}`);
        if (result.ok && parsed.success && !issues.length) {
          size = Buffer.byteLength(fill(compiled, template.sample).html, 'utf8');
          if (size > SIZE_LIMIT) errors.push(`The email is ${kilobytes(size)} with the sample data. The limit is ${kilobytes(SIZE_LIMIT)}.`);
        }
      }

      for (const message of errors) log(`  error   ${name}: ${message}`);
      const ok = result.ok && !errors.length;
      if (!ok) failed++;
      log(ok ? `✓ ${name} (${kilobytes(size)} with sample data)` : `✗ ${name}`);
    }
    return failed ? 1 : 0;
  });
}

const kilobytes = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
