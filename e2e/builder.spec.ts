// The visual builder in a real browser: once with the mouse and once with only the keyboard.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { preview, type Preview } from '@mail/cli';
import { stubImages } from './images.ts';

const root = join(import.meta.dirname, '..');
const temporary = mkdtempSync(join(root, 'e2e/.tmp-'));
// A copy of Jump without its templates, and a second app with nothing but a name.
const workspacesDir = join(temporary, 'workspaces');
const templatesDir = join(workspacesDir, 'jump/templates');
let server: Preview;
const trouble: string[] = [];

test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  mkdirSync(templatesDir, { recursive: true });
  for (const file of ['workspace.ts', 'theme.ts', 'starters.ts', 'merge-fields.ts']) {
    cpSync(join(root, 'workspaces/jump', file), join(workspacesDir, 'jump', file));
  }
  mkdirSync(join(workspacesDir, 'plain'));
  writeFileSync(
    join(workspacesDir, 'plain/workspace.ts'),
    "import { defineWorkspace } from '@mail/core/workspace';\nexport default defineWorkspace({ name: 'Plain app' });\n",
  );
  server = await preview({ root, workspacesDir, templatesDir: join(temporary, 'shared'), outDir: join(temporary, 'dist'), log: () => {} }, 0);
});
test.afterAll(async () => {
  await server.close();
  rmSync(temporary, { recursive: true, force: true });
});
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await stubImages(page);
  // A script error or a blocked resource must not pass unnoticed.
  page.on('pageerror', (error) => trouble.push(error.message));
  page.on('console', (message) => {
    // The browser also logs the one request that is meant to be refused.
    const refusal = message.text().includes('status of 409');
    if (message.type() === 'error' && !refusal) trouble.push(message.text());
  });
});

const shot = (page: Page, name: string) => page.screenshot({ path: join(root, 'screenshots', `builder-${name}.png`) });
const email = (page: Page) => page.frameLocator('iframe[title="Email preview"]').locator('body');
const structure = (page: Page) => page.locator('.tree');
const row = (page: Page, name: RegExp) => structure(page).getByRole('button', { name });
const palette = (page: Page, name: string) => page.locator('.palette').getByRole('button', { name, exact: true });
const settings = (page: Page) => page.getByRole('complementary', { name: 'Settings' });
const status = (page: Page) => page.getByRole('status');
const saved = (name: string) => JSON.parse(readFileSync(join(templatesDir, name, 'design.json'), 'utf8'));
const blocksIn = (name: string, section = 1) => saved(name).root.children[section].children.map((n: { block: string }) => n.block);

const newTemplate = (page: Page) => page.getByRole('button', { name: 'New template' }).first();

