// The design system in a real browser: the setup wizard, the design system page, and what
// the email editor takes from them.
import { crc32, deflateSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeWorkspace } from '../test/builder-workspace.ts';
import { ORIGIN, signUp } from '../test/harness.ts';

/** A plain picture of one colour, as a PNG file. */
function picture(name: string, width = 120, height = 40) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    const sum = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const line = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([20, 110, 120]))]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => line)));
  const buffer = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))]);
  return { name, mimeType: 'image/png', buffer };
}

const preview = (page: Page) => page.frameLocator('iframe[title="Design preview"]').locator('body');
const email = (page: Page) => page.frameLocator('iframe[title="Email preview"]').locator('body');
const step = (page: Page, name: string) => page.getByRole('heading', { name, level: 2, exact: true });
const next = (page: Page) => page.getByRole('button', { name: /^(Save and continue|Skip this step)$/ });
/** How far the page is wider than the window. */
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** A script error or a blocked resource must not pass unnoticed. */
function watch(page: Page): string[] {
  const trouble: string[] = [];
  page.on('pageerror', (error) => trouble.push(error.message));
  page.on('console', (message) => void (message.type() === 'error' && trouble.push(message.text())));
  return trouble;
}

async function signedIn(page: Page) {
  const person = await signUp('design-browser');
  await page.context().addCookies([...person.jar].map(([name, value]) => ({ name, value, url: ORIGIN })));
  return person;
}

