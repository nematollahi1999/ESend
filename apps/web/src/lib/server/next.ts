// Where a person may be sent on to: a path of this site and nowhere else.

const HERE = 'https://here.invalid';

/** A browser takes `//name` as another site, and `/\name` as the same thing. */
export const leavesSite = (location: string) => /^[/\\]{2}/.test(location);

/** What was asked for in an address or a form, if it is a path of this site. Else `/`. */
export function safeNext(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2000) return '/';
  if (!value.startsWith('/') || leavesSite(value) || /[\\\p{Cc}]/u.test(value)) return '/';
  const url = new URL(value, HERE);
  const path = url.pathname + url.search + url.hash;
  // Looked at again as it will be sent: `/.//name` is read as the path `//name`.
  if (url.origin !== HERE || leavesSite(path) || /%2f|%5c/i.test(url.pathname)) return '/';
  return path;
}
