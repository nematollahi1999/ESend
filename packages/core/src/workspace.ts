// workspaces/<name>/workspace.ts: one app. Its design system, the templates it shares with other
// apps, what "New template" offers it, and how its field names fill a shared template.
import { z } from 'zod';
import { changeDesignSystem, defaultDesignSystem, DesignSystemError, type DesignSystem, type DesignSystemChanges } from './design-system.ts';
import { resolveVariants, variantsSchema, type SavedStyle, type Variant } from './variants.ts';

export type { Variant };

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
  /** What differs from the plain design system. It is checked once it is laid over it. */
  designSystem: z.record(z.string(), z.unknown()).default({}),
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
  variants: variantsSchema,
});

/**
 * Keys are schema fields (`customer.firstName`, a list such as `items`, or a field of
 * its items, `items.description`). Values are the app's names, or for a true/false
 * field a `condition` written in the target's own language.
 */
export type Mapping = z.infer<typeof mapping>;

/** A workspace as it is written in workspace.ts. Only the name is needed. */
export type Workspace = Omit<z.input<typeof workspace>, 'designSystem' | 'starters' | 'variants'> & {
  designSystem?: DesignSystemChanges;
  variants?: SavedStyle[];
  starters?: Record<string, { label: string; about?: string; design: object; sample: Record<string, unknown> }>;
};
/** As it is read: the design system is complete. */
export type ParsedWorkspace = Omit<z.output<typeof workspace>, 'designSystem' | 'variants'> & {
  designSystem: DesignSystem;
  variants: Variant[];
};
export type MergeField = z.infer<typeof mergeField>;
export type MergeGroup = z.infer<typeof mergeGroup>;

export const defineWorkspace = (value: Workspace): Workspace => value;

export function parseWorkspace(value: unknown, name: string): ParsedWorkspace {
  const invalid = (problems: string) => new Error(`workspaces/${name}/workspace.ts is not valid. ${problems}`);
  const parsed = workspace.safeParse(value);
  if (!parsed.success) {
    throw invalid(parsed.error.issues.map((i) => `"${i.path.join('.') || 'default export'}": ${i.message}`).join('; '));
  }
  // The workspace's name is the brand until its design system says otherwise.
  const plain = { ...defaultDesignSystem, brand: { name: parsed.data.name } };
  try {
    const designSystem = changeDesignSystem(plain, parsed.data.designSystem);
    const variants = resolveVariants(designSystem, parsed.data.variants);
    return { ...parsed.data, designSystem, variants };
  } catch (problem) {
    throw problem instanceof DesignSystemError ? invalid(problem.message) : problem;
  }
}