/** Presses Tab until this has the focus: proof that the keyboard reaches it. */
async function tabTo(page: Page, wanted: Locator) {
  for (let presses = 0; presses < 200; presses++) {
    if (await wanted.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`The keyboard does not reach ${wanted}.`);
}

test('sets up the brand of a new workspace with the wizard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signedIn(page);
  const trouble = watch(page);

  await page.goto('/');
  await page.getByRole('textbox', { name: 'Name' }).fill('Harbour Shop');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  // The server may lead straight to the wizard; otherwise it is one address away.
  // The new workspace's heading is on the dashboard and in the wizard alike.
  await expect(page.getByRole('heading', { name: /Harbour Shop/ }).first()).toBeVisible();
  if (!page.url().includes('~setup')) {
    const builder = await page.getByRole('link', { name: 'Open builder for Harbour Shop' }).getAttribute('href');
    await page.goto(`${builder}/~setup`);
  }
  const workspace = /#\/([^/]+)/.exec(page.url())![1]!;

  await expect(page.getByRole('heading', { name: 'Set up Harbour Shop' })).toBeVisible();
  await expect(step(page, 'Logos')).toBeVisible();
  await expect(preview(page)).toContainText('Harbour Shop');
  await page.getByLabel('Main logo file').setInputFiles(picture('logo.png'));
  await expect(page.getByRole('img', { name: 'Main logo now' })).toBeVisible();
  await expect(preview(page).locator('img[width="120"]').first()).toBeAttached();
  await next(page).click();

  await expect(step(page, 'Colours')).toBeVisible();
  await page.getByRole('textbox', { name: 'Your brand colour', exact: true }).fill('#7a1f5c');
  await page.getByRole('textbox', { name: 'Your brand colour', exact: true }).press('Enter');
  await expect(preview(page).locator('[style*="#7a1f5c" i]').first()).toBeAttached();
  await next(page).click();

  await expect(step(page, 'Fonts')).toBeVisible();
  await page.getByRole('radio', { name: /^Classic/ }).check();
  await next(page).click();

  await expect(step(page, 'Corners and spacing')).toBeVisible();
  await page.getByRole('radio', { name: /^Sharp/ }).check();
  await page.getByRole('radio', { name: /^Compact/ }).check();
  await next(page).click();

  await expect(step(page, 'Links and footer')).toBeVisible();
  await page.getByRole('button', { name: 'X', exact: true }).click();
  await page.getByLabel('Address of link 1').fill('https://x.com/harbour');
  await page.getByLabel('Lines under the brand name').fill('1 Quay Street, Hull');
  await expect(preview(page)).toContainText('1 Quay Street, Hull');
  await next(page).click();

  await expect(step(page, 'Review')).toBeVisible();
  for (const chosen of ['Classic', 'Sharp', 'Compact', '#7a1f5c', '1 Quay Street, Hull']) {
    await expect(page.locator('.summary')).toContainText(chosen);
  }
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await expect(page).toHaveURL(`${ORIGIN}/builder#/${workspace}`);
  await expect(page.getByText('No templates yet')).toBeVisible();

  // It was saved, and can be changed later.
  await page.getByRole('link', { name: 'Design system' }).click();
  await expect(page.getByLabel('Home address')).toBeVisible();
  await page.reload();
  await page.getByRole('navigation', { name: 'Design system' }).getByRole('link', { name: 'Colours' }).click();
  await expect(page.getByRole('textbox', { name: 'Brand colour', exact: true })).toHaveValue('#7a1f5c');
  await expect(preview(page)).toContainText('1 Quay Street, Hull');

  // Every step can be passed over.
  await page.goto(`/builder#/${workspace}/~setup`);
  for (const name of ['Logos', 'Colours', 'Fonts', 'Corners and spacing', 'Links and footer']) {
    await expect(step(page, name)).toBeVisible();
    await page.getByRole('button', { name: 'Skip this step' }).click();
  }
  await expect(step(page, 'Review')).toBeVisible();

  // What is unfinished on one step does not stop another from being skipped.
  const steps = page.getByRole('navigation', { name: 'Setup steps' });
  await steps.getByRole('link', { name: 'Logos' }).click();
  await page.getByLabel('Name of another logo').fill('Small');
  await page.getByRole('button', { name: 'Add logo' }).click();
  await steps.getByRole('link', { name: 'Colours' }).click();
  await page.getByRole('button', { name: 'Skip this step' }).click();
  await expect(step(page, 'Fonts')).toBeVisible();
  // Finishing still asks for it, and the message leads to the value.
  await steps.getByRole('link', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await page.getByRole('alert').getByRole('link', { name: 'Logo small: picture' }).click();
  await expect(step(page, 'Logos')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload Logo small' })).toBeFocused();
  expect(trouble).toEqual([]);
});

test('puts a band of colour behind the header, and takes it away again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const person = await signedIn(page);
  const workspace = await makeWorkspace(person, { name: 'Night Shop' });
  const trouble = watch(page);
  const band = preview(page).locator('[style*="linear-gradient"]');

  await page.goto(`/builder#/${workspace}/~design`);
  await expect(preview(page)).toContainText('Night Shop');
  await expect(band).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Colour behind the header' }).check();
  await expect(band).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Second colour', exact: true }).fill('#123456');
  await page.getByRole('textbox', { name: 'Second colour', exact: true }).press('Enter');
  await expect(band).toHaveAttribute('style', /linear-gradient\(to right top,|linear-gradient\(to top right,/);
  await expect(band).toHaveAttribute('style', /#123456|rgb\(18, 52, 86\)/);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');

  await page.reload();
  await expect(band).toHaveCount(1);
  await page.getByRole('checkbox', { name: 'Colour behind the header' }).uncheck();
  await expect(band).toHaveCount(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');
  expect(trouble).toEqual([]);
});

test('shows a change in the preview without a reload, and keeps it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const person = await signedIn(page);
  const workspace = await makeWorkspace(person, { name: 'Corner Shop' });
  const trouble = watch(page);

  await page.goto(`/builder#/${workspace}/~design`);
  await expect(preview(page)).toContainText('Corner Shop');
  await expect(page.locator('iframe[title="Design preview"]')).toHaveAttribute('sandbox', 'allow-same-origin');
  await page.evaluate(() => Object.assign(window, { stayed: true }));

  await page.getByRole('textbox', { name: 'Brand name' }).fill('Harbour Tea');
  await expect(preview(page)).toContainText('Harbour Tea');
  await expect(page.getByRole('status')).toHaveText('Unsaved changes');
  const sections = page.getByRole('navigation', { name: 'Design system' });
  await sections.getByRole('link', { name: 'Corners and edges' }).click();
  await page.getByRole('spinbutton', { name: 'Button', exact: true }).first().fill('23');
  await page.getByRole('spinbutton', { name: 'Button', exact: true }).first().press('Enter');
  await expect(preview(page).locator('[style*="border-radius: 23px"]').first()).toBeAttached();
  expect(await page.evaluate(() => 'stayed' in window)).toBe(true);

  // A value out of range is said beside it, and nothing is saved.
  await page.getByRole('spinbutton', { name: 'Card', exact: true }).first().fill('900');
  await page.getByRole('spinbutton', { name: 'Card', exact: true }).first().press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Use a number from 0 to 48.' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Not saved' })).toContainText('Corners: Card');
  // The keyboard is taken to the wrong value, then and from the message again.
  await expect(page.getByRole('spinbutton', { name: 'Card', exact: true }).first()).toBeFocused();
  await page.getByRole('button', { name: 'Save' }).focus();
  await page.getByRole('link', { name: 'Corners: Card' }).click();
  await expect(page.getByRole('spinbutton', { name: 'Card', exact: true }).first()).toBeFocused();
  await page.getByRole('spinbutton', { name: 'Card', exact: true }).first().fill('24');
  await page.getByRole('spinbutton', { name: 'Card', exact: true }).first().press('Enter');

  // Leaving with changes asks first.
  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('link', { name: 'Templates' }).click();
  await expect(page).toHaveURL(`${ORIGIN}/builder#/${workspace}/~design/shape`);

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');
  await page.reload();
  await expect(preview(page)).toContainText('Harbour Tea');
  await expect(page.getByRole('spinbutton', { name: 'Button', exact: true }).first()).toHaveValue('23');

  // A value only the server refuses is said beside it, until it is changed.
  await page.route(
    '**/api/design-system?*',
    (route) => route.fulfill({ status: 400, json: { error: '"designSystem.brand.name": This name is taken.' } }),
    { times: 1 },
  );
  await sections.getByRole('link', { name: 'Brand and logos' }).click();
  await page.getByRole('textbox', { name: 'Brand name' }).fill('Harbour Teas');
  await page.getByRole('button', { name: 'Save' }).click();
  const name = page.getByRole('textbox', { name: 'Brand name' });
  await expect(name).toHaveAccessibleDescription(/This name is taken\./);
  await expect(name).toBeFocused();
  await expect(page.getByRole('alert').filter({ hasText: 'Not saved' })).toContainText('Brand name: This name is taken.');
  await name.fill('Harbour Tea');
  await expect(page.getByText('This name is taken.')).toHaveCount(0);
  await sections.getByRole('link', { name: 'Corners and edges' }).click();

  // Somebody else saves while this one is being edited.
  const other = await page.context().newPage();
  await other.goto(`/builder#/${workspace}/~design`);
  await other.getByRole('textbox', { name: 'Brand name' }).fill('Theirs');
  await other.getByRole('button', { name: 'Save' }).click();
  await expect(other.getByRole('status')).toHaveText('Saved');
  await other.close();
  await page.getByRole('spinbutton', { name: 'Button', exact: true }).first().fill('11');
  await page.getByRole('spinbutton', { name: 'Button', exact: true }).first().press('Enter');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toContainText('Somebody else saved');
  await page.getByRole('button', { name: 'Save mine over it' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');
  // The browser notes the refusal itself; nothing else may go wrong.
  expect(trouble.filter((problem) => !/40[09]/.test(problem))).toEqual([]);
});

test('uploads a picture and reorders links with the keyboard alone', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const person = await signedIn(page);
  const workspace = await makeWorkspace(person);
  await page.goto(`/builder#/${workspace}/~design/brand`);
  await expect(page.getByRole('textbox', { name: 'Brand name' })).toBeVisible();

  // Listened for before the key is reached: the browser takes a moment to start watching for a
  // file dialog, and one opened before that is not seen.
  const chooser = page.waitForEvent('filechooser');
  await tabTo(page, page.getByRole('button', { name: 'Upload Main logo' }));
  await page.keyboard.press('Enter');
  await (await chooser).setFiles(picture('mark.png'));
  await expect(page.getByRole('img', { name: 'Main logo now' })).toBeVisible();

  await tabTo(page, page.getByRole('link', { name: 'Links and footer' }));
  await page.keyboard.press('Enter');
  await expect(step(page, 'Links and footer')).toBeFocused();
  for (const [kind, address] of [['X', 'https://x.com/a'], ['GitHub', 'https://github.com/a']]) {
    await tabTo(page, page.getByRole('button', { name: kind, exact: true }));
    await page.keyboard.press('Enter');
    await expect(page.locator(':focus')).toHaveAttribute('type', 'url');
    await page.keyboard.type(address!);
  }
  const names = page.getByRole('list', { name: 'Social links' }).getByRole('listitem').locator('strong');
  await expect(names).toHaveText(['X', 'GitHub']);
  await tabTo(page, page.getByRole('button', { name: 'Move GitHub up' }));
  await page.keyboard.press('Enter');
  await expect(names).toHaveText(['GitHub', 'X']);
  // The keyboard stays with the link that moved.
  await expect(page.locator(':focus')).toHaveAccessibleName('Move GitHub down');
  await page.keyboard.press('Enter');
  await expect(names).toHaveText(['X', 'GitHub']);

  await page.keyboard.press('Control+s');
  await expect(page.getByRole('status')).toHaveText('Saved');
  await page.reload();
  await expect(names).toHaveText(['X', 'GitHub']);

  // Ctrl+S takes what is still being typed in a number box.
  await page.goto(`/builder#/${workspace}/~design/shape`);
  const corner = page.getByRole('spinbutton', { name: 'Card', exact: true }).first();
  await corner.focus();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('7');
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('status')).toHaveText('Saved');
  await page.reload();
  await expect(corner).toHaveValue('7');
});

test('uses a block style, a section, a logo and a picture in an email', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const person = await signedIn(page);
  const workspace = await makeWorkspace(person);
  const trouble = watch(page);

  await page.goto(`/builder#/${workspace}/~design/styles`);
  await page.getByLabel('Block', { exact: true }).selectOption('Button');
  await page.getByLabel('Name', { exact: true }).fill('Square button');
  await page.getByRole('button', { name: 'Create style' }).click();
  const corners = page.getByRole('spinbutton', { name: 'Corners: Button' });
  // A wrong value in a style that was closed again is opened and gone to.
  await corners.fill('900');
  await corners.press('Enter');
  await page.getByRole('button', { name: 'Close Square button' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(corners).toBeFocused();
  await corners.fill('0');
  await corners.press('Enter');
  await expect(preview(page)).toContainText('A button in this style');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');

  await page.goto(`/builder#/${workspace}`);
  await page.getByRole('button', { name: 'New template' }).first().click();
  await page.getByLabel('Name').fill('welcome');
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(email(page)).toContainText('Hi Sara,');
  const settings = page.getByRole('complementary', { name: 'Settings' });

  await page.locator('.tree').getByRole('button', { name: /^Text Hi/ }).click();
  await page.locator('.palette').getByRole('button', { name: 'Button', exact: true }).click();
  await settings.getByLabel('Style').selectOption({ label: 'Square button' });

  await page.locator('.tree').getByRole('button', { name: /^Text Hi/ }).click();
  await settings.getByRole('button', { name: 'Save as section' }).click();
  await page.getByLabel('Section name').fill('Greeting');
  await page.getByRole('button', { name: 'Save section' }).click();
  await page.getByRole('list', { name: 'Saved sections' }).getByRole('button', { name: 'Greeting' }).click();
  await expect(page.locator('.tree').getByRole('button', { name: /^Text Hi/ })).toHaveCount(2);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');

  // A further logo, and a header that shows it.
  await page.goto(`/builder#/${workspace}/~design/brand`);
  await page.getByLabel('Name of another logo').fill('White');
  await page.getByRole('button', { name: 'Add logo' }).click();
  await page.getByLabel('Logo white file').setInputFiles(picture('white.png', 90, 30));
  // Saving before the upload has ended would leave the picture out.
  await expect(page.getByRole('img', { name: 'Logo white now' })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');
  await page.goto(`/builder#/${workspace}/welcome`);
  await page.locator('.tree').getByRole('button', { name: 'Header' }).click();
  await settings.getByLabel('Logo').selectOption('white');
  await expect(email(page).locator('img[width="90"]')).toBeAttached();
  // A picture from the library in an Image block, chosen with the keyboard.
  await page.locator('.tree').getByRole('button', { name: /^Text Hi/ }).first().click();
  await page.locator('.palette').getByRole('button', { name: 'Image', exact: true }).click();
  await tabTo(page, page.getByRole('button', { name: 'Choose from library' }));
  await page.keyboard.press('Enter');
  await tabTo(page, page.getByRole('button', { name: 'Use white.png' }));
  await page.keyboard.press('Enter');
  await expect(settings.getByText('A picture from the library')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose from library' })).toBeFocused();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');

  await page.goto(`/builder#/${workspace}/~design/sections`);
  await expect(page.getByRole('list', { name: 'Saved sections' }).getByRole('listitem')).toHaveCount(1);
  await expect(page.frameLocator('iframe[title="Greeting preview"]').locator('body')).toContainText('Hi ');
  expect(trouble).toEqual([]);
});

test('fits a window 375 px wide', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const person = await signedIn(page);
  const workspace = await makeWorkspace(person, { name: 'A workspace with a really rather long name' });

  for (const [id, name] of [['logos', 'Logos'], ['colours', 'Colours'], ['fonts', 'Fonts'], ['shape', 'Corners and spacing'], ['footer', 'Links and footer'], ['review', 'Review']]) {
    await page.goto(`/builder#/${workspace}/~setup/${id}`);
    await expect(step(page, name!)).toBeVisible();
    expect(await overflow(page), name).toBe(0);
  }
  for (const [id, name] of [['brand', 'Brand and logos'], ['footer', 'Links and footer'], ['colors', 'Colours'], ['fonts', 'Fonts'], ['type', 'Text sizes'], ['spacing', 'Spacing'], ['shape', 'Corners and edges'], ['components', 'Parts'], ['styles', 'Block styles'], ['sections', 'Saved sections'], ['images', 'Pictures']]) {
    await page.goto(`/builder#/${workspace}/~design/${id}`);
    await expect(step(page, name!)).toBeVisible();
    expect(await overflow(page), name).toBe(0);
  }
  // The preview takes the place of the settings.
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('iframe[title="Design preview"]')).toBeVisible();
  await expect(step(page, 'Pictures')).toBeHidden();
  expect(await overflow(page)).toBe(0);

  // And with something on them: logos with long names, links, a style, every value, an error.
  // As long as a name that is kept can be.
  const long = `${'a-picture-with-a-very-long-file-name-'.repeat(3).slice(0, 96)}.png`;
  await page.goto(`/builder#/${workspace}/~design/brand`);
  await page.getByLabel('Main logo file').setInputFiles(picture(long));
  await page.getByLabel('Name of another logo').fill('A further logo with a long name');
  await page.getByRole('button', { name: 'Add logo' }).click();
  expect(await overflow(page), 'logos').toBe(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Not saved' })).toBeVisible();
  expect(await overflow(page), 'the error').toBe(0);
  // On a narrow screen the message is out of sight, so the wrong value is brought into it.
  const upload = page.getByRole('button', { name: /^Upload Logo/ });
  await expect(upload).toBeFocused();
  await expect(upload).toBeInViewport();
  await page.getByRole('button', { name: /^Remove the logo/ }).click();

  await page.goto(`/builder#/${workspace}/~design/footer`);
  await page.getByRole('button', { name: 'LinkedIn', exact: true }).click();
  await page.getByLabel('Address of link 1').fill(`https://linkedin.com/company/${'harbour'.repeat(12)}`);
  await page.getByLabel('Picture of link 1').selectOption('own');
  expect(await overflow(page), 'a link').toBe(0);

  await page.goto(`/builder#/${workspace}/~design/styles`);
  await page.getByLabel('Name', { exact: true }).fill('A style with a rather long name for a button');
  await page.getByRole('button', { name: 'Create style' }).click();
  await expect(page.getByRole('textbox', { name: 'Name of this style' })).toBeVisible();
  expect(await overflow(page), 'a style').toBe(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Saved');

  await page.goto(`/builder#/${workspace}/~setup/shape`);
  for (const summary of await page.locator('details.exact > summary').all()) await summary.click();
  expect(await overflow(page), 'exact values').toBe(0);

  await page.goto(`/builder#/${workspace}/~design/images`);
  await expect(page.getByRole('button', { name: `Delete ${long}` })).toBeVisible();
  expect(await overflow(page), 'the library').toBe(0);

  await page.goto(`/builder#/${workspace}`);
  await page.getByRole('button', { name: 'New template' }).first().click();
  await page.getByRole('textbox', { name: /^Name/ }).fill('narrow');
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(email(page)).toContainText('Hi Sara,');
  await page.locator('.tree').getByRole('button', { name: /^Text Hi/ }).click();
  await page.locator('.palette').getByRole('button', { name: 'Image', exact: true }).click();
  await page.getByRole('button', { name: 'Choose from library' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: `Use ${long}` })).toBeVisible();
  expect(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth), 'the picture dialog').toBe(0);
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
});
