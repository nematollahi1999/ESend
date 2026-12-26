// What the builder's addresses share. It answers with the same shapes as the command
// line's server, with a workspace's slug where that one has a folder's name.
import { Refused } from '@mail/builder/operations';
import { json, type RequestEvent } from '@sveltejs/kit';
import { scopeFor, type Scope } from './access.ts';
import { forApi } from './http.ts';

/**
 * As `forApi`, for the builder. What is wrong with a design is said without the name of
 * the file the command line keeps one in: the web app has none.
 */
export const forBuilder = (event: Pick<RequestEvent, 'locals'>, work: Parameters<typeof forApi>[1]) =>
  forApi(event, async (user) => {
    try {
      return await work(user);
    } catch (problem) {
      if (!(problem instanceof Refused)) throw problem;
      throw new Refused(problem.status, problem.message.replace(/^design\.json: /, ''));
    }
  });

/** The workspace a request is about. None, or someone else's, is refused the same way. */
export const scopeOf = (user: { id: string }, url: URL): Promise<Scope> => scopeFor(user.id, url.searchParams.get('workspace') ?? '');

export const answer = (value: unknown, status = 200) =>
  json(value, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
