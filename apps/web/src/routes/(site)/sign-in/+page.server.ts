import { fail, redirect } from '@sveltejs/kit';
import { askAuth, cleanEmail, emailProblem, formFields, passwordProblem, problemFor } from '#lib/server/account.ts';
import { safeNext } from '#lib/server/next.ts';
import type { Actions, PageServerLoad } from './$types';

const WRONG = 'The email address or password is not right.';

export const load: PageServerLoad = ({ locals, url }) => {
  const next = safeNext(url.searchParams.get('next'));
  if (locals.user) redirect(303, next);
  return { next, passwordSet: url.searchParams.get('reset') === 'done' };
};

export const actions: Actions = {
  signIn: async (event) => {
    const field = await formFields(event.request);
    const next = safeNext(field('next'));
    if (event.locals.user) redirect(303, next);
    const email = cleanEmail(field('email'));
    const password = field('password');
    const typed = { email, next };

    const errors = { email: emailProblem(email), password: password ? undefined : 'Enter your password.' };
    if (errors.email || errors.password) return fail(400, { ...typed, errors });
    // No stored password is this long, so there is nothing to ask.
    if (passwordProblem(password)?.startsWith('Use at most')) return fail(401, { ...typed, problem: WRONG });

    const answer = await askAuth(event, '/sign-in/email', { email, password });
    if (answer.ok) redirect(303, next);
    const wrong = answer.code === 'INVALID_EMAIL_OR_PASSWORD' || answer.code === 'EMAIL_NOT_VERIFIED';
    return fail(wrong ? 401 : answer.status, { ...typed, problem: wrong ? WRONG : problemFor(answer) });
  },
};
