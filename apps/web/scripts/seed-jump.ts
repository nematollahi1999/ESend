// Makes the Jump workspace of an account, from workspaces/jump: its design system, merge
// fields and starting points. `pnpm seed:jump <email address>`; DATABASE_URL says where.
// The templates in workspaces/jump/templates are never read.
import { randomBytes } from 'node:crypto';
import { parseDesign } from '@mail/blocks/design/model';
import { parseWorkspace } from '@mail/core/workspace';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import jump from '../../../workspaces/jump/workspace.ts';
import { designSystem, member, template, templateDraft, user, workspace } from '../src/lib/server/db/schema.ts';

/** A reason to stop that is written to be shown. */
class Stop extends Error {}

async function seed(address: string): Promise<string> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Stop('Set DATABASE_URL. See apps/web/.env.example.');
  // Checked before anything is written.
  const settings = parseWorkspace(jump, 'jump');
  const starters = Object.entries(settings.starters).map(([slug, { design, sample }]) => ({ slug, design: parseDesign(design), sample }));
  const slug = `jump-${randomBytes(4).toString('hex')}`;

  const pool = new pg.Pool({ connectionString: url });
  try {
    await drizzle(pool).transaction(async (tx) => {
      const [person] = await tx
        .select({ id: user.id, email: user.email, confirmed: user.emailVerified })
        .from(user)
        .where(eq(sql`lower(${user.email})`, address.toLowerCase()));
      if (!person) throw new Stop('No account has that address. Sign up first, then run this again.');
      if (!person.confirmed) throw new Stop('That account’s address has not been confirmed yet.');
      const [held] = await tx
        .select({ id: workspace.id })
        .from(member)
        .innerJoin(workspace, eq(workspace.id, member.workspaceId))
        .where(and(eq(member.userId, person.id), eq(member.role, 'owner'), eq(workspace.name, settings.name)));
      if (held) throw new Stop(`That account already has a ${settings.name} workspace.`);

      const [made] = await tx
        .insert(workspace)
        .values({ slug, name: settings.name, mergeFields: settings.mergeFields })
        .returning({ id: workspace.id });
      await tx.insert(member).values({ workspaceId: made!.id, userId: person.id, email: person.email.toLowerCase(), role: 'owner' });
      await tx.insert(designSystem).values({ workspaceId: made!.id, values: settings.designSystem });
      for (const starter of starters) {
        const [added] = await tx
          .insert(template)
          .values({ workspaceId: made!.id, slug: starter.slug, title: starter.design.title })
          .returning({ id: template.id });
        await tx.insert(templateDraft).values({ templateId: added!.id, design: starter.design, sample: starter.sample, editedBy: person.id });
      }
    });
  } finally {
    await pool.end();
  }

  const lines = [`Made the workspace ${slug} with ${starters.length} templates: ${starters.map((s) => s.slug).join(', ')}.`];
  if (settings.variants.length) {
    lines.push(`Not imported: ${settings.variants.length} saved block styles. The database has no place for them yet.`);
  }
  lines.push(`Open /builder#/${slug}`);
  return lines.join('\n');
}

// pnpm may pass a `--` on.
const [address] = process.argv.slice(2).filter((arg) => arg !== '--');
try {
  if (!address) throw new Stop('Usage: pnpm seed:jump <email address of an account>');
  console.log(await seed(address));
} catch (problem) {
  // A database error can carry the address, so only its kind is said.
  const { name, code } = problem as { name?: string; code?: string };
  console.error(problem instanceof Stop ? problem.message : `The seed failed: ${[name, code].filter(Boolean).join(' ')}. Is the database up to date?`);
  process.exitCode = 1;
}
