// The visual builder in a real browser: once with the mouse and once with only the keyboard.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { preview, type Preview } from '@mail/cli';
import { stubImages } from './images.ts';

const root = join(import.meta.dirname, '..');
const temporary = mkdtempSync(join(root, 'e2e/.tmp-'));
// A copy of Jump without its templates, and a second app with a name and two saved styles.
const workspacesDir = join(temporary, 'workspaces');
const templatesDir = join(workspacesDir, 'jump/templates');
let server: Preview;
const trouble: string[] = [];

test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  mkdirSync(templatesDir, { recursive: true });
  for (const file of ['workspace.ts', 'design-system.ts', 'starters.ts', 'merge-fields.ts']) {
    cpSync(join(root, 'workspaces/jump', file), join(workspacesDir, 'jump', file));
  }
  // Nor the ones it shares with other apps.
  const settings = join(workspacesDir, 'jump/workspace.ts');
  writeFileSync(settings, readFileSync(settings, 'utf8').replace(/^ *shared: .*\n/m, ''));
  mkdirSync(join(workspacesDir, 'plain'));
  writeFileSync(
    join(workspacesDir, 'plain/workspace.ts'),
    `import { defineWorkspace } from '@mail/core/workspace';
export default defineWorkspace({
  name: 'Plain app',
  variants: [
    { block: 'Button', name: 'pill', label: 'Pill', base: 'secondary', style: { shape: { radius: { button: 29 } } } },
    { block: 'CodeBox', name: 'roomy', label: 'Roomy', style: { components: { codeBox: { y: 57 } } } },
  ],
});
`,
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

const addField = (page: Page, input: string) => page.getByRole('button', { name: `Add a field to ${input}`, exact: true });
const search = (page: Page) => page.getByRole('combobox', { name: 'Search fields' });
const listed = (page: Page) => page.getByRole('listbox', { name: 'Fields' });
const option = (page: Page, field: string) => listed(page).getByRole('option').filter({ has: page.getByText(field, { exact: true }) });

/** Opens an input's + button and chooses a field. */
async function pick(page: Page, input: string, field: string) {
  await addField(page, input).click();
  await option(page, field).click();
}

const newTemplate = (page: Page) => page.getByRole('button', { name: 'New template' }).first();
/** The workspace switcher: a button that opens the list of workspaces. */
const switcher = (page: Page) => page.getByRole('button', { name: /^Workspace/ });
async function openWorkspace(page: Page, name: string) {
  await switcher(page).click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
}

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
  await pick(page, 'Text', 'order.number');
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
  await settings(page).getByRole('textbox', { name: 'Column 2 title' }).fill('Price');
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
  await press(addField(page, 'Text'));
  await expect(search(page)).toBeFocused();
  await page.keyboard.type('first');
  await page.keyboard.press('Enter');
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
  // Blank, Jump's own three, and the six that every workspace has.
  await expect(dialog.getByRole('radio')).toHaveCount(10);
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
  await settings(page).getByRole('textbox', { name: 'Column 1 title' }).fill('Plan');
  await settings(page).getByRole('textbox', { name: 'Column 3 title' }).fill('Price');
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
  await openWorkspace(page, 'Plain app');
  await expect(page.getByText('No templates yet')).toBeVisible();
  await newTemplate(page).click();
  // Another app has none of Jump's starting points.
  await expect(page.getByRole('dialog').getByRole('radio')).toHaveCount(7);
  await page.getByLabel('Name').fill('welcome');
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(email(page)).toContainText('Plain app');
  await expect(email(page)).not.toContainText('OPERAVPS');
  await shot(page, 'plain-workspace');
  expect(JSON.parse(readFileSync(join(workspacesDir, 'plain/templates/welcome/design.json'), 'utf8')).title).toBe('New email');

  await page.reload();
  await expect(email(page)).toContainText('Plain app');
  await page.getByRole('link', { name: 'Templates', exact: true }).click();
  await expect(switcher(page)).toContainText('Plain app');
  await switcher(page).click();
  await expect(page.getByRole('menuitemradio', { name: 'Plain app' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('list', { name: 'Templates' }).getByRole('listitem')).toHaveCount(1);
});

const declared = (name: string) => saved(name).fields.map((f: { name: string }) => f.name);
const box = (page: Page, name: string) => settings(page).getByRole('textbox', { name, exact: true });

async function save(page: Page) {
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(status(page)).toHaveText('Saved');
}

/** The cursor after the first `count` characters of the focused text. */
async function cursorAfter(page: Page, count: number) {
  await page.keyboard.press('Home');
  for (let i = 0; i < count; i++) await page.keyboard.press('ArrowRight');
}

test('puts a field from the + button where the cursor is, as one step to undo', async ({ page }) => {
  await create(page, 'merge-text');
  await row(page, /^Text Hi/).click();
  await palette(page, 'Text').click();
  const text = box(page, 'Text');
  await text.fill('Due  in full.');
  await cursorAfter(page, 4);
  await addField(page, 'Text').click();
  await expect(search(page)).toBeFocused();
  await search(page).fill('due date');
  await expect(listed(page).getByRole('option').filter({ hasNotText: /due date/i })).toHaveCount(0);
  await expect(option(page, 'invoice_date_due')).toBeVisible();
  await shot(page, 'picker');
  await option(page, 'invoice_date_due').click();
  await expect(search(page)).toHaveCount(0);
  await expect(text).toHaveText('Due invoice_date_due in full.');
  await expect(email(page)).toContainText('Due 5 January 2027 in full.');
  // The cursor is behind the field, so typing goes on from there.
  await page.keyboard.type('!');
  await expect(text).toHaveText('Due invoice_date_due! in full.');

  // One step takes away the "!", the next the field and its declaration, and no typing.
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(text).toHaveText('Due  in full.');
  await page.getByRole('button', { name: 'Data fields' }).click();
  await expect(settings(page).getByRole('button', { name: 'Delete field invoice_date_due' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(settings(page).getByRole('button', { name: 'Delete field invoice_date_due' })).toBeVisible();

  // With the keyboard: arrows choose, Escape closes and goes back to the button.
  await row(page, /^Text Due/).click();
  await addField(page, 'Text').press('Enter');
  await page.keyboard.press('Escape');
  await expect(search(page)).toHaveCount(0);
  await expect(addField(page, 'Text')).toBeFocused();
  await page.keyboard.press('Enter');
  await search(page).fill('name');
  await page.keyboard.press('ArrowDown');
  await expect(listed(page).getByRole('option', { selected: true })).toContainText('client_first_name');
  await page.keyboard.press('ArrowUp');
  await expect(listed(page).getByRole('option', { selected: true })).toContainText('customer.firstName');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(text).toHaveText('Due invoice_date_due in full.client_first_name');
  await expect(text).toBeFocused();

  // A field already in the template is found by the app's name for it, too.
  await addField(page, 'Text').click();
  await search(page).fill('due date');
  await expect(page.getByRole('group', { name: 'In this template' }).getByRole('option')).toContainText('invoice_date_due');
  await search(page).fill('nothing like this');
  await expect(page.getByRole('dialog')).toContainText('No field matches');
  await page.keyboard.press('Escape');

  await save(page);
  expect(declared('merge-text')).toEqual(['customer.firstName', 'invoice_date_due', 'client_first_name']);
  await page.reload();
  await expect(email(page)).toContainText('Due 5 January 2027 in full.Sara');
});

test('removes a tag with Backspace, and undoes an insert from the keyboard', async ({ page }) => {
  await create(page, 'merge-keys');
  await row(page, /^Text Hi/).click();
  await palette(page, 'Text').click();
  const text = box(page, 'Text');
  await text.fill('Due  in full.');
  await cursorAfter(page, 4);
  await pick(page, 'Text', 'invoice_date_due');
  await page.keyboard.press('Backspace');
  await expect(text).toHaveText('Due  in full.');
  await expect(email(page)).not.toContainText('5 January 2027');

  await pick(page, 'Text', 'invoice_num');
  await expect(text).toHaveText('Due invoice_num in full.');
  await page.keyboard.press('Control+z');
  await expect(text).toHaveText('Due  in full.');
  // Again brings the tag back that Backspace removed, and nothing else.
  await page.keyboard.press('Control+z');
  await expect(text).toHaveText('Due invoice_date_due in full.');
  await page.keyboard.press('Control+Shift+Z');
  await expect(text).toHaveText('Due  in full.');
  // Typing goes on at the end of what undo put there.
  await page.keyboard.type(' Thanks.');
  await expect(text).toHaveText('Due  in full. Thanks.');
});

test('takes fields in titles, column headings and links, and keeps them in use', async ({ page }) => {
  await create(page, 'merge-lines');
  await row(page, /^Text Hi/).click();
  await palette(page, 'Table').click();
  await box(page, 'Title').fill('Invoice ');
  await pick(page, 'Title', 'invoice_num');
  await box(page, 'Column 1 title').fill('Due ');
  await pick(page, 'Column 1 title', 'invoice_date_due');
  await expect(email(page)).toContainText('Invoice 1042');
  await expect(email(page)).toContainText('Due 5 January 2027');

  await palette(page, 'Button').click();
  await pick(page, 'Link', 'invoice_url');
  await expect(settings(page).getByLabel('Link address')).toHaveCount(0);
  await expect(page.getByText('This button has no link yet.')).toHaveCount(0);
  await shot(page, 'field-link');
  await settings(page).getByRole('button', { name: 'Remove invoice_url from Link' }).click();
  await expect(settings(page).getByLabel('Link address')).toBeFocused();
  await pick(page, 'Link', 'invoice_url');

  // A field used only in a title cannot be deleted, and follows a new name.
  await page.getByRole('button', { name: 'Data fields' }).click();
  await expect(settings(page).getByRole('button', { name: 'Delete field invoice_num' })).toBeDisabled();
  await settings(page).getByLabel('Name of invoice_num').fill('number');
  await settings(page).getByLabel('Name of invoice_num').blur();
  await expect(email(page)).toContainText('Invoice 1042');

  await save(page);
  const [table, button] = saved('merge-lines').root.children[1].children.slice(2);
  expect(table.props.title).toEqual([{ text: 'Invoice ' }, { field: 'number' }]);
  expect(button.props.link).toEqual({ field: 'invoice_url' });
});

test('opens a design saved with plain words and leaves them plain', async ({ page }) => {
  await create(page, 'old-words');
  const path = join(templatesDir, 'old-words/design.json');
  const design = saved('old-words');
  design.root.children[1].children.push({ block: 'Table', props: { title: 'Asgar', columns: [{ label: 'Plan' }], rows: [{ cells: [{ value: [{ text: 'x' }] }] }] } });
  writeFileSync(path, JSON.stringify(design));
  await page.reload();
  await row(page, /^Table/).click();
  await expect(box(page, 'Title')).toHaveText('Asgar');
  await expect(box(page, 'Column 1 title')).toHaveText('Plan');
  await box(page, 'Title').fill('Asgar again');
  await save(page);
  const props = saved('old-words').root.children[1].children[2].props;
  expect(props.title).toBe('Asgar again');
  expect(props.columns[0].label).toBe('Plan');
});

test('offers the app’s lists and true/false fields where they are needed', async ({ page }) => {
  await create(page, 'merge-blocks');
  await row(page, /^Text Hi/).click();
  await palette(page, 'Table').click();
  await settings(page).getByRole('combobox', { name: 'Rows' }).selectOption({ label: 'One for each entry of a list' });
  await settings(page).getByLabel('Or a list your app sends').selectOption('invoice_items');
  await expect(settings(page).getByRole('combobox', { name: /^List/ })).toHaveValue('invoice_items');
  await expect(box(page, 'Column 1 title')).toHaveText('Description');
  await expect(email(page)).toContainText('Additional IP address');

  await palette(page, 'Condition').click();
  await settings(page).getByLabel('Or one your app sends').selectOption('is_root_user');
  await expect(settings(page).getByLabel('True/false field')).toHaveValue('is_root_user');

  await save(page);
  expect(declared('merge-blocks')).toEqual(['customer.firstName', 'invoice_items', 'is_root_user']);
});

// A field already in use under the same name, but of another kind.
test('says why a field of the app cannot be added', async ({ page }) => {
  await create(page, 'merge-refused');
  await page.getByRole('button', { name: 'Data fields' }).click();
  await settings(page).getByLabel('Field name').fill('invoice_items.first');
  await settings(page).getByRole('button', { name: 'Add field' }).click();
  await row(page, /^Text Hi/).click();
  await palette(page, 'Table').click();
  await settings(page).getByRole('combobox', { name: 'Rows' }).selectOption({ label: 'One for each entry of a list' });
  await settings(page).getByLabel('Or a list your app sends').selectOption('invoice_items');
  await expect(settings(page).getByRole('alert')).toContainText('already a group of fields');
  await save(page);
  expect(declared('merge-refused')).toEqual(['customer.firstName', 'invoice_items.first']);
});

test('never grows the page, however long a side panel gets', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  await create(page, 'tall');
  await row(page, /^Text Hi/).click();
  await palette(page, 'Table').click();
  for (let i = 0; i < 6; i++) await settings(page).getByRole('button', { name: 'Add row' }).click();
  await expect(settings(page).getByLabel('Row 7, column 1', { exact: true })).toBeAttached();
  const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  expect(await overflow()).toBe(0);

  // The last input's list opens upwards, inside the window.
  await addField(page, 'Row 7, column 1').click();
  const list = (await page.getByRole('dialog', { name: 'Fields for Row 7, column 1' }).boundingBox())!;
  expect(list.y).toBeGreaterThanOrEqual(0);
  expect(list.y + list.height).toBeLessThanOrEqual(600);
  expect(await overflow()).toBe(0);
  await shot(page, 'picker-low');
});

test('offers the styles a workspace has saved, and draws the block in the one chosen', async ({ page }) => {
  await page.goto(server.url);
  await openWorkspace(page, 'Plain app');
  await newTemplate(page).click();
  await page.getByLabel('Name').fill('styles');
  await page.getByRole('button', { name: 'Create template' }).click();
  await expect(email(page)).toContainText('Plain app');
  const styleChoice = settings(page).getByLabel('Style');
  const button = page.frameLocator('iframe[title="Email preview"]').getByRole('link', { name: 'Get started' });

  // A block with styles of its own lists the saved one after them.
  await row(page, /^Text/).first().click();
  await palette(page, 'Button').click();
  await settings(page).getByRole('textbox', { name: 'Label' }).fill('Get started');
  await settings(page).getByLabel('Address').fill('https://example.com/start');
  await expect(styleChoice.getByRole('option')).toHaveText(['Filled', 'Outlined', 'Pill']);
  await styleChoice.selectOption('pill');
  await expect(button).toHaveCSS('border-top-left-radius', '29px');

  // A block without any has "Standard" beside the saved one.
  await palette(page, 'Code box').click();
  await expect(styleChoice.getByRole('option')).toHaveText(['Standard', 'Roomy']);
  await styleChoice.selectOption('roomy');
  await save(page);
  const blocks = JSON.parse(readFileSync(join(workspacesDir, 'plain/templates/styles/design.json'), 'utf8')).root.children[1].children;
  expect(blocks.flatMap((n: { props?: { variant?: string } }) => n.props?.variant ?? [])).toEqual(['pill', 'roomy']);

  await styleChoice.selectOption({ label: 'Standard' });
  await save(page);
  expect(JSON.stringify(JSON.parse(readFileSync(join(workspacesDir, 'plain/templates/styles/design.json'), 'utf8')))).not.toContain('roomy');
});

test('made no script errors', () => {
  expect(trouble).toEqual([]);
});
