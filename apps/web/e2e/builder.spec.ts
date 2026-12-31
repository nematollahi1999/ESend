// The visual builder inside the web app, in a real browser.
import { expect, test, type Page } from '@playwright/test';
import { makeWorkspace } from '../test/builder-workspace.ts';
import { mailCount, ORIGIN, query, signUp } from '../test/harness.ts';
import { png, upload } from '../test/pictures.ts';

const email = (page: Page) => page.frameLocator('iframe[title="Email preview"]').locator('body');
const settings = (page: Page) => page.getByRole('complementary', { name: 'Settings' });
const palette = (page: Page, name: string) => page.locator('.palette').getByRole('button', { name, exact: true });

/** A script error or a blocked resource must not pass unnoticed. */
function watch(page: Page): string[] {
  const trouble: string[] = [];
  page.on('pageerror', (error) => trouble.push(error.message));
  page.on('console', (message) => void (message.type() === 'error' && trouble.push(message.text())));
  return trouble;
}

/** Signs a new person up and gives the browser their cookies. */
async function signedIn(page: Page) {
  const person = await signUp('builder-browser');
  await page.context().addCookies([...person.jar].map(([name, value]) => ({ name, value, url: ORIGIN })));
  return person;
}

test('sends a signed-out visitor to sign in', async ({ page, request }) => {
  const answer = await request.get('/builder', { maxRedirects: 0 });
  expect([answer.status(), answer.headers().location]).toEqual([303, '/sign-in']);
  await page.goto('/builder#/anything/at-all');
  expect(new URL(page.url()).pathname).toBe('/sign-in');
});

test('builds an email, saves it, reloads and finds it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const person = await signedIn(page);
  const workspace = await makeWorkspace(person, { name: 'Corner Shop' });
  const trouble = watch(page);

  const answer = await page.goto('/builder');
  expect(answer!.headers()['content-security-policy']).toContain("script-src 'self'");
  await expect(page).toHaveTitle('Email builder');
  await expect(page.getByText('No templates yet')).toBeVisible();
  // What only the command line's builder can say or do is not here.
  await expect(page.locator('body')).not.toContainText(/this computer|folder|export|written in code|pnpm/i);
  const home = page.getByRole('link', { name: 'Dashboard' });
  await expect(home).toHaveAttribute('href', '/');

  await page.getByRole('button', { name: 'New template' }).first().click();
  await expect(page.getByRole('dialog')).not.toContainText('folder');
  // The starting points are drawn by the server.
  await expect(page.frameLocator('iframe[title="Blank preview"]').locator('body')).toContainText('Corner Shop');
  await page.getByLabel('Name').fill('order-shipped');
  await page.getByRole('radio', { name: 'Blank' }).check();
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(page).toHaveURL(`${ORIGIN}/builder#/${workspace}/order-shipped`);
  await expect(email(page)).toContainText('Hi Sara,');
  await expect(page.getByRole('button', { name: 'Export' })).toBeVisible();

  await page.locator('.tree').getByRole('button', { name: /^Text Hi/ }).click();
  await palette(page, 'Button').click();
  await settings(page).getByLabel('Link address').fill('https://example.com/orders/7');
  await settings(page).getByLabel('Link address').blur();
  await settings(page).getByRole('textbox', { name: 'Label' }).fill('Track my order');
  await expect(email(page)).toContainText('Track my order');
  await page.getByRole('button', { name: 'Email', exact: true }).click();
  await settings(page).getByRole('textbox', { name: 'Subject' }).fill('Your order is on its way');
  await expect(page.getByTestId('subject')).toHaveText('Your order is on its way');
  await expect(page.getByRole('status')).toHaveText('Unsaved changes');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');

  await page.reload();
  await expect(email(page)).toContainText('Track my order');
  await expect(page.getByTestId('subject')).toHaveText('Your order is on its way');

  // What is in the editor, saved or not, can be sent to one's own address.
  await page.getByRole('button', { name: 'Send test' }).click();
  await expect(page.getByText(`Test email sent to ${person.email}`)).toBeVisible();
  expect(await mailCount(person.email, /^\[Test\] Your order is on its way$/)).toBe(1);
  // It says so about what was sent, so the next change takes the words away.
  await page.getByRole('button', { name: 'Email', exact: true }).click();
  await settings(page).getByRole('textbox', { name: 'Subject' }).fill('Your order has left');
  await expect(page.getByText(`Test email sent to ${person.email}`)).toHaveCount(0);
  await settings(page).getByRole('textbox', { name: 'Subject' }).fill('Your order is on its way');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');

  // The list, whose picture of the email is drawn when the card is seen.
  await page.getByRole('link', { name: 'Templates' }).click();
  await expect(page).toHaveURL(`${ORIGIN}/builder#/${workspace}`);
  await expect(page.getByRole('list', { name: 'Templates' }).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByText('Your order is on its way')).toBeVisible();
  await expect(page.frameLocator('iframe[title="order-shipped thumbnail"]').locator('body')).toContainText('Track my order');
  await expect(page.locator('iframe[title="order-shipped thumbnail"]')).toHaveAttribute('sandbox', '');

  await page.getByRole('link', { name: 'Edit order-shipped' }).click();
  await expect(email(page)).toContainText('Track my order');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Templates' })).toBeVisible();
  await page.goForward();
  await expect(email(page)).toContainText('Track my order');
  // The frame of the preview takes no script.
  await expect(page.locator('iframe[title="Email preview"]')).toHaveAttribute('sandbox', 'allow-same-origin');

  const [row] = await query<{ total: string }>(
    'select count(*) as total from template t join workspace w on w.id = t.workspace_id where w.slug = $1',
    [workspace],
  );
  expect(row!.total).toBe('1');
  expect(trouble).toEqual([]);
});

