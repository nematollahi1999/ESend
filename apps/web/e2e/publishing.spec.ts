// Publishing, going back, exports and keys, in a real browser.
import { expect, test, type Page } from '@playwright/test';
import { makeWorkspace } from '../test/builder-workspace.ts';
import { ORIGIN, signUp } from '../test/harness.ts';

const settings = (page: Page) => page.getByRole('complementary', { name: 'Settings' });
const dialog = (page: Page) => page.getByRole('dialog');

function watch(page: Page): string[] {
  const trouble: string[] = [];
  page.on('pageerror', (error) => trouble.push(error.message));
  page.on('console', (message) => void (message.type() === 'error' && trouble.push(message.text())));
  return trouble;
}

test('publishes, goes back, exports, and is asked for by an app with its key', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const person = await signUp('publisher-browser');
  await page.context().addCookies([...person.jar].map(([name, value]) => ({ name, value, url: ORIGIN })));
  const workspace = await makeWorkspace(person, { name: 'Harbour Books' });
  expect((await person.json('POST', `/api/designs?workspace=${workspace}`, { name: 'receipt', starter: 'receipt' })).status).toBe(201);
  const trouble = watch(page);

  await page.goto(`/builder#/${workspace}/receipt`);
  // Versions are numbered by publishing, so there is no box to type one into.
  await page.getByRole('button', { name: 'Email', exact: true }).click();
  await expect(settings(page).getByRole('textbox', { name: 'Subject' })).toBeVisible();
  await expect(settings(page).getByRole('textbox', { name: 'Version' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Export' }).click();
  await expect(dialog(page)).toContainText('Publish this template first');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(dialog(page)).toContainText('Not published yet');
  await dialog(page).getByRole('button', { name: 'Save and publish' }).click();
  await expect(dialog(page)).toContainText('Published 1.0.0.');
  await dialog(page).getByRole('button', { name: 'Close' }).click();

  // What is typed and not yet saved is published too: publishing saves first.
  await settings(page).getByRole('textbox', { name: 'Subject' }).fill('Thanks for your order');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Save and publish' }).click();
  await expect(dialog(page)).toContainText('Published 1.1.0.');
  const versions = dialog(page).getByRole('list', { name: 'Published versions' }).getByRole('listitem');
  await expect(versions).toHaveCount(2);
  await expect(versions.first()).toContainText('1.1.0');
  await expect(versions.first()).toContainText('Live');

  // Going back asks once more, because apps are sent it at once.
  await dialog(page).getByRole('button', { name: 'Publish 1.0.0 again' }).click();
  await dialog(page).getByRole('button', { name: 'Yes, publish 1.0.0 again' }).click();
  await expect(dialog(page)).toContainText('Published 1.2.0.');
  await expect(versions).toHaveCount(3);
  await dialog(page).getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Export' }).click();
  await expect(dialog(page).getByLabel('Version')).toHaveValue('1.2.0');
  await dialog(page).getByLabel('Format').selectOption('handlebars');
  await dialog(page).getByRole('button', { name: 'Export', exact: true }).click();
  await expect(dialog(page).getByRole('textbox', { name: 'email.html' })).toHaveValue(/\{\{customer\.firstName\}\}/);
  const download = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: 'Download email.html' }).click();
  expect((await download).suggestedFilename()).toBe('receipt-1.2.0-handlebars-email.html');
  await page.keyboard.press('Escape');

  await page.goto('/');
  await page.getByRole('link', { name: 'API keys of Harbour Books' }).click();
  await page.getByLabel('Name').fill('Our website');
  await page.getByRole('button', { name: 'Make key' }).click();
  const key = (await page.locator('[data-key]').textContent())!.trim();
  const answer = await request.post(`${ORIGIN}/api/v1/templates/receipt/render`, {
    headers: { authorization: `Bearer ${key}` },
    data: { data: { customer: { firstName: 'Ada' }, payment: { total: '$5.00', date: 'today', method: 'card', receiptUrl: 'https://example.com/r' }, items: [] } },
  });
  expect(answer.status()).toBe(200);
  expect(await answer.json()).toMatchObject({ version: '1.2.0', subject: 'Your receipt for $5.00' });
  await page.getByRole('button', { name: 'Revoke Our website' }).click();
  await expect(page.getByRole('status')).toHaveText('Revoked the key.');

  await page.setViewportSize({ width: 375, height: 800 });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.goto(`/builder#/${workspace}/receipt`);
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(versions).toHaveCount(3);
  expect(await overflow()).toBeLessThanOrEqual(0);
  expect(await dialog(page).evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
  expect(trouble).toEqual([]);
});
