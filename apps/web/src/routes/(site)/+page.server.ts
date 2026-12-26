import { Refused } from '@mail/builder/operations';
import { fail, redirect } from '@sveltejs/kit';
import { createWorkspace, workspacesOf } from '#lib/server/data/workspaces.ts';
import { signedIn } from '#lib/server/http.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
  workspaces: locals.user ? await workspacesOf(locals.user.id) : [],
});

export const actions: Actions = {
  create: async (event) => {
    const person = signedIn(event);
    const sent = (await event.request.formData()).get('name');
    const name = typeof sent === 'string' ? sent : '';
    try {
      await createWorkspace(person, name);
    } catch (problem) {
      if (!(problem instanceof Refused)) throw problem;
      return fail(problem.status, { name, message: problem.message });
    }
    // So that loading the page again does not make a second one.
    redirect(303, '/');
  },
};
