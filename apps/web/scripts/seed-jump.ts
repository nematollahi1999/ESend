// Makes the Jump workspace of an account, from workspaces/jump: its design system, merge
// fields and starting points. `pnpm seed:jump <email address>`; DATABASE_URL says where.
// The templates in workspaces/jump/templates are never read.
import { randomBytes } from 'node:crypto';
import { parseDesign } from '@mail/blocks/design/model';
import { subjectOf } from '@mail/builder/operations';
import { variantsSchema } from '@mail/core/variants';
import { parseWorkspace } from '@mail/core/workspace';
import pg from 'pg';
import jump from '../../../workspaces/jump/workspace.ts';

/** A reason to stop that is written to be shown. */
class Stop extends Error {}

async function seed(address: string): Promise<string> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Stop('Set DATABASE_URL. See apps/server/.env.example.');
  // Checked before anything is written.
  const settings = parseWorkspace(jump, 'jump');
  const starters = Object.entries(settings.starters).map(([slug, { design, sample }]) => ({ slug, design: parseDesign(design), sample }));
  const slug = `jump-${randomBytes(4).toString('hex')}`;

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('begin');
    const one = async <T extends pg.QueryResultRow>(sql: string, values: unknown[]) => (await client.query<T>(sql, values)).rows[0];
    const person = await one<{ id: string; email: string; confirmed: boolean }>(
      'select id, email, email_verified as confirmed from "user" where email = $1',
      [address.toLowerCase()],
    );
    if (!person) throw new Stop('No account has that address. Sign up first, then run this again.');
    if (!person.confirmed) throw new Stop('That account’s address has not been confirmed yet.');
    const held = await one(
      `select 1 from member m join workspace w on w.id = m.workspace_id where m.user_id = $1 and m.role = 'owner' and w.name = $2`,
      [person.id, settings.name],
    );
    if (held) throw new Stop(`That account already has a ${settings.name} workspace.`);

    const made = await one<{ id: string }>(
      'insert into workspace (slug, name, merge_fields, created_by) values ($1, $2, $3, $4) returning id',
      [slug, settings.name, JSON.stringify(settings.mergeFields), person.id],
    );
    await client.query("insert into member (workspace_id, user_id, email, role) values ($1, $2, $3, 'owner')", [made!.id, person.id, person.email]);
    await client.query('insert into design_system (workspace_id, values) values ($1, $2)', [made!.id, JSON.stringify(settings.designSystem)]);
    for (const [position, style] of variantsSchema.parse(jump.variants).entries()) {
      await client.query('insert into variant (workspace_id, position, block, name, settings) values ($1, $2, $3, $4, $5)', [
        made!.id,
        position,
        style.block,
        style.name,
        JSON.stringify(style),
      ]);
    }
    for (const starter of starters) {
      const added = await one<{ id: string }>('insert into template (workspace_id, slug, title, subject) values ($1, $2, $3, $4) returning id', [
        made!.id,
        starter.slug,
        starter.design.title,
        subjectOf(starter.design),
      ]);
      await client.query('insert into template_draft (template_id, design, sample, edited_by) values ($1, $2, $3, $4)', [
        added!.id,
        JSON.stringify(starter.design),
        JSON.stringify(starter.sample),
        person.id,
      ]);
    }
    await client.query('commit');
  } finally {
    // Ending without a commit rolls back.
    await client.end();
  }

  const lines = [`Made the workspace ${slug} with ${starters.length} templates: ${starters.map((s) => s.slug).join(', ')}.`];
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
