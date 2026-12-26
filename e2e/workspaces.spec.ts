// The template that both workspaces share, in each of their looks, on a phone and in a wide
// window. Nothing may overflow sideways.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { exportCommand } from '@mail/cli';
import jump from '../workspaces/jump/workspace.ts';
import meadow from '../workspaces/meadow/workspace.ts';
import { stubImages } from './images.ts';

const root = join(import.meta.dirname, '..');
const temporary = mkdtempSync(join(root, 'e2e/.tmp-'));
const SHARED = 'order-confirmation';
const WORKSPACES = { jump, meadow };
const html: Partial<Record<keyof typeof WORKSPACES, string>> = {};

test.beforeAll(async () => {
  test.setTimeout(120_000);
  for (const id of ['jump', 'meadow'] as const) {
    // Through the workspace, so that a template it no longer shares is not found.
    expect(WORKSPACES[id].shared).toContain(SHARED);
    const code = await exportCommand({ root, outDir: temporary, log: () => {} }, `${id}/${SHARED}`, { target: 'html' });
    expect(code).toBe(0);
    html[id] = readFileSync(join(temporary, 'exports', id, SHARED, 'html/email.html'), 'utf8');
  }
});
test.afterAll(() => rmSync(temporary, { recursive: true, force: true }));

for (const id of ['jump', 'meadow'] as const) {
  for (const width of [375, 700]) {
    test(`the shared template in ${id} at ${width}px`, async ({ page }) => {
      await stubImages(page);
      await page.setViewportSize({ width, height: 800 });
      await page.setContent(html[id]!);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.screenshot({ path: join(root, 'screenshots', `workspaces-${id}-${width}.png`), fullPage: true });

      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      // A table grows to fit what is in it, so the email must also be no wider than designed.
      const email = page.locator('table[style*="max-width"]').first();
      expect((await email.boundingBox())!.width).toBeLessThanOrEqual(WORKSPACES[id].designSystem!.spacing!.emailWidth!);

      // A price is one word: it is never broken across two lines.
      for (const price of ['$18.00', '$32.00', '$4.00', '$54.00']) {
        const lines = await page.getByText(price, { exact: true }).first().evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
        });
        expect(lines, price).toBe(1);
      }
    });
  }
}

test('every word in meadow can be read', async ({ page }) => {
  await page.setContent(html.meadow!);
  // Each piece of text against the nearest colour painted behind it.
  const faint = await page.evaluate(() => {
    const light = (colour: string) => {
      const [r, g, b] = colour.match(/[\d.]+/g)!.slice(0, 3).map((part) => {
        const c = Number(part) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const behind = (element: Element | null): string => {
      if (!element) return 'rgb(255, 255, 255)';
      const colour = getComputedStyle(element).backgroundColor;
      return colour === 'rgba(0, 0, 0, 0)' ? behind(element.parentElement) : colour;
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const out: string[] = [];
    let seen = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement!;
      // The preview line of the inbox is never drawn.
      if (!node.textContent!.trim() || !element.checkVisibility() || element.closest('[style*="display: none"]')) continue;
      seen++;
      const [high, low] = [light(getComputedStyle(element).color), light(behind(element))].toSorted((a, b) => b - a);
      const ratio = (high! + 0.05) / (low! + 0.05);
      if (ratio < 4.5) out.push(`${ratio.toFixed(2)}: ${node.textContent!.trim()}`);
    }
    return { seen, out };
  });
  expect(faint.seen).toBeGreaterThan(40);
  expect(faint.out).toEqual([]);
});
