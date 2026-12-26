// The people of a workspace. Only its owners see or change them.
import { Refused } from '@mail/builder/operations';
import { and, asc, count, eq, isNotNull } from 'drizzle-orm';
import { requireOwner, type Scope } from '../access.ts';
import { db } from '../db/index.ts';
import { member, ROLES, workspace, type Role } from '../db/schema.ts';

/** How many a workspace holds, joined or not, so that one cannot fill the database. */
const MOST = 100;

export interface Member {
  id: string;
  email: string;
  role: Role;
  /** False until that person has used the app with this address confirmed. */
  joined: boolean;
  you: boolean;
}

export async function membersOf(scope: Scope): Promise<Member[]> {
  requireOwner(scope);
  const rows = await db()
    .select({ id: member.id, email: member.email, role: member.role, userId: member.userId })
    .from(member)
    .where(eq(member.workspaceId, scope.workspaceId))
    .orderBy(asc(member.createdAt), asc(member.email));
  return rows.map(({ userId, ...row }) => ({ ...row, joined: userId !== null, you: userId === scope.userId }));
}

const role = (value: unknown): Role => {
  if (!ROLES.includes(value as Role)) throw new Refused(400, `A role is ${ROLES.join(' or ')}.`);
  return value as Role;
};

/**
 * One plain address. The marks refused here are those a mailer reads as a name or as a list
 * of addresses: `a<b@example.com>` would be kept as one address and sent to another.
 */
const PART = String.raw`[^\s@<>()\[\]\\,;:"\p{Cc}]+`;
const ADDRESS = new RegExp(`^${PART}@${PART}\\.${PART}$`, 'u');

/**
 * Adds an address. The person gets the workspace when they next use the app, so nothing
 * here says whether that address has an account. Returns the address, to write to it.
 */
export async function addMember(scope: Scope, typed: unknown, as: unknown): Promise<{ email: string; added: boolean }> {
  requireOwner(scope);
  const email = typeof typed === 'string' ? typed.trim().toLowerCase() : '';
  if (email.length > 254 || !ADDRESS.test(email)) throw new Refused(400, 'Enter an email address.');
  const given = role(as);
  const added = await db().transaction(async (tx) => {
    // Locked, so that additions sent together cannot pass the limit.
    await tx.select({ id: workspace.id }).from(workspace).where(eq(workspace.id, scope.workspaceId)).for('update');
    const here = eq(member.workspaceId, scope.workspaceId);
    const [already] = await tx.select({ id: member.id }).from(member).where(and(here, eq(member.email, email)));
    if (already) return false;
    const [before] = await tx.select({ total: count() }).from(member).where(here);
    if (before!.total >= MOST) throw new Refused(409, `A workspace can have ${MOST} members.`);
    await tx.insert(member).values({ workspaceId: scope.workspaceId, email, role: given });
    return true;
  });
  return { email, added };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Removes or changes one member of this workspace, never leaving it without an owner. */
async function change(scope: Scope, id: unknown, next: Role | null): Promise<void> {
  requireOwner(scope);
  const missing = () => new Refused(404, 'There is no such member.');
  if (typeof id !== 'string' || !UUID.test(id)) throw missing();
  await db().transaction(async (tx) => {
    // Locked, so that two owners cannot remove each other at once.
    const owners = await tx
      .select({ id: member.id })
      .from(member)
      .where(and(eq(member.workspaceId, scope.workspaceId), eq(member.role, 'owner'), isNotNull(member.userId)))
      .for('update');
    // Both conditions, so that an id from another workspace finds nothing.
    const here = and(eq(member.id, id), eq(member.workspaceId, scope.workspaceId));
    const [found] = await tx.select({ role: member.role }).from(member).where(here);
    if (!found) throw missing();
    if (next !== 'owner' && owners.length === 1 && owners[0]!.id === id) {
      throw new Refused(409, 'A workspace needs an owner. Make someone else an owner first.');
    }
    if (next) await tx.update(member).set({ role: next }).where(here);
    else await tx.delete(member).where(here);
  });
}

export const removeMember = (scope: Scope, id: unknown) => change(scope, id, null);
export const setRole = (scope: Scope, id: unknown, as: unknown) => change(scope, id, role(as));
