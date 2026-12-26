// Meadow Books' design system. The shop is made up. It is here to show a look far from
// Jump's: a narrow page, serif type, square corners, thick lines and no pictures.
import type { DesignSystem } from '@mail/core/design-system';

/**
 * Every value is written here, so that a change to the plain design system never moves it.
 * Each colour of words is at least 4.5:1 against what is behind it.
 */
export const designSystem: DesignSystem = {
  brand: {
    name: 'Meadow Books',
    accent: 'Books',
    homeUrl: 'https://example.com/meadow-books',
    footer: { lines: ['Meadow Books is a made-up shop.', 'It is here to show a second look.'], social: [] },
  },
  colors: {
    brand: '#8a2f1d',
    onBrand: '#fff8ec',
    ink: '#2b1d14',
    copy: '#43342a',
    muted: '#67564a',
    surface: '#fffdf8',
    page: '#efe5d1',
    panel: '#f5eedf',
    subtle: '#faf5ea',
    line: '#bfae94',
    rowLine: '#e2d6c0',
    headLine: '#bfae94',
    dashLine: '#8a7760',
    cardEdge: '#8a7760',
    tint: '#f5e9da',
    support: '#edf0e2',
    name: '#2b1d14',
    badge: '#3f5b2e',
    warning: '#8a4b00',
    danger: '#9b1c1c',
    dangerInk: '#7a1616',
    dangerSurface: '#fdf0ec',
    dangerLine: '#e7b8ae',
  },
  fonts: {
    body: ['Georgia', 'Times New Roman', 'serif'],
    heading: ['Georgia', 'Times New Roman', 'serif'],
    label: ['Trebuchet MS', 'Verdana', 'sans-serif'],
    code: ['Courier New', 'monospace'],
  },
  type: {
    base: { size: 17, line: 1.6 },
    h1: { size: 34, weight: 400, line: 1.2 },
    h2: { size: 24, weight: 400, line: 1.3 },
    h3: { size: 18, weight: 700, line: 1.4 },
    body: { size: 17, line: 1.7, weight: 400 },
    small: { size: 14, line: 1.6, weight: 400 },
    caption: { size: 12, weight: 700 },
    name: { size: 24, weight: 400, line: '32px' },
    button: { size: 16, weight: 700, tracking: 1 },
    badge: { size: 12, weight: 700 },
    code: { size: 34, weight: 400 },
    table: { size: 14 },
    list: { size: 16, line: 2 },
    footer: { size: 13, line: 1.7 },
    footerName: { size: 17 },
  },
  spacing: {
    scale: { xs: 4, s: 12, m: 20, l: 28, xl: 36, xxl: 56 },
    emailWidth: 600,
    page: { x: 12, top: 32, bottom: 40 },
    header: { x: 48, top: 32, bottom: 24, logoGap: 8, badgeGap: 16 },
    section: { x: 48, bottom: 32 },
    phoneX: 22,
    footer: { x: 16, y: 24, nameTop: 0, extraTop: 16 },
    gap: { heading: 16, subheading: 10, paragraph: 22, tight: 10, block: 24, table: 20, code: 24 },
  },
  shape: {
    radius: { card: 3, button: 0, codeBox: 0, notice: 0, warning: 0, box: 0, badge: 0 },
    border: { card: 3, button: 2, box: 2, badge: 2 },
  },
  components: {
    card: { shadow: 'none' },
    button: { x: 26, y: 15, shadow: 'none', outlookWidth: 260 },
    badge: { x: 10, y: 6 },
    notice: { x: 22, y: 20, warningY: 20, warningBar: 8, paragraphGap: 14, titleGap: 8, titleTracking: 1.5 },
    table: { cell: 12, titleX: 24, titleY: 14 },
    codeBox: { x: 16, y: 28, border: 'solid', captionGap: 12, captionTracking: 2 },
    divider: { thickness: 3, y: 28 },
    linkList: { padding: 22, indent: 18, noteGap: 16 },
    footer: { icon: 20 },
  },
};
