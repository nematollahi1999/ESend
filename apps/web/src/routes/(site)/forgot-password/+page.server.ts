import { fail } from '@sveltejs/kit';
import { askAuth, cleanEmail, emailProblem, formFields, problemFor } from '#lib/server/account.ts';
import type { Actions } from './$types';

export const actions: Actions = {
  default: async (event) => {
    const field = await formFields(event.request);
    const email = cleanEmail(field('email'));
    const wrong = emailProblem(email);
    if (wrong) return fail(400, { email, errors: { email: wrong } });

    // The same answer whether or not there is an account.
    const answer = await askAuth(event, '/request-password-reset', { email, redirectTo: '/reset-password' });
    if (!answer.ok) return fail(answer.status, { email, problem: problemFor(answer) });
    return { email, sent: true };
  },
};
