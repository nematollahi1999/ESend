/** A workspace's look. Colours are hex so that Outlook markup can use them too. */
export interface Theme {
  brandName: string;
  logo?: { src: string; width: number; alt: string };
  /** The end of the name that is written in the brand colour. The rest is in `colors.name`. */
  brandAccent?: string;
  /** Where the logo and name link to. */
  homeUrl?: string;
  /** A picture behind the top of the email. */
  backdrop?: string;
  /** A picture under the header. */
  divider?: { src: string; width: number; height: number };
  footer?: { lines: string[]; social: { label: string; icon: string; url: string }[] };
  /** Where "open a ticket" goes. */
  supportUrl?: string;
  colors: {
    brand: string;
    onBrand: string;
    /** Headings and values. */
    ink: string;
    /** Body text. */
    copy: string;
    muted: string;
    surface: string;
    page: string;
    panel: string;
    subtle: string;
    line: string;
    rowLine: string;
    headLine: string;
    dashLine: string;
    cardEdge: string;
    tint: string;
    support: string;
    name: string;
    badge: string;
    warning: string;
    danger: string;
    dangerInk: string;
    dangerSurface: string;
    dangerLine: string;
  };
  fontFamily: string;
  /** Codes, numbers and addresses. */
  monoFontFamily: string;
  /** The label at the top right. */
  labelFontFamily: string;
  radius: number;
}

/** Svelte context key. A string, because Node and Vite each load their own copy of this file. */
export const THEME_KEY = 'mail:theme';

const CDN = 'https://cdn.portino.app';

/** The OperaVPS look. See-through colours are written as they appear on what is behind them. */
export const defaultTheme: Theme = {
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
  supportUrl: 'https://dash.operavps.com/open-ticket/',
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

/** The Tailwind `@theme` block for a theme. */
export function themeCss(theme: Theme): string {
  const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const lines = Object.entries(theme.colors).map(([name, value]) => {
    if (!/^#[0-9a-f]{6}$/i.test(value)) {
      throw new Error(`Theme colour "${name}" must be a six-digit hex colour.`);
    }
    return `--color-${kebab(name)}: ${value};`;
  });
  lines.push(
    `--font-sans: ${theme.fontFamily};`,
    `--font-mono: ${theme.monoFontFamily};`,
    `--font-label: ${theme.labelFontFamily};`,
    `--radius-theme: ${theme.radius}px;`,
  );
  return `@theme {\n  ${lines.join('\n  ')}\n}`;
}
