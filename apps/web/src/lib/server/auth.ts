// Sign-up and sign-in with an email address and a password.
//
// The password is chosen from a link in an email, never on sign-up. Otherwise anyone could
// sign up with someone else's address and a password of their own, and have that account
// once its real owner confirmed it, with every workspace the owner is added to.
import { randomBytes } from 'node:crypto';
import { BETTER_AUTH_SECRET, ORIGIN, RATE_LIMIT } from '$app/env/private';
import { getRequestEvent } from '$app/server';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware } from 'better-auth/api';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { db } from './db/index.ts';
import { account, session, user, verification } from './db/schema.ts';
import { sendNote } from './mail.ts';
import { safeNext } from './next.ts';

export const MIN_PASSWORD = 10;

/** Holds the address a request came from. `hooks.server.ts` writes it over whatever was sent. */
export const CLIENT_ADDRESS = 'x-client-address';

/** Sends an unconfirmed person the link on which they choose their password. */
async function sendConfirmation(email: string, next = '/'): Promise<void> {
  const query = new URLSearchParams({ next }).toString().replaceAll('*', '%2A');
  await auth().api.requestPasswordReset({ body: { email, redirectTo: `/reset-password?${query}` } });
}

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
      sendResetPassword: async ({ user: to, url }): Promise<void> => {
        sendNote({
          to: to.email,
          ...(to.emailVerified
            ? {
                subject: 'Set a new password',
                text: ['Someone asked to set a new password for your account. If it was not you, ignore this email.'],
                link: { label: 'Set a new password', url },
              }
            : {
                subject: 'Confirm your email address',
                text: ['Choose a password to confirm your address and start using your account. If you did not sign up, ignore this email.'],
                link: { label: 'Choose a password', url },
              }),
        });
      },
      // Only the reader of the mailbox has the link, so using it confirms the address.
      onPasswordReset: async ({ user: who }): Promise<void> => {
        if (!who.emailVerified) await (await auth().$context).internalAdapter.updateUser(who.id, { emailVerified: true });
      },
      onExistingUserSignUp: async ({ user: who }): Promise<void> => {
        if (!who.emailVerified) await sendConfirmation(who.email);
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      // Better Auth's own link would confirm on opening, so it is never sent.
      sendVerificationEmail: async ({ user: to, url }): Promise<void> => {
        await sendConfirmation(to.email, safeNext(new URL(url).searchParams.get('callbackURL')));
      },
    },
    disabledPaths: ['/verify-email'],
    hooks: {
      // The sign-up endpoint is public and takes a password. It gets one that nobody knows.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-up/email') return;
        return { context: { body: { ...ctx.body, password: randomBytes(32).toString('base64url') } } };
      }),
    },
    rateLimit: { enabled: RATE_LIMIT !== 'off' },
    advanced: { ipAddress: { ipAddressHeaders: [CLIENT_ADDRESS] } },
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
