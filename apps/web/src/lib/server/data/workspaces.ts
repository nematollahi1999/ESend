// Workspaces and what belongs to each as a whole.
import { randomBytes } from 'node:crypto';
import { Refused } from '@mail/builder/operations';
import { changeDesignSystem, defaultDesignSystem, type DesignSystem } from '@mail/core';
import type { MergeGroup } from '@mail/core/workspace';
import { and, asc, count, eq, isNull, sql } from 'drizzle-orm';
import type { Scope } from '../access.ts';
import { db } from '../db/index.ts';
import { asset, designSystem, member, workspace, type Role } from '../db/schema.ts';

/** How many an account may create, so that one cannot fill the database. */
const MOST = 20;

export interface MyWorkspace {
  slug: string;
  name: string;
  role: Role;
}

export function workspacesOf(userId: string): Promise<MyWorkspace[]> {
  return db()
    .select({ slug: workspace.slug, name: workspace.name, role: member.role })
    .from(member)
    .innerJoin(workspace, eq(workspace.id, member.workspaceId))
    .where(and(eq(member.userId, userId), eq(workspace.status, 'active')))
    .orderBy(asc(workspace.createdAt), asc(workspace.slug));
}

/** The name, then letters by chance: an address never says whether someone else has the name. */
function slugFor(name: string): string {
  const words = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${words || 'workspace'}-${randomBytes(4).toString('hex')}`;
}

export async function createWorkspace(person: { id: string; email: string }, typed: string): Promise<MyWorkspace> {
  const name = typed.trim();
  if (!name || name.length > 60 || /\p{Cc}/u.test(name)) throw new Refused(400, 'Give the workspace a name of 1 to 60 characters.');

  const slug = slugFor(name);
  const values = changeDesignSystem(defaultDesignSystem, { brand: { name } });
  await db().transaction(async (tx) => {
    // One at a time for each account, so that requests sent together cannot pass the limit.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${person.id}, 0))`);
    const [before] = await tx.select({ total: count() }).from(workspace).where(eq(workspace.createdBy, person.id));
    if (before!.total >= MOST) throw new Refused(409, `An account can create ${MOST} workspaces.`);
    const [made] = await tx.insert(workspace).values({ slug, name, createdBy: person.id }).returning({ id: workspace.id });
    await tx.insert(member).values({ workspaceId: made!.id, userId: person.id, email: person.email.toLowerCase(), role: 'owner' });
    await tx.insert(designSystem).values({ workspaceId: made!.id, values });
  });
  return { slug, name, role: 'owner' };
}

/** Gives a person the workspaces they were added to by address, once it is confirmed theirs. */
export async function claimMemberships(person: { id: string; email: string; emailVerified: boolean }): Promise<void> {
  if (!person.emailVerified) return;
  await db()
    .update(member)
    .set({ userId: person.id })
    .where(and(eq(member.email, person.email.toLowerCase()), isNull(member.userId)));
}

/**
 * The design system a workspace draws with. What is stored is laid over the plain one, so
 * that a value added to the format later does not break what was saved before.
 */
export async function designSystemOf(scope: Scope): Promise<DesignSystem> {
  const [found] = await db().select({ values: designSystem.values }).from(designSystem).where(eq(designSystem.workspaceId, scope.workspaceId));
  const plain = { ...defaultDesignSystem, brand: { name: scope.name } };
  return changeDesignSystem(plain, found?.values);
}

export async function mergeFieldsOf(scope: Scope): Promise<MergeGroup[]> {
  const [found] = await db().select({ fields: workspace.mergeFields }).from(workspace).where(eq(workspace.id, scope.workspaceId));
  return found?.fields ?? [];
}

export function assetsOf(scope: Scope) {
  return db()
    .select({ id: asset.id, url: asset.url, width: asset.width, height: asset.height, alt: asset.alt })
    .from(asset)
    .where(eq(asset.workspaceId, scope.workspaceId))
    .orderBy(asc(asset.createdAt));
}
