// The rebuilt OperaVPS emails, measured in a browser. The numbers are the ones written
// in the emails they replace.
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { compile, fill } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { stubImages } from './images.ts';
import { starters } from '../workspaces/jump/starters.ts';
import { designSystem as jumpDesign } from '../workspaces/jump/design-system.ts';

const root = join(import.meta.dirname, '..');
const NAMES = ['otp', 'invoice-created', 'reinstall'] as const;
const BADGES = { otp: 'Two-Factor Auth', 'invoice-created': 'Invoice Created', reinstall: 'Service Reinstall' };
const html: Partial<Record<(typeof NAMES)[number], string>> = {};
let loader: Loader;

test.beforeAll(async () => {
  test.setTimeout(120_000);
  loader = await createLoader(root);
  for (const name of NAMES) {
    const { design, sample } = starters[name];
    const template = await loader.design(name, design, sample);
    // The reinstall email also shows its warning, so that every box is measured.
    const data = name === 'reinstall' ? { ...template.sample as object, is_admin_user: true } : template.sample;
    html[name] = fill(await compile(template, jumpDesign), data).html;
  }
  await loader.close();
});

for (const name of NAMES) {
  for (const width of [375, 800]) {
    test(`${name} fits ${width}px and keeps the house style`, async ({ page }) => {
      await stubImages(page);
      await page.setViewportSize({ width, height: 900 });
      await page.setContent(html[name]!);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

      // The label at the top right stays on one line.
      expect((await page.getByText(BADGES[name], { exact: true }).locator('..').boundingBox())!.height).toBeLessThan(28);

      const heading = page.getByRole('heading', { level: 1 });
      await expect(heading).toHaveCSS('font-size', '28px');
      await expect(heading).toHaveCSS('color', 'rgb(30, 31, 33)');
      await expect(heading).toHaveCSS('margin-bottom', '12px');

      const intro = heading.locator('xpath=following-sibling::p[1]');
      await expect(intro).toHaveCSS('font-size', '15px');
      await expect(intro).toHaveCSS('line-height', '24px');
      await expect(intro).toHaveCSS('color', 'rgb(88, 96, 105)');
      await expect(intro).toHaveCSS('margin-bottom', '35px');

      const card = page.locator('table[style*="border-radius: 23px"]');
      await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      if (width === 800) expect((await card.boundingBox())!.width).toBe(698);
      // The address and social links sit on the page, under the card.
      const address = page.getByText('47 Wharf Rd');
      await expect(card.getByText('47 Wharf Rd')).toHaveCount(0);
      const below = (await card.boundingBox())!;
      expect((await address.boundingBox())!.y).toBeGreaterThan(below.y + below.height);

      await page.screenshot({ path: join(root, 'screenshots', `brand-${name}-${width}.png`), fullPage: true });
    });
  }
}

test('the pay button looks as it did', async ({ page }) => {
  await stubImages(page);
  await page.setContent(html['invoice-created']!);
  const button = page.getByRole('link', { name: 'Pay Invoice Now' });
  for (const [property, value] of [
    ['padding', '13px 32px'],
    ['border-radius', '8px'],
    ['background-color', 'rgb(43, 171, 137)'],
    ['color', 'rgb(255, 255, 255)'],
    ['font-size', '14px'],
    ['font-weight', '600'],
    ['box-shadow', 'rgba(43, 171, 137, 0.3) 0px 4px 20px 0px'],
  ] as const) {
    await expect(button).toHaveCSS(property, value);
  }
});
