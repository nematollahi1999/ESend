// Better Auth's own endpoints take a callback address, and anyone can write such a link.
import { describe, expect, it } from 'vitest';
import { ORIGIN, visitor } from './harness.ts';

describe('a written link to the sign-in endpoints', () => {
  it.each(['https://example.com/', '//example.com', '/.//example.com', '/..//example.com', '/%2e//example.com'])(
    'never redirects off the site, with the callback %s',
    async (callback) => {
      for (const path of ['/api/auth/verify-email?token=bad', '/api/auth/reset-password/bad?x=1']) {
        const response = await visitor().request(`${path}&callbackURL=${encodeURIComponent(callback)}`);
        const location = response.headers.get('location');
        if (location !== null) expect(new URL(location, ORIGIN).origin, location).toBe(ORIGIN);
      }
    },
  );
});
