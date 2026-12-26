// Jump's design system: the look of the OperaVPS emails.
import type { DesignSystem } from '@mail/core/design-system';

const CDN = 'https://cdn.portino.app';

/**
 * The OperaVPS look. Every value is written here, so that a change to the plain design
 * system never moves it. See-through colours are written as they appear on what is behind them.
 */
export const designSystem: DesignSystem = {
  brand: {
    name: 'OPERAVPS',
    accent: 'VPS',
    logo: { src: `${CDN}/logo-dark.svg`, width: 40, alt: 'OperaVPS' },
    homeUrl: 'https://operavps.com',
    backdrop: { src: `${CDN}/gradient.svg`, width: 2800, offsetY: -1600 },
    divider: { src: `${CDN}/divider.svg`, width: 500, height: 2 },
    footer: {
      lines: ['47 Wharf Rd, N1 7GS, London, United Kingdom', 'Copyright© 2015-2026 OperaVPS, Ltd'],
      social: [
        { label: 'X', icon: `${CDN}/ex_twitter2.svg`, url: 'https://x.com/operavps' },
        { label: 'LinkedIn', icon: `${CDN}/somehow_linkedin2.svg`, url: 'https://www.linkedin.com/company/operavps/' },
        { label: 'YouTube', icon: `${CDN}/sth_utube2.svg`, url: 'https://www.youtube.com/@operavps' },
      ],
    },
  },
  colors: {
    brand: '#2bab89',
    onBrand: '#ffffff',
    ink: '#1e1f21',
    copy: '#586069',
    muted: '#959da5',
    surface: '#ffffff',
    page: '#f6f9fc',
    panel: '#f4f6f8',
    subtle: '#f8fafc',
    line: '#e1e4e8',
    rowLine: '#f2f2f2',
    headLine: '#f0f2f5',
    dashLine: '#cbd5e0',
    cardEdge: '#c2e3dd',
    tint: '#f7fcfa',
    support: '#f9fcfb',
    name: '#2e433e',
    badge: '#2196f3',
    warning: '#ffb800',
    danger: '#db2c2c',
    dangerInk: '#9b2c2c',
    dangerSurface: '#fffafa',
    dangerLine: '#fee2e2',
  },
  fonts: {
    body: ['DM Sans', 'Arial', 'sans-serif'],
    heading: ['DM Sans', 'Arial', 'sans-serif'],
    label: ['Geist', 'sans-serif'],
    code: ['Geist', 'monospace'],
  },
  type: {
    base: { size: 16, line: 1.5 },
    h1: { size: 28, weight: 700 },
    h2: { size: 20, weight: 700 },
    h3: { size: 16, weight: 700 },
    body: { size: 15, line: 1.6, weight: 400 },
    small: { size: 13, line: 1.6, weight: 400 },
    caption: { size: 11, weight: 700 },
    name: { size: 22, weight: 700, line: '40px' },
    button: { size: 14, weight: 600, tracking: 0.2 },
    badge: { size: 11, weight: 500 },
    code: { size: 48, weight: 700 },
    table: { size: 12 },
    list: { size: 14, line: 1.8 },
    footer: { size: 12, line: 1.8 },
    footerName: { size: 14 },
  },
  spacing: {
    scale: { xs: 8, s: 16, m: 24, l: 32, xl: 40, xxl: 48 },
    emailWidth: 700,
    page: { x: 10, top: 20, bottom: 60 },
    header: { x: 35, top: 40, bottom: 30, logoGap: 12, badgeGap: 12 },
    section: { x: 40, bottom: 45 },
    phoneX: 20,
    footer: { x: 20, y: 15, nameTop: 5, extraTop: 12 },
    gap: { heading: 12, subheading: 15, paragraph: 35, tight: 16, block: 30, table: 25, code: 35 },
  },
  shape: {
    radius: { card: 24, button: 8, codeBox: 16, notice: 10, warning: 12, box: 12, badge: 6 },
    border: { card: 1, button: 1, box: 1, badge: 1 },
  },
  components: {
    card: { shadow: { y: 15, blur: 35, opacity: 0.05 } },
    button: { x: 32, y: 13, shadow: { y: 4, blur: 20, opacity: 0.3 }, outlookWidth: 200 },
    badge: { x: 12, y: 4 },
    notice: { x: 20, y: 16, warningY: 18, warningBar: 4, paragraphGap: 20, titleGap: 4, titleTracking: 0.8 },
    table: { cell: 10, titleX: 20, titleY: 10 },
    codeBox: { x: 20, y: 40, border: 'dashed', captionGap: 15, captionTracking: 1 },
    divider: { thickness: 1, y: 16 },
    linkList: { padding: 20, indent: 20, noteGap: 15 },
    footer: { icon: 24 },
    social: { style: 'icons', radius: 8, x: 12, y: 6, gap: 0 },
  },
};
