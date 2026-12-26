import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { afterConfirming, askAuth, cleanEmail, emailProblem, formFields, passwordProblem, problemFor } from '#lib/server/account.ts';
import { safeNext } from '#lib/server/next.ts';
import type { Actions, PageServerLoad } from './$types';

const WRONG = 'The email address or password is not right.';

export const load: PageServerLoad = ({ locals, url }) => {
  const next = safeNext(url.searchParams.get('next'));
  // Also where a confirmation link ends up, with its person now signed in.
  if (locals.user) redirect(303, next);
  return { next, badLink: url.searchParams.has('error'), passwordSet: url.searchParams.get('reset') === 'done' };
};

/** What both forms of this page start with. */
async function typedIn(event: RequestEvent) {
  const field = await formFields(event.request);
  const next = safeNext(field('next'));
  if (event.locals.user) redirect(303, next);
  return { field, next, email: cleanEmail(field('email')) };
}

export const actions: Actions = {
  signIn: async (event) => {
    const { field, next, email } = await typedIn(event);
    const password = field('password');
    const typed = { email, next };

    const errors = { email: emailProblem(email), password: password ? undefined : 'Enter your password.' };
    if (errors.email || errors.password) return fail(400, { ...typed, errors });
    // No stored password is this long, so there is nothing to ask.
    if (passwordProblem(password)?.startsWith('Use at most')) return fail(401, { ...typed, problem: WRONG });

    const answer = await askAuth(event, '/sign-in/email', { email, password, callbackURL: afterConfirming(next) });
    if (answer.ok) redirect(303, next);
    // Said only to someone who knows the password, and a new link has just been sent.
    if (answer.code === 'EMAIL_NOT_VERIFIED') return fail(403, { ...typed, unconfirmed: true });
    return fail(answer.status, { ...typed, problem: answer.code === 'INVALID_EMAIL_OR_PASSWORD' ? WRONG : problemFor(answer) });
  },

  resend: async (event) => {
    const { next, email } = await typedIn(event);
    const typed = { email, next };
    const errors = { email: emailProblem(email), password: undefined };
    if (errors.email) return fail(400, { ...typed, errors });

    const answer = await askAuth(event, '/send-verification-email', { email, callbackURL: afterConfirming(next) });
    if (!answer.ok) return fail(answer.status, { ...typed, problem: problemFor(answer) });
    return { ...typed, resent: true };
  },
};