test('builds an email with the mouse, saves it, reloads it and exports it', async ({ page }) => {
  await page.goto(server.url);
  await expect(page.getByText('No templates yet')).toBeVisible();
  await shot(page, 'empty');
  await newTemplate(page).click();
  await page.getByLabel('Name').fill('order-shipped');
  await page.getByRole('radio', { name: 'Blank' }).check();
  await shot(page, 'home');
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(email(page)).toContainText('Hi Sara,');

  // A new block is shown at once, and what it still needs is said.
  await row(page, /^Text Hi/).click();
  await palette(page, 'Button').click();
  await expect(page.getByRole('list', { name: 'Things to fix' })).toContainText('This button has no link yet.');
  await settings(page).getByLabel('Link address').fill('https://example.com/orders/7');
  await settings(page).getByLabel('Link address').blur();
  await expect(page.getByRole('list', { name: 'Things to fix' })).toHaveCount(0);
  await settings(page).getByRole('textbox', { name: 'Label' }).fill('Track my order');
  await expect(email(page)).toContainText('Track my order');

  // A new data field, inserted from the list in the middle of a sentence.
  await page.getByRole('button', { name: 'Data fields' }).click();
  await settings(page).getByLabel('Field name').fill('order.number');
  await settings(page).getByRole('button', { name: 'Add field' }).click();
  await settings(page).getByLabel('Example value of order.number').fill('A-1001');
  await row(page, /^Text Hi/).click();
  await palette(page, 'Text').click();
  const text = settings(page).getByRole('textbox', { name: 'Text' });
  await text.fill('Your order ');
  await settings(page).getByText('Insert field').click();
  await settings(page).getByRole('button', { name: 'order.number' }).click();
  await page.keyboard.type(' is on its way.');
  await expect(text).toContainText('Your order order.number is on its way.');
  await expect(email(page)).toContainText('Your order A-1001 is on its way.');

  // Reordering with the buttons in the structure list, and undo.
  await row(page, /^Button/).click();
  await structure(page).getByRole('button', { name: 'Move Button up' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Redo' }).click();

  // Clicking the email selects the block, and dragging moves it.
  await page.locator('[data-box="1.0"]').click();
  await expect(settings(page).getByRole('heading', { name: 'Heading' })).toBeVisible();
  await palette(page, 'Divider').dragTo(page.locator('[data-box="1.0"]'), { targetPosition: { x: 20, y: 2 } });
  await expect(row(page, /^Divider/)).toHaveAttribute('aria-current', 'true');
  await row(page, /^Divider/).dragTo(row(page, /^Heading/), { targetPosition: { x: 20, y: 24 } });

  await expect(status(page)).toHaveText('Unsaved changes');
  // The divider is drawn, and its click area is on it, before looking.
  await expect(email(page).locator('td.border-t, td[style*="border-top"]')).not.toHaveCount(0);
  await expect(page.locator('[data-box="1.1"]')).toHaveClass(/selected/);
  await shot(page, 'editor');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(status(page)).toHaveText('Saved');
  expect(blocksIn('order-shipped')).toEqual(['Heading', 'Divider', 'Text', 'Button', 'Text']);

  await page.reload();
  await expect(email(page)).toContainText('Your order A-1001 is on its way.');
  await expect(email(page)).toContainText('Track my order');
  await expect(row(page, /^Divider/)).toBeVisible();

  await page.getByRole('button', { name: 'Mobile' }).click();
  await expect(page.locator('iframe[title="Email preview"]')).toHaveJSProperty('offsetWidth', 375);
  await shot(page, 'mobile');

  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('button', { name: 'Save and export' }).click();
  await expect(page.getByRole('textbox', { name: 'email.html' })).toHaveValue(/\{\{order\.number\}\}/);
  await shot(page, 'export');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy email.html' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('{{order.number}}');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download subject.txt' }).click();
  expect((await download).suggestedFilename()).toBe('order-shipped-handlebars-subject.txt');
});

test('starts from the invoice, with columns, a condition and a list table', async ({ page }) => {
  await page.goto(server.url);
  await newTemplate(page).click();
  await page.getByLabel('Name').fill('invoice-visual');
  await page.getByRole('radio', { name: 'Invoice with a list of items' }).check();
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(email(page)).toContainText('Please pay it by 5 January 2027.');

  await row(page, /^Condition/).click();
  await settings(page).getByRole('button', { name: 'Show the other part' }).click();
  await expect(email(page)).toContainText('This invoice is paid. Thank you.');

  await row(page, /^Table items/).click();
  await shot(page, 'list-table');
  await settings(page).getByLabel('Column 2 title').fill('Price');
  await expect(email(page)).toContainText('Price');

  await row(page, /^Columns/).click();
  await settings(page).getByLabel('Layout').selectOption({ label: 'Three columns' });
  await expect(structure(page).getByRole('button', { name: /^Column$/ })).toHaveCount(3);
  await expect(email(page)).toContainText('Empty column');
  await expect(page.locator('[data-box]').first()).toBeAttached();

  await page.getByRole('button', { name: 'Data fields' }).click();
  await expect(settings(page).getByRole('button', { name: 'Delete field invoice.number' })).toBeDisabled();
  await shot(page, 'data');

  // Leaving with unsaved changes asks first.
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('link', { name: 'Templates', exact: true }).click();
  await expect(row(page, /^Columns/)).toBeVisible();
});

