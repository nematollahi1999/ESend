import { fail, redirect } from '@sveltejs/kit';
import { askAuth, formFields, passwordProblem, problemFor } from '#lib/server/account.ts';
import { auth, MIN_PASSWORD } from '#lib/server/auth.ts';
import { safeNext } from '#lib/server/next.ts';
import type { Actions, PageServerLoad } from './$types';

/** Whose link this is. It does not use the link up. */
async function ownerOf(token: string) {
  const { internalAdapter } = await auth().$context;
  const link = await internalAdapter.findVerificationValue(`reset-password:${token}`);
  return link ? internalAdapter.findUserById(link.value) : null;
}

export const load: PageServerLoad = async ({ url, setHeaders }) => {
  // The page holds the token from the email.
  setHeaders({ 'cache-control': 'no-store' });
  const token = url.searchParams.has('error') ? '' : (url.searchParams.get('token') ?? '');
  // However the link was asked for, someone who has not confirmed is choosing their first one.
  const who = token ? await ownerOf(token) : null;
  return { token, first: who ? !who.emailVerified : false, minPassword: MIN_PASSWORD };
};

export const actions: Actions = {
  default: async (event) => {
    const field = await formFields(event.request);
    const token = field('token');
    const password = field('password');
    if (!token) return fail(400, { badLink: true });
    const wrong = passwordProblem(password);
    if (wrong) return fail(400, { token, errors: { password: wrong } });

    const who = await ownerOf(token);
    // This also ends every session of the account.
    const answer = await askAuth(event, '/reset-password', { token, newPassword: password });
    if (answer.ok) {
      // A new account was asked for moments ago: its person goes straight in.
      if (who && !who.emailVerified && (await askAuth(event, '/sign-in/email', { email: who.email, password })).ok) {
        redirect(303, safeNext(event.url.searchParams.get('next')));
      }
      redirect(303, '/sign-in?reset=done');
    }
    if (answer.code === 'INVALID_TOKEN') return fail(400, { badLink: true });
    return fail(answer.status, { token, problem: problemFor(answer) });
  },
};
