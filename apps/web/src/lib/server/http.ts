// How pages and endpoints say no, and how an endpoint reads what was sent to it.
import { BODY_LIMIT, Refused } from '@mail/builder/operations';
import { ORIGIN } from '$app/env/private';
import { error, json, redirect, type RequestEvent } from '@sveltejs/kit';
import { logProblem } from './log.ts';

/** The signed-in person, for a page. Anyone else is sent to sign in. */
export function signedIn({ locals }: Pick<RequestEvent, 'locals'>) {
  if (!locals.user) redirect(303, '/sign-in');
  return locals.user;
}

/** For a page's load: what the data functions refuse becomes the page's error. */
export async function forPage<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (problem) {
    if (problem instanceof Refused) error(problem.status, problem.message);
    throw problem;
  }
}

/**
 * For an endpoint: answers in JSON, to a signed-in person only. Only messages written to
 * be shown are sent; anything else is logged under an id and the id is sent.
 */
export async function forApi(event: Pick<RequestEvent, 'locals'>, work: (user: NonNullable<App.Locals['user']>) => Promise<Response>) {
  const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  try {
    if (!event.locals.user) throw new Refused(401, 'Sign in again.');
    return await work(event.locals.user);
  } catch (problem) {
    if (problem instanceof Refused) return json({ error: problem.message }, { status: problem.status, headers });
    const id = logProblem(problem, 'an endpoint');
    return json({ error: `Something went wrong on our side (${id}).` }, { status: 500, headers });
  }
}

/** The body of a request that changes something, from a page of this app and no other. */
export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get('origin') !== new URL(ORIGIN).origin) throw new Refused(403, 'This request came from another page.');
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Refused(415, 'Send JSON.');
  let text: string;
  try {
    text = await request.text();
  } catch (problem) {
    // Past BODY_SIZE_LIMIT the server stops reading, before the length can be measured here.
    if ((problem as { status?: unknown }).status === 413) throw new Refused(413, 'That is too large.');
    throw problem;
  }
  if (Buffer.byteLength(text, 'utf8') > BODY_LIMIT) throw new Refused(413, 'That is too large.');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Refused(400, 'The request is not valid JSON.');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Refused(400, 'Send a JSON object.');
  return value as Record<string, unknown>;
}
