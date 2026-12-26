// Sign-up and sign-in with an email address and a password. An address must be confirmed
// before it can be used.
import { BETTER_AUTH_SECRET, ORIGIN, RATE_LIMIT } from '$app/env/private';
import { getRequestEvent } from '$app/server';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { db } from './db/index.ts';
import { account, session, user, verification } from './db/schema.ts';
import { sendNote } from './mail.ts';

export const MIN_PASSWORD = 10;

const create = () =>
  betterAuth({
    baseURL: ORIGIN,
    secret: BETTER_AUTH_SECRET,
    database: drizzleAdapter(db(), { provider: 'pg', schema: { user, session, account, verification } }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: MIN_PASSWORD,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user: to, url }) => {
        sendNote({
          to: to.email,
          subject: 'Set a new password',
          text: ['Someone asked to set a new password for your account. If it was not you, ignore this email.'],
          link: { label: 'Set a new password', url },
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user: to, url }) => {
        sendNote({
          to: to.email,
          subject: 'Confirm your email address',
          text: ['Confirm your address to start using your account. If you did not sign up, ignore this email.'],
          link: { label: 'Confirm my address', url },
        });
      },
    },
    rateLimit: { enabled: RATE_LIMIT !== 'off' },
    telemetry: { enabled: false },
    logger: {
      level: 'error',
      // What it passes beside the message can hold what a person typed, so it is dropped.
      log: (level, message) => console.error(`auth ${level}: ${message.replace(/\S+@\S+/g, '[address]')}`),
    },
    // Keep last: it writes the cookies that the others set.
    plugins: [sveltekitCookies(getRequestEvent)],
  });

let instance: ReturnType<typeof create> | undefined;
/** Made when first used: building the app must not need a database or a secret. */
export const auth = () => (instance ??= create());
