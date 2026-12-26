// The repository's two workspaces, built from copies. PRD Milestone 1: the same template looks
// different in each by more than its colours, one value reaches every template of its own
// workspace and no other, and a value that is wrong is named.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { build } from '@mail/cli';
import { STARTERS } from '@mail/blocks/design/model';

const root = join(import.meta.dirname, '../../..');
const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));
afterAll(() => rmSync(temporary, { recursive: true, force: true }));

const workspacesDir = join(temporary, 'workspaces');
const templatesDir = join(temporary, 'shared');
const outDir = join(temporary, 'dist');
const options = { root, workspacesDir, templatesDir, outDir, log: () => {} };

/** The shared template that both workspaces name in `shared`. */
const SHARED = 'order-confirmation';

// Named one by one: jump's folder also holds templates that are not in the repository.
const COPIED = [
  'jump/workspace.ts',
  'jump/design-system.ts',
  'jump/starters.ts',
  'jump/merge-fields.ts',
  'jump/templates/invoice',
  'jump/templates/password-reset',
  'meadow/workspace.ts',
  'meadow/design-system.ts',
];

beforeEach(() => {
  for (const directory of [workspacesDir, templatesDir, outDir]) rmSync(directory, { recursive: true, force: true });
  for (const path of COPIED) cpSync(join(root, 'workspaces', path), join(workspacesDir, path), { recursive: true });
  cpSync(join(root, 'templates'), templatesDir, { recursive: true });
  // A template of Meadow's own, so that "every template" is more than the shared one.
  const own = join(workspacesDir, 'meadow/templates/welcome');
  mkdirSync(own, { recursive: true });
  writeFileSync(join(own, 'design.json'), JSON.stringify(STARTERS.blank.design));
  writeFileSync(join(own, 'sample.json'), JSON.stringify(STARTERS.blank.sample));
});

const built = (path: string) => readFileSync(join(outDir, path, 'email.html'), 'utf8');

/** Changes one thing in a copied design system. It must be there once, or the test is wrong. */
function change(workspace: string, from: string, to: string) {
  const path = join(workspacesDir, workspace, 'design-system.ts');
  const before = readFileSync(path, 'utf8');
  expect(before.split(from), `"${from}" in ${path}`).toHaveLength(2);
  writeFileSync(path, before.replace(from, to));
}

describe('the two workspaces build the same template', () => {
  /** The declarations of the first element the pattern finds. Its one group is a style attribute. */
  function style(html: string, pattern: RegExp) {
    const found = pattern.exec(html);
    expect(found, String(pattern)).not.toBeNull();
    return new Map(found![1]!.split(';').flatMap((declaration) => {
      const at = declaration.indexOf(':');
      return at < 0 ? [] : [[declaration.slice(0, at).trim(), declaration.slice(at + 1).trim()] as const];
    }));
  }

  const ELEMENTS = {
    email: /style="(width: 100%; max-width: \d+px; margin: 0 auto;)"/,
    card: /<td style="(border-radius: [^"]*)"/,
    section: /<td[^>]*style="([^"]*)"[^>]*>\s*<h1 /,
    heading: /<h1 style="([^"]*)"/,
    paragraph: /<p style="([^"]*)">We have your order/,
    button: /<a href="\[\[v:order\.url\]\]" style="([^"]*)"/,
    cell: /<th [^>]*style="([^"]*)"/,
    badge: /<div style="(display: inline-block;[^"]*)"/,
  };

  const DIFFERENCES: [what: string, element: keyof typeof ELEMENTS, property: string][] = [
    ['spacing', 'email', 'max-width'],
    ['spacing', 'section', 'padding-left'],
    ['spacing', 'section', 'padding-bottom'],
    ['spacing', 'paragraph', 'margin-bottom'],
    ['spacing', 'button', 'padding-left'],
    ['spacing', 'cell', 'padding'],
    ['type size', 'heading', 'font-size'],
    ['type size', 'paragraph', 'font-size'],
    ['type size', 'button', 'font-size'],
    ['type size', 'cell', 'font-size'],
    ['type weight', 'heading', 'font-weight'],
    ['font', 'heading', 'font-family'],
    ['shape', 'card', 'border-radius'],
    ['shape', 'card', 'padding'],
    ['shape', 'button', 'border-radius'],
    ['shape', 'badge', 'border-radius'],
  ];

  let jump = '';
  let meadow = '';
  beforeAll(async () => {
    for (const path of COPIED) cpSync(join(root, 'workspaces', path), join(workspacesDir, path), { recursive: true });
    cpSync(join(root, 'templates'), templatesDir, { recursive: true });
    expect(await build(options, [SHARED])).toBe(0);
    jump = built(`jump/${SHARED}`);
    meadow = built(`meadow/${SHARED}`);
  });

  it.each(DIFFERENCES)('with different %s: the %s’s %s', (_, element, property) => {
    const values = [jump, meadow].map((html) => style(html, ELEMENTS[element]).get(property));
    expect(values[0]).toBeDefined();
    expect(values[1]).toBeDefined();
    expect(values[1]).not.toBe(values[0]);
  });
});

