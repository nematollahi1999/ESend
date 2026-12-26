import { BETTER_AUTH_SECRET, DATABASE_URL, ORIGIN } from '$app/env/private';

/** Called once as the app starts, so that a missing value is said then and not at first use. */
export function checkConfig(): void {
  const missing = [
    !DATABASE_URL && 'DATABASE_URL',
    BETTER_AUTH_SECRET.length < 32 && 'BETTER_AUTH_SECRET (32 characters or more: openssl rand -base64 32)',
    !ORIGIN && 'ORIGIN',
  ].filter(Boolean);
  if (missing.length) throw new Error(`Set ${missing.join(', ')}. See apps/web/.env.example.`);
}
