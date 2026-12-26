// A style a workspace saves for one block, such as a second kind of button.
import { z } from 'zod';
import { changeDesignSystem, DesignSystemError, type DesignSystem, type DesignSystemChanges } from './design-system.ts';

const values = z.record(z.string(), z.unknown()).optional();
/**
 * It may change what belongs to a block. The colours, the fonts and the width of the email
 * stay the workspace's.
 */
export const variantSchema = z.strictObject({
  block: z.string().max(40),
  name: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'A style name uses small letters, digits and hyphens.'),
  label: z.string().min(1).max(60),
  /** The built-in style of the block that it starts from. */
  base: z.string().max(40).optional(),
  style: z
    .strictObject({
      type: values,
      shape: values,
      components: values,
      spacing: z.strictObject({ gap: values, header: values, footer: values }).optional(),
    })
    .default({}),
});

export const variantsSchema = z
  .array(variantSchema)
  .max(100)
  .default([])
  .superRefine((variants, context) => {
    const seen = new Set<string>();
    for (const { block, name } of variants) {
      if (seen.has(`${block} ${name}`)) context.addIssue({ code: 'custom', message: `${block} has two styles called ${name}.` });
      seen.add(`${block} ${name}`);
    }
  });

export type VariantStyle = Pick<DesignSystemChanges, 'type' | 'shape' | 'components'> & {
  spacing?: Pick<NonNullable<DesignSystemChanges['spacing']>, 'gap' | 'header' | 'footer'>;
};
/** A saved style as it is written and stored. */
export type SavedStyle = Omit<z.input<typeof variantSchema>, 'style'> & { style?: VariantStyle };
/** A saved style as it is drawn: with the whole design system its block then reads. */
export type Variant = Omit<z.output<typeof variantSchema>, 'style'> & { design: DesignSystem };

/** Each style laid over the design system. Says which value is wrong if one is. */
export function resolveVariants(designSystem: DesignSystem, saved: unknown): Variant[] {
  const parsed = variantsSchema.safeParse(saved);
  if (!parsed.success) {
    throw new DesignSystemError(parsed.error.issues.map((issue) => `"${['variants', ...issue.path].join('.')}": ${issue.message}`).join('; '));
  }
  return parsed.data.map(({ style, ...variant }, i) => ({ ...variant, design: changeDesignSystem(designSystem, style, `variants.${i}.style`) }));
}
