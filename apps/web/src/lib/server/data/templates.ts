// A workspace's templates. Each has one draft, which the builder edits. Publishing and
// versions are Milestone 4.
import { parseDesign, upgradeDesign, type Design } from '@mail/blocks/design/model';
import { Refused, subjectOf, taken } from '@mail/builder/operations';
import { and, asc, eq } from 'drizzle-orm';
import type { Scope } from '../access.ts';
import { db } from '../db/index.ts';
import { template, templateDraft } from '../db/schema.ts';

/** How many a workspace may hold, so that one cannot fill the database. */
const MOST = 200;

const missing = () => new Refused(404, 'There is no such template.');

/** The one template of this workspace with that name. */
const named = (scope: Scope, slug: string) => and(eq(template.workspaceId, scope.workspaceId), eq(template.slug, slug));

export async function templatesOf(scope: Scope) {
  const rows = await db()
    .select({ name: template.slug, design: templateDraft.design, updated: templateDraft.updatedAt })
    .from(template)
    .innerJoin(templateDraft, eq(templateDraft.templateId, template.id))
    .where(eq(template.workspaceId, scope.workspaceId))
    .orderBy(asc(template.slug));
  return rows.map(({ name, design, updated }) => {
    let subject: string | null = null;
    try {
      subject = subjectOf(parseDesign(design));
    } catch {
      // Opening the template says what is wrong with it.
    }
    return { name, visual: true, shared: false, subject, updated: updated.toISOString() };
  });
}

export async function readTemplate(scope: Scope, slug: string) {
  const [found] = await db()
    .select({ design: templateDraft.design, sample: templateDraft.sample })
    .from(template)
    .innerJoin(templateDraft, eq(templateDraft.templateId, template.id))
    .where(named(scope, slug));
  if (!found) throw missing();
  return { design: upgradeDesign(found.design), sample: found.sample };
}

export async function createTemplate(scope: Scope, slug: string, design: Design, sample: Record<string, unknown>) {
  await db().transaction(async (tx) => {
    const held = await tx.select({ slug: template.slug }).from(template).where(eq(template.workspaceId, scope.workspaceId));
    if (held.length >= MOST) throw new Refused(409, `A workspace can hold ${MOST} templates.`);
    const [made] = await tx
      .insert(template)
      .values({ workspaceId: scope.workspaceId, slug, title: design.title })
      .onConflictDoNothing()
      .returning({ id: template.id });
    if (!made) throw taken(slug);
    await tx.insert(templateDraft).values({ templateId: made.id, design, sample, editedBy: scope.userId });
  });
}

export async function saveTemplate(scope: Scope, slug: string, design: Design, sample: Record<string, unknown>) {
  await db().transaction(async (tx) => {
    const [found] = await tx.update(template).set({ title: design.title }).where(named(scope, slug)).returning({ id: template.id });
    if (!found) throw missing();
    await tx
      .update(templateDraft)
      .set({ design, sample, editedBy: scope.userId, updatedAt: new Date() })
      .where(eq(templateDraft.templateId, found.id));
  });
}