/** Presses Tab until the wanted element has the focus, as a person without a mouse would. */
async function tabTo(page: Page, wanted: Locator, back = false) {
  for (let i = 0; i < 200; i++) {
    if (await wanted.evaluate((element) => element === document.activeElement).catch(() => false)) return;
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  throw new Error(`Could not reach ${wanted} with the Tab key.`);
}

test('does the same with the keyboard only', async ({ page }) => {
  const press = async (wanted: Locator, key = 'Enter', back = false) => {
    await tabTo(page, wanted, back);
    await page.keyboard.press(key);
  };
  await page.goto(server.url);
  await press(newTemplate(page));
  await expect(page.getByLabel('Name')).toBeFocused();
  await page.keyboard.type('keyboard-only');
  await press(page.getByRole('button', { name: 'Create template' }));
  await expect(email(page)).toContainText('Hi Sara,');

  await press(row(page, /^Text Hi/));
  await press(palette(page, 'Text'), 'Enter', true);
  const text = settings(page).getByRole('textbox', { name: 'Text' });
  await tabTo(page, text);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Dear ');
  await press(settings(page).locator('summary'));
  await press(settings(page).getByRole('button', { name: 'customer.firstName' }));
  await page.keyboard.type(', thank you.');
  await expect(email(page)).toContainText('Dear Sara, thank you.');

  // Move the new block to the top of its section, then a choice from a list.
  const added = row(page, /^Text Dear/);
  await tabTo(page, added, true);
  await page.keyboard.press('Alt+ArrowUp');
  await expect(added).toBeFocused();
  await press(structure(page).getByRole('button', { name: 'Move Text up' }));
  await tabTo(page, settings(page).getByLabel('Style'));
  await page.keyboard.press('ArrowDown');

  await press(palette(page, 'Divider'), 'Enter', true);
  await press(row(page, /^Divider/));
  await page.keyboard.press('Delete');
  await expect(row(page, /^Divider/)).toHaveCount(0);

  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved');
  expect(blocksIn('keyboard-only')).toEqual(['Text', 'Heading', 'Text']);
  expect(saved('keyboard-only').root.children[1].children[0].props.variant).toBe('strong');

  await page.reload();
  await expect(email(page)).toContainText('Dear Sara, thank you.');
  await press(page.getByRole('button', { name: 'Export' }));
  await press(page.getByRole('button', { name: 'Save and export' }));
  await expect(page.getByRole('textbox', { name: 'email.html' })).toHaveValue(/\{\{customer\.firstName\}\}/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

async function create(page: Page, name: string) {
  await page.goto(server.url);
  await newTemplate(page).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(email(page)).toContainText('Hi Sara,');
}

test('shows the settings of the block that was already selected', async ({ page }) => {
  await create(page, 'same-block');
  await row(page, /^Text Hi/).click();
  await page.getByRole('button', { name: 'Data fields' }).click();
  await row(page, /^Text Hi/).click();
  await expect(settings(page).getByRole('heading', { name: 'Text' })).toBeVisible();

  await page.getByRole('button', { name: 'Data fields' }).click();
  await page.locator('[data-box="1.1"]').click();
  await expect(settings(page).getByRole('heading', { name: 'Text' })).toBeVisible();

  // With nothing selected, the Block tab says what to do.
  await page.reload();
  await page.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(settings(page)).toContainText('Click a block');
});

test('saves what is still being typed', async ({ page }) => {
  await create(page, 'typing');
  await row(page, /^Text Hi/).click();
  await palette(page, 'Button').click();
  await settings(page).getByLabel('Link address').fill('https://example.com/typed');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved');
  expect(saved('typing').root.children[1].children[2].props.link).toEqual({ url: 'https://example.com/typed' });
  await expect(settings(page).getByLabel('Link address')).toBeFocused();

  // Leaving while still typing is noticed too.
  await settings(page).getByLabel('Link address').fill('https://example.com/other');
  let asked = '';
  page.once('dialog', (dialog) => {
    asked = dialog.type();
    void dialog.dismiss();
  });
  await page.evaluate(() => (location.hash = '#/'));
  await expect.poll(() => asked).toBe('confirm');
});

test('fills either part of a new condition', async ({ page }) => {
  await create(page, 'condition');
  await page.getByRole('button', { name: 'Data fields' }).click();
  await settings(page).getByLabel('Field name').fill('paid');
  await settings(page).getByLabel('Type').selectOption({ label: 'True/false' });
  await settings(page).getByRole('button', { name: 'Add field' }).click();
  await row(page, /^Text Hi/).click();
  await palette(page, 'Condition').click();

  const otherwise = row(page, /^Empty.*otherwise/);
  await otherwise.press('Enter');
  await palette(page, 'Text').click();
  await settings(page).getByRole('textbox', { name: 'Text' }).fill('Not paid yet.');
  await expect(email(page)).toContainText('Not paid yet.');
  await shot(page, 'condition');

  // And by dragging onto the other part.
  await palette(page, 'Divider').dragTo(row(page, /^Empty.*when true/));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(status(page)).toHaveText('Saved');
  const condition = saved('condition').root.children[1].children[2];
  expect(condition.otherwise.map((n: { block: string }) => n.block)).toEqual(['Text']);
  expect(condition.children.map((n: { block: string }) => n.block)).toEqual(['Divider']);
});

test('finds templates on the dashboard', async ({ page }) => {
  cpSync(join(root, 'workspaces/jump/templates/invoice'), join(templatesDir, 'invoice'), { recursive: true });
  await page.goto(server.url);
  const cards = page.getByRole('list', { name: 'Templates' }).getByRole('listitem');
  const card = (name: string) => cards.filter({ has: page.getByRole('heading', { name, exact: true }) });

  await expect(card('order-shipped')).toContainText('Your subject');
  await expect(card('order-shipped')).toContainText('Visual');
  await expect(card('invoice')).toContainText('Invoice {invoice.number} from OperaVPS');
  await expect(card('invoice')).toContainText('Code');
  // The pictures are the emails themselves.
  await expect(card('invoice').frameLocator('iframe').locator('body')).toContainText('Hi Sara,');
  const all = await cards.count();
  await shot(page, 'dashboard');

  // By subject, which the coded invoice shares with the visual one, and then by name.
  await page.getByRole('searchbox', { name: 'Search templates' }).fill('invoice {');
  await expect(cards).toHaveCount(2);
  await page.getByRole('searchbox', { name: 'Search templates' }).fill('invoice-vis');
  await expect(cards).toHaveCount(1);
  await page.getByRole('searchbox', { name: 'Search templates' }).fill('nothing like this');
  await expect(page.getByText('No template matches')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(cards).toHaveCount(all);

  await page.getByRole('button', { name: /^Written in code/ }).click();
  await expect(cards).toHaveCount(1);
  await expect(card('invoice').getByRole('link', { name: 'Preview invoice' })).toHaveAttribute('href', '/preview?t=invoice&workspace=jump');
  await page.getByRole('button', { name: /^All templates/ }).click();

  // The whole card opens the template.
  await card('order-shipped').click();
  await expect(email(page)).toContainText('Your order A-1001 is on its way.');
});

test('closes the new template dialog without making anything', async ({ page }) => {
  await page.goto(server.url);
  await newTemplate(page).click();
  const dialog = page.getByRole('dialog', { name: 'New template' });
  await expect(dialog.getByRole('radio')).toHaveCount(6);
  await expect(dialog.getByRole('radio', { name: 'Blank' })).toBeChecked();
  await shot(page, 'new');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(newTemplate(page)).toBeFocused();

  await newTemplate(page).click();
  await page.getByLabel('Name').fill('order-shipped');
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(dialog.getByRole('alert')).toContainText('already exists');
});

test('makes the data field that a table of a list or a condition needs', async ({ page }) => {
  await create(page, 'needs-fields');

  // A new template has no list. The panel says what one is and makes one.
  await row(page, /^Text Hi/).click();
  await palette(page, 'Table').click();
  await settings(page).getByRole('combobox', { name: 'Rows' }).selectOption({ label: 'One for each entry of a list' });
  await expect(settings(page)).toContainText('such as the lines of an invoice');
  await settings(page).getByRole('button', { name: 'Create a sample list' }).click();
  await expect(email(page)).toContainText('Additional IP address');
  await expect(page.getByText('Choose which list this table shows.')).toHaveCount(0);
  await expect(settings(page).getByRole('combobox', { name: /^List/ })).toHaveValue('items');

  // One step to undo, and to do again.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(settings(page).getByRole('button', { name: 'Create a sample list' })).toBeVisible();
  await page.getByRole('button', { name: 'Redo' }).click();

  await palette(page, 'Condition').click();
  await settings(page).getByRole('button', { name: 'Create a true/false field' }).click();
  await expect(settings(page).getByLabel('True/false field')).toHaveValue('show_this');

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(status(page)).toHaveText('Saved');
  expect(saved('needs-fields').fields.map((f: { name: string }) => f.name)).toEqual(['customer.firstName', 'items', 'show_this']);
});

test('adds columns to a table, aligns them and styles a cell', async ({ page }) => {
  await create(page, 'table');
  await row(page, /^Text Hi/).click();
  await palette(page, 'Table').click();
  await settings(page).getByRole('button', { name: 'Add column' }).click();
  await settings(page).getByLabel('Column 1 title').fill('Plan');
  await settings(page).getByLabel('Column 3 title').fill('Price');
  await settings(page).getByLabel('Column 3 alignment').selectOption('right');
  await settings(page).getByRole('textbox', { name: 'Row 1, Price' }).fill('$9.00');
  await settings(page).getByRole('button', { name: 'Add row' }).click();
  await settings(page).getByRole('textbox', { name: 'Row 2, Plan' }).fill('Backups');
  await settings(page).getByText('Style and link of Row 2, Plan').click();
  await settings(page).getByLabel('Row 2, Plan style').selectOption({ label: 'Brand colour' });
  await expect(email(page).getByRole('columnheader', { name: 'Price' })).toHaveCSS('text-align', 'right');
  await expect(email(page).getByRole('cell', { name: 'Backups', exact: true })).toHaveCSS('font-weight', '700');
  await shot(page, 'table');

  await settings(page).getByRole('button', { name: 'Remove column 2' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(status(page)).toHaveText('Saved');
  const table = saved('table').root.children[1].children[2].props;
  expect(table.columns.map((c: { label?: string }) => c.label)).toEqual(['Plan', 'Price']);
  expect(table.rows.map((r: { cells: unknown[] }) => r.cells.length)).toEqual([2, 2]);
});

test('keeps each workspace to its own templates and look', async ({ page }) => {
  await create(page, 'house-style');
  await expect(email(page)).toContainText('OPERAVPS');

  await page.getByRole('link', { name: 'Templates', exact: true }).click();
  await page.getByRole('combobox', { name: 'Workspace' }).selectOption({ label: 'Plain app' });
  await expect(page.getByText('No templates yet')).toBeVisible();
  await newTemplate(page).click();
  // Another app has none of Jump's starting points.
  await expect(page.getByRole('dialog').getByRole('radio')).toHaveCount(3);
  await page.getByLabel('Name').fill('welcome');
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(email(page)).toContainText('Plain app');
  await expect(email(page)).not.toContainText('OPERAVPS');
  await shot(page, 'plain-workspace');
  expect(JSON.parse(readFileSync(join(workspacesDir, 'plain/templates/welcome/design.json'), 'utf8')).title).toBe('New email');

  await page.reload();
  await expect(email(page)).toContainText('Plain app');
  await page.getByRole('link', { name: 'Templates', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Workspace' })).toHaveValue('plain');
  await expect(page.getByRole('list', { name: 'Templates' }).getByRole('listitem')).toHaveCount(1);
});

const merge = (page: Page) => page.getByRole('region', { name: 'Merge fields' });
const mergeGroup = (page: Page, name: string) => merge(page).locator('summary', { hasText: name });
const mergeButton = (page: Page, field: string) => merge(page).locator('li button', { has: page.getByText(field, { exact: true }) });
const declared = (name: string) => saved(name).fields.map((f: { name: string }) => f.name);

async function save(page: Page) {
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(status(page)).toHaveText('Saved');
}

/** The cursor after the first `count` characters of the focused text. */
async function cursorAfter(page: Page, count: number) {
  await page.keyboard.press('Home');
  for (let i = 0; i < count; i++) await page.keyboard.press('ArrowRight');
}

test('puts a merge field where the cursor is, as one step to undo', async ({ page }) => {
  await create(page, 'merge-text');
  await row(page, /^Text Hi/).click();
  await palette(page, 'Text').click();
  const text = settings(page).getByRole('textbox', { name: 'Text' });
  await text.fill('Due  in full.');
  await cursorAfter(page, 4);
  await mergeGroup(page, 'Invoice').click();
  await mergeButton(page, 'invoice_date_due').click();
  await expect(text).toHaveText('Due invoice_date_due in full.');
  await expect(email(page)).toContainText('Due 5 January 2027 in full.');
  // The cursor is behind the field, so typing goes on from there.
  await page.keyboard.type('!');
  await expect(text).toHaveText('Due invoice_date_due! in full.');
  await shot(page, 'merge-fields');

  // One step takes away the "!", the next the field and its declaration, and no typing.
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(text).toHaveText('Due  in full.');
  await page.getByRole('button', { name: 'Data fields' }).click();
  await expect(settings(page).getByRole('button', { name: 'Delete field invoice_date_due' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(settings(page).getByRole('button', { name: 'Delete field invoice_date_due' })).toBeVisible();

  // The search box takes the cursor away; the field still goes where it was.
  await row(page, /^Text Due/).click();
  await text.click();
  await cursorAfter(page, 0);
  await merge(page).getByRole('searchbox').fill('first name');
  await mergeButton(page, 'client_first_name').click();
  await expect(text).toHaveText('client_first_nameDue invoice_date_due in full.');

  // And the menu under the text offers them too.
  await settings(page).getByText('Insert field').click();
  await settings(page).getByRole('button', { name: 'invoice_num', exact: true }).click();
  await expect(text).toContainText('invoice_num');

  await save(page);
  expect(declared('merge-text')).toEqual(['customer.firstName', 'invoice_date_due', 'client_first_name', 'invoice_num']);
  await page.reload();
  await expect(email(page)).toContainText('Sara1042Due 5 January 2027 in full.');
});

test('says why a merge field did not go in', async ({ page }) => {
  await create(page, 'merge-refused');
  await page.getByRole('button', { name: 'Data fields' }).click();
  await settings(page).getByLabel('Field name').fill('invoice_num');
  await settings(page).getByLabel('Type').selectOption({ label: 'True/false' });
  await settings(page).getByRole('button', { name: 'Add field' }).click();

  // The text that had the cursor is no longer shown, so nothing may go into it.
  await row(page, /^Text Hi/).click();
  const text = settings(page).getByRole('textbox', { name: 'Text' });
  await text.click();
  await row(page, /^Heading/).click();
  await mergeGroup(page, 'Client').click();
  await mergeButton(page, 'client_last_name').click();
  await expect(merge(page)).toContainText('Click into a text first');

  await row(page, /^Text Hi/).click();
  await text.click();
  const before = await text.textContent();
  await mergeGroup(page, 'Invoice').click();
  await mergeButton(page, 'invoice_num').click();
  await expect(merge(page)).toContainText('"invoice_num" is already');
  await expect(text).toHaveText(before!);

  await save(page);
  expect(declared('merge-refused')).toEqual(['customer.firstName', 'invoice_num']);

  await merge(page).getByRole('searchbox').fill('nothing like this');
  await expect(merge(page)).toContainText('No field matches');
});

test('offers the app’s fields for a link, a list and a condition', async ({ page }) => {
  await create(page, 'merge-blocks');
  await row(page, /^Text Hi/).click();
  await palette(page, 'Button').click();
  const link = settings(page).getByRole('combobox', { name: 'Link' });
  await link.selectOption('invoice_url');
  await expect(link).toHaveValue('invoice_url');
  await expect(page.getByText('This button has no link yet.')).toHaveCount(0);

  await palette(page, 'Table').click();
  await settings(page).getByRole('combobox', { name: 'Rows' }).selectOption({ label: 'One for each entry of a list' });
  await settings(page).getByLabel('Or a list your app sends').selectOption('invoice_items');
  await expect(settings(page).getByRole('combobox', { name: /^List/ })).toHaveValue('invoice_items');
  await expect(settings(page).getByLabel('Column 1 title')).toHaveValue('Description');
  await expect(email(page)).toContainText('Additional IP address');

  // A second click on the list the table already shows keeps the columns as they were set.
  await settings(page).getByLabel('Column 2 alignment').selectOption('right');
  await mergeGroup(page, 'Invoice').click();
  await mergeButton(page, 'invoice_items').click();
  await expect(settings(page).getByLabel('Column 2 alignment')).toHaveValue('right');

  await palette(page, 'Condition').click();
  await settings(page).getByLabel('Or one your app sends').selectOption('is_root_user');
  await expect(settings(page).getByLabel('True/false field')).toHaveValue('is_root_user');

  // From the list on the right, into the table that is selected.
  await palette(page, 'Table').click();
  await settings(page).getByRole('combobox', { name: 'Rows' }).selectOption({ label: 'One for each entry of a list' });
  await settings(page).getByRole('combobox', { name: /^List/ }).selectOption('');
  await mergeButton(page, 'invoice_items').click();
  await expect(settings(page).getByRole('combobox', { name: /^List/ })).toHaveValue('invoice_items');

  await save(page);
  expect(declared('merge-blocks')).toEqual(['customer.firstName', 'invoice_url', 'invoice_items', 'is_root_user']);
  await page.reload();
  await expect(email(page)).toContainText('Additional IP address');
});

test('made no script errors', () => {
  expect(trouble).toEqual([]);
});
