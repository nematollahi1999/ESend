// What the builder's addresses share. It answers with the same shapes as the command
// line's server, with a workspace's slug where that one has a folder's name.
import { json } from '@sveltejs/kit';
import { scopeFor, type Scope } from './access.ts';

/** The workspace a request is about. None, or someone else's, is refused the same way. */
export const scopeOf = (user: { id: string }, url: URL): Promise<Scope> => scopeFor(user.id, url.searchParams.get('workspace') ?? '');

export const answer = (value: unknown, status = 200) =>
  json(value, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
