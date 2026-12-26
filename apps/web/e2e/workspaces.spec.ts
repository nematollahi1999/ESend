// What the owner does at the milestone check: make two workspaces in the browser.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ORIGIN, signUp } from '../test/harness.ts';

/** Signs a new person up and gives their cookies to the browser. */
async function signedIn(context: BrowserContext, name: string) {
  const person = await signUp(name);
  await context.addCookies([...person.jar].map(([cookie, value]) => ({ name: cookie, value, url: ORIGIN })));
  return person;
}

async function create(page: Page, name: string) {
  await page.getByRole('textbox', { name: 'Name' }).fill(name);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  // On to setting up the new workspace's look, in the builder, and back from there.
  await expect(page).toHaveURL(/\/builder#\/[a-z0-9-]+\/~setup$/);
  await page.waitForLoadState('networkidle');
  await page.goto('/');
  await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
}

/** How far the page is wider than the window. */
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('a person creates two workspaces and adds a member', async ({ page, context }) => {
  const problems: string[] = [];
  page.on('pageerror', (problem) => problems.push(problem.message));
  page.on('console', (message) => {
    // Until the builder has its setup screen, it takes ~setup for the name of a template.
    // Remove this line with the branch that adds the screen.
    if (/\/api\/designs\/(~|%7E)setup/i.test(message.location().url)) return;
    if (message.type() === 'error') problems.push(message.text());
  });
  const person = await signedIn(context, 'browser');

  await page.goto('/');
  await expect(page.getByText('You have no workspaces yet')).toBeVisible();
  await create(page, 'Harbour Shop');
  // The field is empty again, ready for the next one.
  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('');
  await create(page, 'Meadow Books');
  await expect(page.locator('[data-workspace]')).toHaveCount(2);
  await page.reload();
  await expect(page.locator('[data-workspace]')).toHaveCount(2);

  const builder = page.getByRole('link', { name: 'Open builder for Meadow Books' });
  await expect(builder).toHaveAttribute('href', /^\/builder#\/meadow-books-[0-9a-f]{8}$/);

  await page.getByRole('link', { name: 'Members of Meadow Books' }).click();
  await expect(page.getByRole('heading', { name: 'Members of Meadow Books' })).toBeVisible();
  const email = `friend-${Date.now()}@example.com`;
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Add member' }).click();
  await expect(page.getByRole('status')).toHaveText(`Added ${email}.`);
  const row = page.locator('[data-member]', { hasText: email });
  await expect(row).toContainText('Not used the app yet');

  await row.getByRole('combobox', { name: `Role of ${email}` }).selectOption('owner');
  await row.getByRole('button', { name: `Save role of ${email}` }).click();
  await expect(page.getByRole('status')).toHaveText(`Saved the role of ${email}.`);
  await expect(row.getByRole('combobox')).toHaveValue('owner');

  await row.getByRole('button', { name: `Remove ${email}` }).click();
  await expect(page.locator('[data-member]')).toHaveCount(1);

  // The last owner cannot leave, and is told why where they tried.
  await page.getByRole('button', { name: 'Leave this workspace' }).click();
  await expect(page.locator('[data-member]', { hasText: person.email }).getByRole('alert')).toContainText('needs an owner');
  // The browser notes the refusal itself; nothing else may go wrong.
  expect(problems.filter((problem) => !problem.includes('409'))).toEqual([]);
});

test('the pages fit a window 375 px wide, however long the names', async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Sign up' })).toBeVisible();
  expect(await overflow(page)).toBe(0);

  await signedIn(context, 'a-person-with-a-rather-long-name');
  await page.goto('/');
  await create(page, 'W'.repeat(60));
  expect(await overflow(page)).toBe(0);
  // A refused name, with its message.
  await page.getByRole('textbox', { name: 'Name' }).fill('   ');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await overflow(page)).toBe(0);

  await page.getByRole('link', { name: /^Members of/ }).click();
  const email = `${'long'.repeat(14)}-${Date.now()}@example.com`;
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Add member' }).click();
  await expect(page.locator('[data-member]')).toHaveCount(2);
  expect(await overflow(page)).toBe(0);
});

test('someone who may not see the members is told so, with a way back', async ({ page, context }) => {
  await signedIn(context, 'lost');
  const response = await page.goto('/w/no-such-workspace/members');
  expect(response!.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'There is no such workspace.' })).toBeVisible();
  await page.getByRole('link', { name: 'Your workspaces' }).click();
  await expect(page.getByRole('heading', { name: 'Your workspaces' })).toBeVisible();
});
