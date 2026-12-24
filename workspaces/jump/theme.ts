// Jump's design system: the look of the OperaVPS emails.
import type { Theme } from '@mail/core/theme';

const CDN = 'https://cdn.portino.app';

/** The OperaVPS look. See-through colours are written as they appear on what is behind them. */
export const theme: Theme = {
  brandName: 'OPERAVPS',
  logo: { src: `${CDN}/logo-dark.svg`, width: 40, alt: 'OperaVPS' },
  brandAccent: 'VPS',
  homeUrl: 'https://operavps.com',
  backdrop: `${CDN}/gradient.svg`,
  divider: { src: `${CDN}/divider.svg`, width: 500, height: 2 },
  footer: {
    lines: ['47 Wharf Rd, N1 7GS, London, United Kingdom', 'Copyright© 2015-2026 OperaVPS, Ltd'],
    social: [
      { label: 'X', icon: `${CDN}/ex_twitter2.svg`, url: 'https://x.com/operavps' },
      { label: 'LinkedIn', icon: `${CDN}/somehow_linkedin2.svg`, url: 'https://www.linkedin.com/company/operavps/' },
      { label: 'YouTube', icon: `${CDN}/sth_utube2.svg`, url: 'https://www.youtube.com/@operavps' },
    ],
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
  fontFamily: "'DM Sans', Arial, sans-serif",
  monoFontFamily: "'Geist', monospace",
  labelFontFamily: "'Geist', sans-serif",
  radius: 8,
};
