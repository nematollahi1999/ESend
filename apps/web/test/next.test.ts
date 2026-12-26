import { describe, expect, it } from 'vitest';
import { safeNext } from '../src/lib/server/next.ts';

describe('the address to go on to', () => {
  it.each(['/', '/w/acme', '/w/acme/members?tab=all', '/w/acme#top'])('keeps the path on this site %s', (path) => {
    expect(safeNext(path)).toBe(path);
  });

  it.each([
    null,
    undefined,
    '',
    'w/acme',
    'https://example.com/',
    'javascript:alert(1)',
    '//example.com',
    '///example.com',
    '/\\example.com',
    '\\\\example.com',
    '/\t/example.com',
    '/\n/example.com',
    '/.//example.com',
    '/..//example.com',
    '/%2e//example.com',
    '/%2F%2Fexample.com',
    '/%5cexample.com',
    `/${'a'.repeat(3000)}`,
  ])('goes to the front page instead of %j', (value) => {
    expect(safeNext(value)).toBe('/');
  });
});
