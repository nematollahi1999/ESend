// One whole sign-up in a real browser, on a phone's width, with and without JavaScript.
import { expect, test, type Page } from '@playwright/test';
import { linkFor, newAddress, ORIGIN, PASSWORD } from '../test/harness.ts';

const fits = async (page: Page) => {
  const { wide, room } = await page.evaluate(() => ({
    wide: document.documentElement.scrollWidth,
    room: document.documentElement.clientWidth,
  }));
  expect(wide, `${page.url()} is wider than the screen`).toBeLessThanOrEqual(room);
};
const session = async (page: Page) => (await page.request.get('/api/session')).json();

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
    test.use({ javaScriptEnabled, viewport: { width: 375, height: 740 } });

    test('a person signs up, confirms their address, signs out and in again', async ({ page }) => {
      const refused: string[] = [];
      page.on('console', (message) => {
        // A page that answers no, as to an unconfirmed address, is logged this way too.
        if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) refused.push(message.text());
      });
      page.on('pageerror', (error) => refused.push(error.message));
      page.on('response', (response) => {
        if (response.status() >= 400 && /\/(assets|builder)\//.test(response.url())) refused.push(`${response.status()} for a file of the app`);
      });
      // As long as addresses often are, with nowhere to break.
      const email = newAddress('a.long.address.indeed');

      await page.goto('/sign-up');
      await fits(page);
      await page.getByLabel('Your name').fill('A person');
      await page.getByLabel('Email address').fill(email);
      await page.getByRole('button', { name: 'Create account' }).click();
      await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
      await fits(page);

      // Before confirming there is no password, so signing in does not work.
      await page.goto('/sign-in');
      await fits(page);
      await page.getByLabel('Email address').fill(email);
      await page.getByLabel('Password').fill(PASSWORD);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page.getByRole('alert')).toContainText('not right');
      await fits(page);
      await page.getByRole('link', { name: /confirm your address/ }).click();
      await expect(page.getByRole('heading', { name: 'Forgotten your password?' })).toBeVisible();
      await page.getByLabel('Email address').fill(email);
      await page.getByRole('button', { name: 'Send the link' }).click();
      await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
      await fits(page);

      await page.goto(await linkFor(email, /Confirm your email/));
      await expect(page.getByRole('heading', { name: 'Choose your password' })).toBeVisible();
      await fits(page);
      await page.getByLabel('Password').fill(PASSWORD);
      await page.getByRole('button', { name: 'Save the password' }).click();
      await expect(page).toHaveURL(`${ORIGIN}/`);
      expect((await session(page)).user).toMatchObject({ email, emailVerified: true });

      // A page of the site, for its header and the sign-out button in it.
      await page.goto('/forgot-password');
      await expect(page.getByText(email)).toBeVisible();
      await fits(page);
      await page.getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(`${ORIGIN}/sign-in`);
      expect(await session(page)).toBeNull();

      await page.getByLabel('Email address').fill(email);
      await page.getByLabel('Password').fill(PASSWORD);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page).toHaveURL(`${ORIGIN}/`);
      expect((await session(page)).user.email).toBe(email);

      await page.goto('/reset-password?error=INVALID_TOKEN');
      await fits(page);
      // Nothing was refused by the page's security policy, and nothing failed in the browser.
      expect(refused).toEqual([]);
    });
  });
}
