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

const itemName = z.string().regex(/^[A-Za-z_]\w*$/, 'A field name uses letters, digits and underscores.');
const mergeField = z
  .strictObject({
    name: itemName,
    label: z.string().min(1),
    type: z.enum(['text', 'url', 'boolean', 'list']),
    /** Shown in the preview. */
    example: z.union([z.string(), z.boolean(), z.array(z.record(z.string(), z.string()))]),
    /** The parts of each entry of a list. */
    fields: z.array(z.strictObject({ name: itemName, type: z.enum(['text', 'url']) })).min(1).optional(),
    /** Where the name comes from. */
    source: z.string().optional(),
    /** Nobody has checked that the app really sends it. */
    unconfirmed: z.boolean().optional(),
    note: z.string().optional(),
  })
  .superRefine((field, context) => {
    const wanted = field.type === 'list' ? 'object' : field.type === 'boolean' ? 'boolean' : 'string';
    if (typeof field.example !== wanted) {
      context.addIssue({ code: 'custom', path: ['example'], message: `The example of ${field.name} does not suit a ${field.type} field.` });
    }
    if ((field.type === 'list') !== !!field.fields) {
      context.addIssue({ code: 'custom', path: ['fields'], message: `A list, and only a list, names the parts of its entries (${field.name}).` });
    }
  });
const mergeGroup = z.strictObject({ name: z.string().min(1), fields: z.array(mergeField) });

const workspace = z.strictObject({
  name: z.string().min(1),
  theme: theme.default({}),
  /** Names of templates in templates/ that this app also uses. */
  shared: z.array(z.string()).default([]),
  starters: z.record(z.string(), starter).default({}),
  /** The data this app can send, offered in the builder. */
  mergeFields: z
    .array(mergeGroup)
    .default([])
    .superRefine((groups, context) => {
      const seen = new Set<string>();
      for (const { name } of groups.flatMap((group) => group.fields)) {
        if (seen.has(name)) context.addIssue({ code: 'custom', message: `The field ${name} is listed twice.` });
        seen.add(name);
      }
    }),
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
export type MergeField = z.infer<typeof mergeField>;
export type MergeGroup = z.infer<typeof mergeGroup>;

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
