import { fail, redirect } from '@sveltejs/kit';
import { askAuth, formFields, passwordProblem, problemFor } from '#lib/server/account.ts';
import { MIN_PASSWORD } from '#lib/server/auth.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, setHeaders }) => {
  // The page holds the token from the email.
  setHeaders({ 'cache-control': 'no-store' });
  const token = url.searchParams.has('error') ? '' : (url.searchParams.get('token') ?? '');
  return { token, minPassword: MIN_PASSWORD };
};

export const actions: Actions = {
  default: async (event) => {
    const field = await formFields(event.request);
    const token = field('token');
    const password = field('password');
    if (!token) return fail(400, { badLink: true });
    const wrong = passwordProblem(password);
    if (wrong) return fail(400, { token, errors: { password: wrong } });

    // This also ends every session of the account.
    const answer = await askAuth(event, '/reset-password', { token, newPassword: password });
    if (answer.ok) redirect(303, '/sign-in?reset=done');
    if (answer.code === 'INVALID_TOKEN') return fail(400, { badLink: true });
    return fail(answer.status, { token, problem: problemFor(answer) });
  },
};
