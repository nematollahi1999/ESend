// workspaces/<name>/workspace.ts: how one app's field names fill each template.
// Phase 3 adds themes to the same file.
import { z } from 'zod';

const mapping = z.record(z.string(), z.union([z.string(), z.strictObject({ condition: z.string() })]));
const targets = z.strictObject({ whmcs: mapping.optional(), handlebars: mapping.optional(), liquid: mapping.optional() });
const workspace = z.strictObject({ mappings: z.record(z.string(), targets).default({}) });

/**
 * Keys are schema fields (`customer.firstName`, a list such as `items`, or a field of
 * its items, `items.description`). Values are the app's names, or for a true/false
 * field a `condition` written in the target's own language.
 */
export type Mapping = z.infer<typeof mapping>;
export type Workspace = z.input<typeof workspace>;

export const defineWorkspace = (value: Workspace): Workspace => value;

export function parseWorkspace(value: unknown, name: string): z.output<typeof workspace> {
  const parsed = workspace.safeParse(value);
  if (parsed.success) return parsed.data;
  const problems = parsed.error.issues.map((i) => `"${i.path.join('.') || 'default export'}": ${i.message}`);
  throw new Error(`workspaces/${name}/workspace.ts is not valid. ${problems.join('; ')}`);
}
