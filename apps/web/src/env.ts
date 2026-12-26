// The values the app is started with. Secrets come only from here: never write them into
// a file that is committed, or into a log. Nothing is required here, because building the
// app reads this file too: `#lib/server/config.ts` checks them when the app starts.
import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (fallback: string) => ({ schema: (value: string | undefined) => value || fallback });

export const variables = defineEnvVars({
  DATABASE_URL: optional(''),
  BETTER_AUTH_SECRET: optional(''),
  /** Where people open the app. */
  ORIGIN: optional(''),
  SMTP_HOST: optional('127.0.0.1'),
  SMTP_PORT: optional('1125'),
  SMTP_SECURE: optional('false'),
  SMTP_USER: optional(''),
  SMTP_PASSWORD: optional(''),
  MAIL_FROM: optional('Email templates <templates@localhost>'),
  /** `off` only for the tests, which sign many accounts up from one address. */
  RATE_LIMIT: optional('on'),
});
