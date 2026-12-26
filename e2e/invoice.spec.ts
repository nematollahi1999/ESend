// The layout must hold on a phone and on a desktop, with and without the <style> block.
// Screenshots are saved to screenshots/ to be looked at. They are not compared by
// pixel, because fonts differ between machines.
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

for (const width of [375, 700]) {
  for (const style of ['with style', 'style removed']) {
    test(`invoice at ${width}px, ${style}`, async ({ page }) => {
      const source = style === 'with style' ? html : html.replace(/<style>[\s\S]*?<\/style>/g, '');
      await page.setViewportSize({ width, height: 800 });
      await page.setContent(source);

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await expect(page.getByRole('link', { name: 'View invoice' })).toBeVisible();

      // Columns sit side by side on a wide screen and stack on a narrow one.
      const label = await page.getByText('Total', { exact: true }).boundingBox();
      const amount = await page.getByText('$54.00', { exact: true }).boundingBox();
      if (width === 700) expect(amount!.y).toBeCloseTo(label!.y, 0);
      else expect(amount!.y).toBeGreaterThan(label!.y);

      await page.screenshot({
        path: join(root, 'screenshots', `invoice-${width}-${style.replace(' ', '-')}.png`),
        fullPage: true,
      });
    });
  }
}
