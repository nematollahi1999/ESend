// The long reset address must not push the layout off a phone screen.
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { compile, fill } from '@mail/core';
import { createLoader } from '@mail/core/loader';
import { designSystem as jumpDesign } from '../workspaces/jump/design-system.ts';

const root = join(import.meta.dirname, '..');
let html = '';

test.beforeAll(async () => {
  const loader = await createLoader(root);
  const template = await loader.load(join(root, 'workspaces/jump/templates/password-reset'));
  html = fill(await compile(template, jumpDesign), template.sample).html;
  await loader.close();
});

for (const width of [375, 700]) {
  test(`password reset at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.setContent(html);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByRole('link', { name: 'Choose a new password' })).toBeVisible();
    await page.screenshot({ path: join(root, 'screenshots', `password-reset-${width}.png`), fullPage: true });
  });
}
