// Who is in a workspace. Only its owners get here: the page and every action ask again.
import { Refused } from '@mail/builder/operations';
import { fail, redirect } from '@sveltejs/kit';
import { requireOwner, scopeFor } from '#lib/server/access.ts';
import { tellAdded } from '#lib/server/added-note.ts';
import { addMember, membersOf, removeMember, setRole } from '#lib/server/data/members.ts';
import { forPage, signedIn } from '#lib/server/http.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

async function asOwner(event: Pick<RequestEvent, 'locals' | 'params'>) {
  const person = signedIn(event);
  const scope = await forPage(async () => {
    const found = await scopeFor(person.id, event.params.slug);
    requireOwner(found);
    return found;
  });
  return { person, scope };
}

/** What was sent under a name, if it was text. */
const field = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
};

/** A message written to be shown goes back to the page; anything else is a fault. */
function refused<About extends object>(problem: unknown, about: About) {
  if (!(problem instanceof Refused)) throw problem;
  return fail(problem.status, { ...about, message: problem.message });
}

export const load: PageServerLoad = async (event) => {
  const { scope } = await asOwner(event);
  return { workspace: { name: scope.name, slug: scope.slug }, members: await membersOf(scope) };
};

export const actions: Actions = {
  add: async (event) => {
    const { person, scope } = await asOwner(event);
    const data = await event.request.formData();
    const sent = { email: field(data, 'email'), role: field(data, 'role') };
    try {
      const { email, added } = await addMember(scope, sent.email, sent.role);
      if (!added) return { done: `${email} is already a member.` };
      tellAdded(scope, person.email, email);
      return { done: `Added ${email}.` };
    } catch (problem) {
      return refused(problem, { adding: sent });
    }
  },

  role: async (event) => {
    const { scope } = await asOwner(event);
    const data = await event.request.formData();
    const id = field(data, 'id');
    const role = field(data, 'role');
    const before = (await membersOf(scope)).find((member) => member.id === id);
    try {
      await setRole(scope, id, role);
    } catch (problem) {
      return refused(problem, { member: id });
    }
    // Someone who is no longer an owner may not see this page.
    if (before?.you && role !== 'owner') redirect(303, '/');
    return { done: `Saved the role of ${before?.email ?? 'the member'}.` };
  },

  remove: async (event) => {
    const { scope } = await asOwner(event);
    const id = field(await event.request.formData(), 'id');
    const before = (await membersOf(scope)).find((member) => member.id === id);
    try {
      await removeMember(scope, id);
    } catch (problem) {
      return refused(problem, { member: id });
    }
    if (before?.you) redirect(303, '/');
    return { done: `Removed ${before?.email ?? 'the member'}.` };
  },
};
