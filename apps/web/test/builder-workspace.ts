// A workspace put straight into the test database, for the builder's tests: the screen
// that creates one is not the builder's.
import { randomBytes } from 'node:crypto';
import { query } from './harness.ts';

export async function makeWorkspace(
  person: { id: string; email: string },
  { name = 'Shop', designSystem = {} as object, mergeFields = [] as object[], role = 'owner' } = {},
): Promise<string> {
  const slug = `shop-${randomBytes(4).toString('hex')}`;
  const [made] = await query<{ id: string }>('insert into workspace (slug, name, merge_fields) values ($1, $2, $3) returning id', [
    slug,
    name,
    JSON.stringify(mergeFields),
  ]);
  await query('insert into member (workspace_id, user_id, email, role) values ($1, $2, $3, $4)', [made!.id, person.id, person.email, role]);
  await query('insert into design_system (workspace_id, values) values ($1, $2)', [made!.id, JSON.stringify(designSystem)]);
  return slug;
}
