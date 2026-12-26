import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` writes a migration from the schema. It needs no database.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/lib/server/db/schema.ts',
  out: './drizzle',
});
