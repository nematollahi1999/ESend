// A workspace's design system: every brand and visual value its emails are drawn with.
// Blocks read these and write no size, spacing or corner of their own. It is data only, so
// that a web app can store it, and every value is checked: it ends up in CSS and markup.
import { z } from 'zod';

/** A whole number of pixels. */
const px = (min: number, max: number) => z.int().min(min).max(max);
const fontSize = px(8, 96);
const space = px(0, 160);
const radius = px(0, 48);
const border = px(0, 8);
const weight = z.literal([400, 500, 600, 700, 800]);
/** Line height: a multiple of the text size, or pixels written as "40px". */
const line = z.union([z.number().min(1).max(2.5), z.string().regex(/^[1-9]\d{0,2}px$/)]);
const tracking = z.number().min(0).max(4);

const hex = z.string().regex(/^#[0-9a-f]{6}$/i, 'A colour is six hex digits, such as #2bab89.');
/** No quotes, brackets or spaces, so that it cannot end an attribute or a CSS url(). */
const address = z.string().max(2000).regex(/^https:\/\/[^\s'"()<>\\]+$/i, 'An address starts with https:// and has no spaces, quotes or brackets.');
const text = z.string().max(200);
/** Where a social link may lead: a page, an email or a telephone. */
const contact = z.string().max(2000).regex(/^(https:\/\/|mailto:|tel:)[^\s'"()<>\\]+$/i, 'A link starts with https://, mailto: or tel: and has no spaces, quotes or brackets.');

/**
 * A picture: an address, an image uploaded to the workspace, or an icon the app comes with.
 * `resolveImages` turns the last two into addresses before an email is drawn.
 */
export const PICTURE = /^(https:\/\/[^\s'"()<>\\]+|asset:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|icon:[a-z][a-z-]{0,39})$/i;
const picture = z.string().max(2000).regex(PICTURE, 'A picture is an uploaded image, or an address that starts with https://.');
/** `width` is in pixels. */
const logo = z.strictObject({ src: picture, width: px(8, 400), alt: text });
/** A further logo, which a header can show instead of the main one. */
const namedLogo = logo.extend({ name: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'A logo name uses small letters, digits and hyphens.') });

/** The fonts a design system may name, each as CSS writes it. */
export const FONTS = {
  Arial: 'Arial',
  Helvetica: 'Helvetica',
  Georgia: 'Georgia',
  Verdana: 'Verdana',
  Tahoma: 'Tahoma',
  'Trebuchet MS': "'Trebuchet MS'",
  'Times New Roman': "'Times New Roman'",
  'Courier New': "'Courier New'",
  'DM Sans': "'DM Sans'",
  Geist: "'Geist'",
  Inter: "'Inter'",
  Roboto: "'Roboto'",
  Lato: "'Lato'",
  'Open Sans': "'Open Sans'",
  'sans-serif': 'sans-serif',
  serif: 'serif',
  monospace: 'monospace',
} as const;
export type FontName = keyof typeof FONTS;

/** Fonts that classic Outlook has, for the markup only it reads. */
const INSTALLED: FontName[] = ['Arial', 'Helvetica', 'Georgia', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Times New Roman', 'Courier New'];
const GENERIC: FontName[] = ['sans-serif', 'serif', 'monospace'];

/** A font and what to use where it is missing, ending in a kind of font. */
const stack = z
  .array(z.enum(Object.keys(FONTS) as [FontName, ...FontName[]]))
  .min(2)
  .max(5)
  .refine((names) => GENERIC.includes(names.at(-1)!), 'A font needs a fallback: end the list with sans-serif, serif or monospace.');

export const fontStack = (names: FontName[]) => names.map((name) => FONTS[name]).join(', ');
export const outlookFont = (names: FontName[]) => `${FONTS[names.find((name) => INSTALLED.includes(name)) ?? 'Arial']}, ${names.at(-1)}`;

const colorNames = [
  'brand', 'onBrand', 'ink', 'copy', 'muted', 'surface', 'page', 'panel', 'subtle', 'line', 'rowLine', 'headLine',
  'dashLine', 'cardEdge', 'tint', 'support', 'name', 'badge', 'warning', 'danger', 'dangerInk', 'dangerSurface', 'dangerLine',
] as const;
const colors = z.strictObject(Object.fromEntries(colorNames.map((name) => [name, hex])) as Record<(typeof colorNames)[number], typeof hex>);

const brand = z.strictObject({
  name: z.string().min(1).max(100),
  /** The end of the name that is written in the brand colour. The rest is in `colors.name`. */
  accent: text.optional(),
  logo: logo.optional(),
  logos: z
    .array(namedLogo)
    .max(5)
    .refine((all) => new Set(all.map((one) => one.name)).size === all.length, 'Each logo needs a name of its own.')
    .optional(),
  /** Whether the name stands beside the logo at the top. It does unless this says "logo". */
  lockup: z.literal(['logo-and-name', 'logo']).optional(),
  /** Where the logo and name link to. */
  homeUrl: address.optional(),
  /** A picture behind the top of the email, `width` wide, moved up or down by `offsetY`. */
  backdrop: z.strictObject({ src: picture, width: px(100, 4000), offsetY: px(-4000, 4000) }).optional(),
  /** A band of colour behind the header, shading from one to the other, and the words on it. */
  banner: z.strictObject({ from: hex, to: hex, words: hex }).optional(),
  /** A picture under the header. */
  divider: z.strictObject({ src: picture, width: px(8, 900), height: px(1, 100) }).optional(),
  footer: z
    .strictObject({ lines: z.array(text).max(10), social: z.array(z.strictObject({ label: text, icon: picture.optional(), url: contact })).max(8) })
    .optional(),
});

const heading = z.strictObject({ size: fontSize, weight, line: line.optional() });
const running = z.strictObject({ size: fontSize, line });
/** Body and small text, whose weight is also the workspace's to choose. */
const prose = running.extend({ weight });
const label = z.strictObject({ size: fontSize, weight });

const type = z.strictObject({
  /** Text that sets no size of its own, such as what stands in a column. */
  base: running,
  h1: heading,
  h2: heading,
  h3: heading,
  body: prose,
  small: prose,
  /** Small bold words: captions and titles of boxes. */
  caption: label,
  /** The brand name at the top. */
  name: z.strictObject({ size: fontSize, weight, line }),
  button: z.strictObject({ size: fontSize, weight, tracking }),
  badge: label,
  code: label,
  table: z.strictObject({ size: fontSize }),
  list: running,
  footer: running,
  /** The brand name in the footer. */
  footerName: z.strictObject({ size: fontSize }),
});

const spacing = z.strictObject({
  /** The steps a spacer can take. */
  scale: z.strictObject({ xs: space, s: space, m: space, l: space, xl: space, xxl: space }),
  /** How wide the email is. The room for content follows from it, less padding and edges. */
  emailWidth: px(480, 900),
  page: z.strictObject({ x: px(0, 40), top: space, bottom: space }),
  header: z.strictObject({ x: space, top: space, bottom: space, logoGap: space, badgeGap: space }),
  /** A section's padding: the card's. */
  section: z.strictObject({ x: px(0, 80), bottom: space }),
  /** The sides of the card on a phone. */
  phoneX: px(0, 80),
  footer: z.strictObject({ x: space, y: space, nameTop: space, extraTop: space }),
  /** Space under a block. */
  gap: z.strictObject({ heading: space, subheading: space, paragraph: space, tight: space, block: space, table: space, code: space }),
});

const shape = z.strictObject({
  radius: z.strictObject({ card: radius, button: radius, codeBox: radius, notice: radius, warning: radius, box: radius, badge: radius }),
  border: z.strictObject({ card: border, button: border, box: border, badge: border }),
});

const shadow = z.union([z.literal('none'), z.strictObject({ y: px(0, 60), blur: px(0, 80), opacity: z.number().min(0).max(1) })]);
const pad = px(0, 80);

const components = z.strictObject({
  card: z.strictObject({ shadow }),
  /** The shadow of a filled button is in the brand colour. */
  /** `outlookWidth` is for classic Outlook, which cannot size a button to its label. */
  button: z.strictObject({ x: pad, y: pad, shadow, outlookWidth: px(80, 600) }),
  badge: z.strictObject({ x: pad, y: pad }),
  notice: z.strictObject({ x: pad, y: pad, warningY: pad, warningBar: px(0, 12), paragraphGap: space, titleGap: space, titleTracking: tracking }),
  table: z.strictObject({ cell: pad, titleX: pad, titleY: pad }),
  codeBox: z.strictObject({ x: pad, y: pad, border: z.literal(['solid', 'dashed']), captionGap: space, captionTracking: tracking }),
  divider: z.strictObject({ thickness: px(1, 8), y: space }),
  linkList: z.strictObject({ padding: pad, indent: pad, noteGap: space }),
  footer: z.strictObject({ icon: px(8, 64) }),
  /** The social links: their pictures, or buttons with their names. */
  social: z.strictObject({ style: z.literal(['icons', 'filled', 'outline']), radius, x: pad, y: pad, gap: pad }),
});

export const designSystemSchema = z.strictObject({
  brand,
  colors,
  fonts: z.strictObject({ body: stack, heading: stack, label: stack, code: stack }),
  type,
  spacing,
  shape,
  components,
});

export type DesignSystem = z.infer<typeof designSystemSchema>;

type Partly<T> = T extends readonly unknown[] ? T : T extends object ? { [K in keyof T]?: Partly<T[K]> } : T;
/** What a workspace writes: only what differs from the plain design system. */
export type DesignSystemChanges = Partly<DesignSystem>;

/** Svelte context key. A string, because Node and Vite each load their own copy of this file. */
export const DESIGN_KEY = 'mail:design-system';

/** The plain look a workspace starts with. */
export const defaultDesignSystem: DesignSystem = {
  brand: { name: 'Your brand' },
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
  fonts: {
    body: ['Arial', 'Helvetica', 'sans-serif'],
    heading: ['Arial', 'Helvetica', 'sans-serif'],
    label: ['Arial', 'Helvetica', 'sans-serif'],
    code: ['Courier New', 'monospace'],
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
    social: { style: 'icons', radius: 8, x: 12, y: 6, gap: 8 },
  },
};

const isGroup = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** `changes` laid over `base`, group by group. A list or a single value replaces. */
function overlay(base: unknown, changes: unknown): unknown {
  if (changes === undefined) return base;
  if (!isGroup(base) || !isGroup(changes)) return changes;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(changes)) {
    // defineProperty, so that a key such as __proto__ is an ordinary (and refused) key.
    Object.defineProperty(out, key, { value: overlay(out[key], value), enumerable: true, writable: true, configurable: true });
  }
  return out;
}

export class DesignSystemError extends Error {}

/** A design system with `changes` made to `base`. Says which value is wrong if one is. */
export function changeDesignSystem(base: DesignSystem, changes: unknown, at = 'designSystem'): DesignSystem {
  const parsed = designSystemSchema.safeParse(overlay(base, changes));
  if (parsed.success) return parsed.data;
  const problems = parsed.error.issues.map((issue) => `"${[at, ...issue.path].join('.')}": ${issue.message}`);
  throw new DesignSystemError(problems.join('; '));
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** The Tailwind `@theme` block: the colours and fonts that classes name. */
export function designCss(design: DesignSystem): string {
  const lines = [
    ...Object.entries(design.colors).map(([name, value]) => `--color-${kebab(name)}: ${value};`),
    `--font-sans: ${fontStack(design.fonts.body)};`,
    `--font-heading: ${fontStack(design.fonts.heading)};`,
    `--font-mono: ${fontStack(design.fonts.code)};`,
    `--font-label: ${fontStack(design.fonts.label)};`,
    `--radius-theme: ${design.shape.radius.button}px;`,
  ];
  return `@theme {\n  ${lines.join('\n  ')}\n}`;
}
