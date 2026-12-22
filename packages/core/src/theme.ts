/** A workspace's look. Colours are hex so that Outlook markup can use them too. */
export interface Theme {
  brandName: string;
  logo?: { src: string; width: number; alt: string };
  colors: {
    brand: string;
    onBrand: string;
    ink: string;
    muted: string;
    surface: string;
    page: string;
    line: string;
  };
  fontFamily: string;
  radius: number;
}

/** Svelte context key. A string, because Node and Vite each load their own copy of this file. */
export const THEME_KEY = 'mail:theme';

export const defaultTheme: Theme = {
  brandName: 'Example Hosting',
  colors: {
    brand: '#0b5cad',
    onBrand: '#ffffff',
    ink: '#1f2933',
    muted: '#5f6b7a',
    surface: '#ffffff',
    page: '#f2f4f7',
    line: '#d9dee5',
  },
  fontFamily: 'Arial, Helvetica, sans-serif',
  radius: 4,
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
  lines.push(`--font-sans: ${theme.fontFamily};`, `--radius-theme: ${theme.radius}px;`);
  return `@theme {\n  ${lines.join('\n  ')}\n}`;
}
