// Classic Outlook reads the [if mso] blocks and skips the [if !mso] ones. A browser
// shown the same markup cannot tell us how Word draws it, but it does show whether
// the tables are put together properly.
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { compile, fill } from '@mail/core';
import { createLoader } from '@mail/core/loader';
import { designSystem as jumpDesign } from '../workspaces/jump/design-system.ts';

const root = join(import.meta.dirname, '..');
let html = '';

test.beforeAll(async () => {
  const loader = await createLoader(root);
  const template = await loader.load(join(root, 'workspaces/jump/templates/invoice'));
  html = fill(await compile(template, jumpDesign), template.sample).html;
  await loader.close();
});

const asOutlook = (source: string) =>
  source
    .replace(/<!--\[if !mso\]><!-->[\s\S]*?<!--<!\[endif\]-->/g, '')
    .replace(/<!--\[if mso\]>([\s\S]*?)<!\[endif\]-->/g, '$1');

test('columns form one well-built table row', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 800 });
  await page.setContent(asOutlook(html).replace(/<style>[\s\S]*?<\/style>/g, ''));
  await page.screenshot({ path: join(root, 'screenshots/invoice-outlook-markup.png'), fullPage: true });

  const cells = page.locator('td[width="299"]');
  await expect(cells).toHaveCount(2);
  const [sameRow, wrapped, texts] = await cells.evaluateAll(([first, second]) => [
    first!.parentElement === second!.parentElement,
    // A <div> written between <tr> and <td> is thrown out of the table by the parser.
    [first!, second!].every((cell) => cell.closest('div[style*="font-size: 0px"]') !== null),
    [first!, second!].map((cell) => cell.textContent?.trim()),
  ]);
  expect(sameRow).toBe(true);
  expect(wrapped).toBe(true);
  expect(texts).toEqual(['Total', '$54.00']);
  await expect(cells.nth(1)).toHaveAttribute('align', 'right');
});