describe('one value of a design system', () => {
  const EVERY = [
    'jump/invoice',
    'jump/password-reset',
    `jump/${SHARED}`,
    'meadow/welcome',
    `meadow/${SHARED}`,
    // The plain look, which belongs to no workspace.
    SHARED,
  ];
  const everything = () => new Map(EVERY.map((path) => [path, built(path)]));

  it.each([
    ['jump', 'spacing', 'section: { x: 40,', 'section: { x: 44,', 'padding-left: 44px'],
    ['jump', 'radius', 'radius: { card: 24,', 'radius: { card: 30,', 'border-radius: 30px'],
    ['meadow', 'spacing', 'section: { x: 48,', 'section: { x: 52,', 'padding-left: 52px'],
    ['meadow', 'radius', 'radius: { card: 3,', 'radius: { card: 9,', 'border-radius: 9px'],
  ])('%s: a %s changes every template of that workspace and no other', async (workspace, _, from, to, shows) => {
    expect(await build(options, [])).toBe(0);
    const before = everything();
    // There are no others.
    const folders = readdirSync(outDir, { recursive: true, encoding: 'utf8' }).filter((path) => path.endsWith('email.html'));
    expect(folders.map((path) => dirname(path)).toSorted()).toEqual(EVERY.toSorted());

    change(workspace, from, to);
    rmSync(outDir, { recursive: true, force: true });
    expect(await build(options, [])).toBe(0);
    for (const [path, html] of everything()) {
      if (path.startsWith(`${workspace}/`)) {
        expect(before.get(path), path).not.toContain(shows);
        expect(html, path).toContain(shows);
      } else expect(html, path).toBe(before.get(path));
    }
  });
});

describe('an invalid design system', () => {
  it.each([
    ['section: { x: 48,', 'section: { x: -4,', 'designSystem.spacing.section.x'],
    ['radius: { card: 3,', 'radius: { card: 200,', 'designSystem.shape.radius.card'],
    ['body: { size: 17,', "body: { size: '17px',", 'designSystem.type.body.size'],
    ['thickness: 3,', 'thickness: 0,', 'designSystem.components.divider.thickness'],
    ["brand: '#8a2f1d',", "brand: 'brick',", 'designSystem.colors.brand'],
    ["heading: ['Georgia',", "heading: ['Comic Sans',", 'designSystem.fonts.heading.0'],
  ])('with %s written as %s fails, names the value and writes nothing', async (from, to, value) => {
    change('meadow', from, to);
    await expect(build(options, [])).rejects.toThrow(
      new RegExp(`workspaces/meadow/workspace\\.ts is not valid\\..*"${value.replaceAll('.', '\\.')}"`),
    );
    expect(existsSync(outDir)).toBe(false);
  });
});
