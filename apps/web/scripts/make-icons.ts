// Draws the built-in icons for social links into the server, which embeds them.
// `pnpm --filter @mail/web icons`, after `playwright install chromium`. They are our own
// drawings, plain and in one colour, so that they sit with any design system.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ICONS } from '@mail/core';
import { chromium } from '@playwright/test';

/** The grey of quiet text in the plain design system. */
const COLOUR = '#6b7280';
/** Twice the largest an icon is ever shown, for dense screens. */
const SIZE = 128;

const line = (d: string, width = 10) =>
  `<path d="${d}" fill="none" stroke="${COLOUR}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** A filled shape with `holes` cut out of it: what is drawn black is left clear. */
const cut = (shape: string, holes: string) =>
  `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128"><rect width="128" height="128" fill="white"/>${holes}</mask>` +
  `<g fill="${COLOUR}" mask="url(#m)">${shape}</g>`;
const hole = (d: string, width: number) => `<path d="${d}" fill="none" stroke="black" stroke-width="${width}"/>`;

const DRAWINGS: Record<(typeof ICONS)[number], string> = {
  website:
    line('M64 12a52 52 0 1 0 0 104a52 52 0 1 0 0-104', 9) +
    line('M64 12c-34 30-34 74 0 104c34-30 34-74 0-104', 8) +
    line('M14 64h100M22 36h84M22 92h84', 8),
  email: line('M14 28h100v72H14z') + line('M18 34l46 36l46-36'),
  x: `<path fill="${COLOUR}" d="M16 14h30l66 100H82z"/>` + line('M108 16L20 112', 9),
  linkedin: cut(
    '<rect x="10" y="10" width="108" height="108" rx="18"/>',
    '<circle cx="36" cy="37" r="9"/>' + hole('M36 54v46', 15) + hole('M62 54v46M62 74c0-20 34-24 34 2v24', 15),
  ),
  youtube: cut('<rect x="6" y="24" width="116" height="80" rx="24"/>', '<path d="M52 44l36 20l-36 20z"/>'),
  instagram:
    line('M42 14h44a28 28 0 0 1 28 28v44a28 28 0 0 1-28 28H42a28 28 0 0 1-28-28V42a28 28 0 0 1 28-28z') +
    line('M64 40a24 24 0 1 0 0 48a24 24 0 1 0 0-48') +
    `<circle cx="93" cy="35" r="8" fill="${COLOUR}"/>`,
  facebook: cut('<circle cx="64" cy="64" r="56"/>', hole('M86 33c-18-4-20 6-20 18v72M46 68h38', 14)),
  // A cat's head in a ring.
  github: cut(
    '<circle cx="64" cy="64" r="56"/>',
    '<path d="M36 34l15 10q13-4 26 0l15-10q6 12 2 22q7 9 6 19c-2 19-17 27-36 27s-34-8-36-27q-1-10 6-19q-4-10 2-22z"/>' +
      hole('M52 98v26M76 98v26', 7),
  ),
};

const out = fileURLToPath(new URL('../../server/internal/web/icons/', import.meta.url));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
  for (const name of ICONS) {
    await page.setContent(
      `<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="${SIZE}" height="${SIZE}" style="display:block">${DRAWINGS[name]}</svg>`,
    );
    writeFileSync(`${out}${name}.png`, await page.screenshot({ omitBackground: true }));
  }
} finally {
  await browser.close();
}
console.log(`Drew ${ICONS.length} icons into ${out}`);
