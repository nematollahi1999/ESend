// The connection. Only `#lib/server/data` and the sign-in use it: pages and endpoints go
// through the data functions, which limit every query to one workspace.
import { DATABASE_URL } from '$app/env/private';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

let database: NodePgDatabase<typeof schema> | undefined;

export function db(): NodePgDatabase<typeof schema> {
  database ??= drizzle(new pg.Pool({ connectionString: DATABASE_URL }), { schema });
  return database;
}
