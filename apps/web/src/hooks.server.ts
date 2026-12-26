import { building } from '$app/env';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { auth, CLIENT_ADDRESS } from '#lib/server/auth.ts';
import { checkConfig } from '#lib/server/config.ts';
import { claimMemberships } from '#lib/server/data/workspaces.ts';
import { logProblem } from '#lib/server/log.ts';
import { leavesSite } from '#lib/server/next.ts';

export const init: ServerInit = () => {
  if (!building) checkConfig();
};

export const handle: Handle = async ({ event, resolve }) => {
  if (building) return resolve(event);
  // Tries are counted by this address, so nothing a request says about itself is believed.
  event.request.headers.set(CLIENT_ADDRESS, event.getClientAddress());
  const found = await auth().api.getSession({ headers: event.request.headers });
  if (found) {
    event.locals.user = found.user;
    await claimMemberships(found.user);
  }
  const response = await svelteKitHandler({ auth: auth(), event, resolve, building });
  // Better Auth lets a callback such as `/.//elsewhere.com` through its check, and writes it
  // into the redirect of a bad link as `//elsewhere.com`: another site.
  const location = response.headers.get('location');
  if (location && leavesSite(location)) response.headers.set('location', '/');
  return response;
};

// `kind` says where an error came from. What the app said with `error()` is already
// written to be shown, and the framework's own (such as a missing page) keep their words.
export const handleError: HandleServerError = ({ kind, error }) => {
  if (kind === 'app' || kind === 'framework') return;
  return { message: 'Something went wrong on our side.', id: logProblem(error, 'a request') };
};
