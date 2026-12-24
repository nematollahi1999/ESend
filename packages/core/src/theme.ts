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

/**
 * The plain look a workspace starts with. A workspace changes what it needs in its
 * workspace.ts: see `workspaceTheme`.
 */
export const defaultTheme: Theme = {
  brandName: 'Your brand',
  colors: {
    brand: '#2563eb',
    onBrand: '#ffffff',
    ink: '#111827',
    copy: '#4b5563',
    muted: '#6b7280',
    surface: '#ffffff',
    page: '#f3f4f6',
    panel: '#f3f4f6',
    subtle: '#f9fafb',
    line: '#e5e7eb',
    rowLine: '#f3f4f6',
    headLine: '#f3f4f6',
    dashLine: '#d1d5db',
    cardEdge: '#e5e7eb',
    tint: '#f8faff',
    support: '#f9fafb',
    name: '#111827',
    badge: '#2563eb',
    warning: '#b45309',
    danger: '#dc2626',
    dangerInk: '#991b1b',
    dangerSurface: '#fef2f2',
    dangerLine: '#fecaca',
  },
  fontFamily: 'Arial, Helvetica, sans-serif',
  monoFontFamily: "'Courier New', monospace",
  labelFontFamily: 'Arial, Helvetica, sans-serif',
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
