import { fail, redirect } from '@sveltejs/kit';
import { afterConfirming, askAuth, cleanEmail, emailProblem, formFields, passwordProblem, problemFor } from '#lib/server/account.ts';
import { MIN_PASSWORD } from '#lib/server/auth.ts';
import { safeNext } from '#lib/server/next.ts';
import type { Actions, PageServerLoad } from './$types';

const MAX_NAME = 100;

export const load: PageServerLoad = ({ locals, url }) => {
  if (locals.user) redirect(303, '/');
  return { next: safeNext(url.searchParams.get('next')), minPassword: MIN_PASSWORD };
};

export const actions: Actions = {
  default: async (event) => {
    if (event.locals.user) redirect(303, '/');
    const field = await formFields(event.request);
    const name = field('name').trim();
    const email = cleanEmail(field('email'));
    const password = field('password');
    const next = safeNext(field('next'));
    // The password is never sent back.
    const typed = { name, email, next };

    const errors = {
      name: !name ? 'Enter your name.' : name.length > MAX_NAME ? `Use at most ${MAX_NAME} characters.` : undefined,
      email: emailProblem(email),
      password: passwordProblem(password),
    };
    if (errors.name || errors.email || errors.password) return fail(400, { ...typed, errors });

    // A taken address gets the same answer as a new one, from Better Auth and from here.
    const answer = await askAuth(event, '/sign-up/email', { name, email, password, callbackURL: afterConfirming(next) });
    if (!answer.ok) return fail(answer.status, { ...typed, problem: problemFor(answer) });
    return { ...typed, sent: true };
  },
};
