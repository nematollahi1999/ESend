// Who may reach what. Every query of a workspace's data takes a `Scope`, and the only way
// to get one is to be a member of that workspace.
import { Refused } from '@mail/builder/operations';
import { and, eq } from 'drizzle-orm';
import { db } from './db/index.ts';
import { member, workspace, type Role } from './db/schema.ts';

export interface Scope {
  readonly workspaceId: string;
  readonly userId: string;
  readonly role: Role;
  readonly slug: string;
  readonly name: string;
}

/** The same answer for a workspace that is not there and one that is someone else's. */
const none = () => new Refused(404, 'There is no such workspace.');

export async function scopeFor(userId: string, slug: string): Promise<Scope> {
  const [found] = await db()
    .select({ workspaceId: workspace.id, role: member.role, slug: workspace.slug, name: workspace.name })
    .from(member)
    .innerJoin(workspace, eq(workspace.id, member.workspaceId))
    .where(and(eq(member.userId, userId), eq(workspace.slug, slug), eq(workspace.status, 'active')))
    .limit(1);
  if (!found) throw none();
  return { ...found, userId };
}

export function requireOwner(scope: Scope): void {
  if (scope.role !== 'owner') throw new Refused(403, 'Only an owner of the workspace can do this.');
}
