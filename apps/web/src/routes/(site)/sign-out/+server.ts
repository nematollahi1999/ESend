import { error, redirect } from '@sveltejs/kit';
import { askAuth, problemFor } from '#lib/server/account.ts';
import type { RequestHandler } from './$types';

// SvelteKit refuses a form sent by another site before this is reached.
export const POST: RequestHandler = async (event) => {
  const answer = await askAuth(event, '/sign-out', {});
  if (!answer.ok) error(answer.status, problemFor(answer));
  redirect(303, '/sign-in');
};
