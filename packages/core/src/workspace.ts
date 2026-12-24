// workspaces/<name>/workspace.ts: one app. Its look, the templates it shares with other
// apps, what "New template" offers it, and how its field names fill a shared template.
import { z } from 'zod';
import { defaultTheme, type Theme } from './theme.ts';

const hex = z.string().regex(/^#[0-9a-f]{6}$/i, 'A colour is six hex digits, such as #2bab89.');
const address = z.string().regex(/^https:\/\/\S+$/i, 'An address starts with https://.');
const size = z.int().positive();

const colors = z.strictObject(
  Object.fromEntries(Object.keys(defaultTheme.colors).map((name) => [name, hex.optional()])) as Record<
    keyof Theme['colors'],
    z.ZodOptional<typeof hex>
  >,
);

const theme = z.strictObject({
  brandName: z.string().min(1).optional(),
  logo: z.strictObject({ src: address, width: size, alt: z.string() }).optional(),
  brandAccent: z.string().optional(),
  homeUrl: address.optional(),
  backdrop: address.optional(),
  divider: z.strictObject({ src: address, width: size, height: size }).optional(),
  footer: z
    .strictObject({ lines: z.array(z.string()), social: z.array(z.strictObject({ label: z.string(), icon: address, url: address })) })
    .optional(),
  colors: colors.optional(),
  fontFamily: z.string().min(1).optional(),
  monoFontFamily: z.string().min(1).optional(),
  labelFontFamily: z.string().min(1).optional(),
  radius: z.int().min(0).optional(),
});

const mapping = z.record(z.string(), z.union([z.string(), z.strictObject({ condition: z.string() })]));
const targets = z.strictObject({ whmcs: mapping.optional(), handlebars: mapping.optional(), liquid: mapping.optional() });

const starter = z.strictObject({
  label: z.string().min(1),
  about: z.string().optional(),
  // Whether it is a design is for the blocks package to say, when one is made from it.
  design: z.looseObject({}),
  sample: z.record(z.string(), z.unknown()),
});

const workspace = z.strictObject({
  name: z.string().min(1),
  theme: theme.default({}),
  /** Names of templates in templates/ that this app also uses. */
  shared: z.array(z.string()).default([]),
  starters: z.record(z.string(), starter).default({}),
  mappings: z.record(z.string(), targets).default({}),
});

/**
 * Keys are schema fields (`customer.firstName`, a list such as `items`, or a field of
 * its items, `items.description`). Values are the app's names, or for a true/false
 * field a `condition` written in the target's own language.
 */
export type Mapping = z.infer<typeof mapping>;

/** A workspace as it is written in workspace.ts. Only the name is needed. */
export type Workspace = Omit<z.input<typeof workspace>, 'theme' | 'starters'> & {
  theme?: Partial<Omit<Theme, 'colors'>> & { colors?: Partial<Theme['colors']> };
  starters?: Record<string, { label: string; about?: string; design: object; sample: Record<string, unknown> }>;
};
export type ParsedWorkspace = z.output<typeof workspace>;

export const defineWorkspace = (value: Workspace): Workspace => value;

export function parseWorkspace(value: unknown, name: string): ParsedWorkspace {
  const parsed = workspace.safeParse(value);
  if (parsed.success) return parsed.data;
  const problems = parsed.error.issues.map((i) => `"${i.path.join('.') || 'default export'}": ${i.message}`);
  throw new Error(`workspaces/${name}/workspace.ts is not valid. ${problems.join('; ')}`);
}

/** The plain theme, with what the workspace changes. Its name is the brand until it says otherwise. */
export function workspaceTheme(value: ParsedWorkspace): Theme {
  const { colors: changed, ...rest } = value.theme;
  return { ...defaultTheme, brandName: value.name, ...rest, colors: { ...defaultTheme.colors, ...changed } } as Theme;
}
