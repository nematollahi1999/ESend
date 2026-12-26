// One test for each "Done when" item of Phase 1.
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile, fill } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { designSystem as jumpDesign } from '../../../workspaces/jump/design-system.ts';

const root = join(import.meta.dirname, '../../..');
const fixtures = join(import.meta.dirname, 'fixtures');

let loader: Loader;
beforeAll(async () => {
  loader = await createLoader(root);
});
afterAll(async () => {
  await loader.close();
});

const errors = (d: { severity: string; message: string }[]) =>
  d.filter((x) => x.severity === 'error').map((x) => x.message);

describe('Phase 1 done when', () => {
  it('a template with class="flex" fails with a helpful message', async () => {
    const result = await compile(await loader.load(join(fixtures, 'flex')), jumpDesign);
    const [message] = errors(result.diagnostics);
    expect(message).toContain('"flex"');
    expect(message).toContain('Row and Column');
  });

  it('an unknown field name fails the build and names the field', async () => {
    const result = await compile(await loader.load(join(fixtures, 'unknown-field')), jumpDesign);
    expect(errors(result.diagnostics).join('\n')).toContain('"nickname"');
  });

  it('the filled invoice is under 100 KB with 20 items', async () => {
    const template = await loader.load(join(root, 'workspaces/jump/templates/invoice'));
    const compiled = await compile(template, jumpDesign);
    expect(errors(compiled.diagnostics)).toEqual([]);

    const sample = template.sample as { items: unknown[] };
    const items = Array.from({ length: 20 }, (_, i) => ({
      description: `Managed cloud server, monthly plan, line ${i + 1}`,
      amount: '$1,042.00',
    }));
    const filled = fill(compiled, { ...sample, items });

    expect(filled.html.match(/Managed cloud server/g)).toHaveLength(20);
    expect(Buffer.byteLength(filled.html, 'utf8')).toBeLessThan(100 * 1024);
  });
});
