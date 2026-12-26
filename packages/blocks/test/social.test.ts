// Social buttons and logos, as they end up in an email, and the starting points a new
// workspace is offered.
import { changeDesignSystem, compile, defaultDesignSystem, fill, type DesignSystem } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { checkDesign, parseDesign, SPECIMEN, STARTERS } from '@mail/blocks/design/model';
import { designSystem as jump } from '../../../workspaces/jump/design-system.ts';
import { designSystem as meadow } from '../../../workspaces/meadow/design-system.ts';
import { join } from 'node:path';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));
let loader: Loader;
beforeAll(async () => {
  loader = await createLoader(join(import.meta.dirname, '../../..'));
});
afterAll(async () => {
  await loader.close();
  rmSync(temporary, { recursive: true, force: true });
});

let count = 0;
async function build(design: object, sample: object, system: DesignSystem) {
  const directory = join(temporary, `s${count++}`);
  mkdirSync(directory);
  writeFileSync(join(directory, 'design.json'), JSON.stringify(design));
  writeFileSync(join(directory, 'sample.json'), JSON.stringify(sample));
  const compiled = await compile(await loader.load(directory), system);
  return fill(compiled, sample);
}

const social = [
  { label: 'X', icon: 'https://cdn.example/x.png', url: 'https://x.com/example' },
  { label: 'Docs', url: 'https://docs.example.com' },
];
const system = (changes: object) => changeDesignSystem(defaultDesignSystem, { brand: { name: 'Acme', footer: { lines: ['1 High Street'], social } }, ...changes });
const email = (...children: object[]) => ({
  version: '1.0.0',
  title: 'T',
  subject: [{ text: 'S' }],
  preview: [{ text: 'P' }],
  fields: [],
  root: { block: 'Container', children },
});

describe('social buttons', () => {
  const design = email({ block: 'Section', children: [{ block: 'Social', props: { align: 'center' } }] });

  it('draws each link, with its picture or else its name', async () => {
    const { html, text } = await build(design, {}, system({}));
    expect(html).toContain('href="https://x.com/example"');
    expect(html).toContain('src="https://cdn.example/x.png"');
    expect(html).toContain('alt="X"');
    expect(html).toMatch(/href="https:\/\/docs\.example\.com"[^>]*>(<[^>]+>)*Docs/);
    expect(text).toContain('https://docs.example.com');
  });

  it('draws them as buttons in the brand colour when the design system says so', async () => {
    const { html } = await build(design, {}, system({ components: { social: { style: 'filled', radius: 14 } } }));
    expect(html).toContain('border-radius: 14px');
    expect(html).not.toContain('src="https://cdn.example/x.png"');
    expect(html).toMatch(/>X<\/a>/);
  });

  it('says so while there are none', () => {
    const problems = checkDesign(parseDesign(design), [], { social: 0 });
    expect(problems.map((p) => p.message).join()).toContain('social link');
  });

  it('keeps its pictures apart by the gap of the design system', async () => {
    const apart = async (gap: number) => (await build(design, {}, system({ components: { social: { gap } } }))).html;
    expect(await apart(12)).toMatch(/href="https:\/\/x\.com\/example"[^>]*margin-left: 6px/);
    expect(await apart(0)).not.toMatch(/href="https:\/\/x\.com\/example"[^>]*margin/);
  });

  it('writes a footer link without a picture as its name', async () => {
    const { html } = await build(email({ block: 'Footer' }), {}, system({}));
    expect(html).toMatch(/href="https:\/\/docs\.example\.com"[^>]*>Docs/);
  });
});

describe('logos', () => {
  const brand = {
    name: 'Acme',
    logo: { src: 'https://cdn.example/main.png', width: 40, alt: 'Acme' },
    logos: [{ name: 'wide', src: 'https://cdn.example/wide.png', width: 160, alt: 'Acme Ltd' }],
  };
  const header = (props: object) => email({ block: 'Header', props });

  it('uses the main logo unless the header names another', async () => {
    const own = changeDesignSystem(defaultDesignSystem, { brand });
    expect((await build(header({}), {}, own)).html).toContain('main.png');
    const other = (await build(header({ logo: 'wide' }), {}, own)).html;
    expect(other).toContain('wide.png');
    expect(other).not.toContain('main.png');
    // A logo that has since been removed does not take the picture with it.
    expect((await build(header({ logo: 'gone' }), {}, own)).html).toContain('main.png');
  });

  it('can stand without the name, and then says it in its alternative text', async () => {
    const { html } = await build(header({}), {}, changeDesignSystem(defaultDesignSystem, { brand: { ...brand, lockup: 'logo' } }));
    expect(html).toContain('alt="Acme"');
    expect(html.match(/>Acme</g)).toBeNull();
  });
});

describe('starting points', () => {
  const wanted = ['verify-email', 'password-reset', 'one-time-code', 'receipt', 'invitation'] as const;

  it('include the five emails a new workspace needs', () => {
    expect(Object.keys(STARTERS)).toEqual(expect.arrayContaining([...wanted]));
  });

  const plain = changeDesignSystem(defaultDesignSystem, { brand: { name: 'Acme' } });
  it('come with an email that shows every block, for previews', async () => {
    expect(checkDesign(parseDesign(SPECIMEN.design))).toEqual([]);
    expect((await build(SPECIMEN.design, SPECIMEN.sample, system({}))).html).toContain('A large heading');
  });
  it.each(Object.keys(STARTERS))('%s is finished and compiles in every design system', async (name) => {
    const { design, sample } = STARTERS[name as keyof typeof STARTERS];
    expect(checkDesign(parseDesign(design))).toEqual([]);
    for (const own of [plain, jump, meadow]) {
      const out = await build(design, sample, own);
      expect(out.html).not.toMatch(/\{\{|var\(|@layer/);
      expect(out.subject.length).toBeGreaterThan(0);
    }
  });
});