// The page's security policy and the sandboxed frames both have a say in this.
test('shows an uploaded logo in the preview and in the thumbnail', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const person = await signedIn(page);
  const workspace = await makeWorkspace(person, { name: 'Logo Shop' });
  const image = await upload(person, workspace, png(40, 40));
  const at = (path: string) => `${path}?workspace=${workspace}`;
  const current = (await (await person.request(at('/api/design-system'))).json()) as { designSystem: { brand: object }; revision: string };
  const designSystem = { ...current.designSystem, brand: { ...current.designSystem.brand, logo: { src: image.ref, width: 40, alt: '' } } };
  expect((await person.json('PUT', at('/api/design-system'), { designSystem, variants: [], revision: current.revision })).status).toBe(200);
  expect((await person.json('POST', at('/api/designs'), { name: 'hello', starter: 'blank' })).status).toBe(201);
  const trouble = watch(page);

  /** How wide the picture itself is: nothing, while it has not loaded. */
  const logo = (frame: string) =>
    page
      .frameLocator(`iframe[title="${frame}"]`)
      .locator(`img[src="${image.url}"]`)
      .evaluate((img: HTMLImageElement) => img.naturalWidth);

  await page.goto(`/builder#/${workspace}/hello`);
  await expect.poll(() => logo('Email preview')).toBe(40);
  await page.getByRole('link', { name: 'Templates' }).click();
  await expect.poll(() => logo('hello thumbnail')).toBe(40);
  expect(trouble).toEqual([]);
});

test('says what to do without a workspace, and fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const person = await signedIn(page);
  await page.goto('/builder#/no-such-workspace');
  await expect(page.getByRole('alert')).toContainText('You have no workspaces yet. Make one on the dashboard.');
  await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();

  const workspace = await makeWorkspace(person);
  // An address of a workspace that is someone else's, or gone, shows one's own.
  await page.goto('/builder#/no-such-workspace');
  await page.reload();
  await expect(page.getByText('No templates yet')).toBeVisible();
  const switcher = page.getByRole('button', { name: /^Workspace/ });
  await expect(switcher).toContainText('Shop');
  // Which workspace that is, by the address the list's own link leads to.
  await expect(page.getByRole('link', { name: 'Templates' })).toHaveAttribute('href', `#/${workspace}`);
  await switcher.click();
  await expect(page.getByRole('menuitemradio', { name: 'Shop' })).toBeChecked();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
