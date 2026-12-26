// The band of colour a design system can put behind the header.
import { changeDesignSystem, compile, defaultDesignSystem, fill, type DesignSystem } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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
async function draw(system: DesignSystem, header: object = {}) {
  const directory = join(temporary, `b${count++}`);
  mkdirSync(directory);
  const design = {
    version: '1.0.0',
    title: 'T',
    subject: [{ text: 'S' }],
    preview: [{ text: 'P' }],
    fields: [],
    root: { block: 'Container', children: [{ block: 'Header', props: header }, { block: 'Footer' }] },
  };
  writeFileSync(join(directory, 'design.json'), JSON.stringify(design));
  writeFileSync(join(directory, 'sample.json'), '{}');
  return (await fill(await compile(await loader.load(directory), system), {})).html;
}

const banner = { from: '#0b111e', to: '#1a2433', words: '#fefefe' };
const system = (brand: object = {}) =>
  changeDesignSystem(defaultDesignSystem, {
    brand: { name: 'Acme', accent: 'me', ...brand },
    shape: { radius: { card: 16 }, border: { card: 1 } },
    spacing: { header: { top: 33, bottom: 21 } },
  });

/** The cell of the header that holds the name. */
const band = (html: string) => /<td[^>]*bgcolor="#0b111e"[^>]*>/.exec(html)?.[0] ?? '';

describe('the colour behind the header', () => {
  it('is a gradient over a plain colour, so that a client without gradients keeps the colour', async () => {
    const cell = band(await draw(system({ banner })));
    expect(cell).toContain('background-color: #0b111e');
    expect(cell).toContain('background-image: linear-gradient(to top right, #0b111e, #1a2433)');
    // The shorthand would take the colour away with the gradient.
    expect(cell).not.toMatch(/[; "]background:/);
  });

  it('follows the corners of the card', async () => {
    expect(band(await draw(system({ banner })))).toContain('border-radius: 15px 15px 0 0');
  });

  it('keeps what follows off it', async () => {
    const without = await draw(system({ banner }));
    expect(without).toMatch(/<td height="21" style="[^"]*height: 21px/);
    const divider = { src: 'https://cdn.example/line.png', width: 500, height: 2 };
    const divided = await draw(system({ banner, divider }));
    expect(divided).toMatch(/padding-top: 21px[^>]*>\s*<img src="https:\/\/cdn\.example\/line\.png"/);
    expect(divided).not.toMatch(/<td height="21"/);
  });

  it('writes the name, a title and the label in its own colour, and leaves the footer', async () => {
    const html = await draw(system({ banner }), { badge: 'New' });
    const header = html.slice(0, html.indexOf('</table>', html.indexOf('>New<')));
    expect(header).toMatch(/color: #fefefe[^>]*>Acme</);
    expect(header).toMatch(/border-color: #fefefe/);
    expect(header).toMatch(/color: #fefefe[^>]*>New</);
    // The footer is on the page, not on the band: its name keeps its two colours.
    expect(html.slice(header.length)).toContain(`color: ${defaultDesignSystem.colors.brand}`);
    expect(html.slice(header.length)).not.toContain('#fefefe');
    expect(await draw(system({ banner }), { title: 'Receipts' })).toMatch(/color: #fefefe[^>]*>Receipts</);
  });

  it('changes nothing while there is none', async () => {
    const html = await draw(system(), { badge: 'New' });
    expect(html).not.toContain('linear-gradient');
    expect(html).not.toContain('border-radius: 15px 15px 0 0');
    expect(html).not.toMatch(/<td height="21"/);
  });

  it('takes three colours and nothing else', () => {
    expect(() => system({ banner: { ...banner, from: 'red' } })).toThrow(/brand\.banner\.from/);
    expect(() => system({ banner: { ...banner, to: '#000000); background: url(x' } })).toThrow(/brand\.banner\.to/);
    expect(() => system({ banner: { from: '#000000', to: '#000000' } })).toThrow(/brand\.banner\.words/);
    expect(() => system({ banner: { ...banner, angle: 90 } })).toThrow(/brand\.banner/);
  });
});
