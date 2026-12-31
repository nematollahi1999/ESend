// The fonts of the two looks, the builder's and the server pages', are served by the app
// itself: the security policy lets a page load them from nowhere else.
import { describe, expect, it } from 'vitest';
import { visitor } from './harness.ts';

/** The addresses a stylesheet loads things from. */
const loaded = (css: string) => [...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((found) => found[1]!);

describe('the fonts', () => {
  for (const stylesheet of ['/builder/app.css', '/assets/web.css']) {
    it(`serves every font ${stylesheet} names, to a signed-out visitor too`, async () => {
      const person = visitor();
      const answer = await person.request(stylesheet);
      expect(answer.status).toBe(200);
      const addresses = loaded(await answer.text());
      expect(addresses.filter((a) => a.includes('inter-latin-wght'))).toHaveLength(1);
      expect(addresses.filter((a) => a.includes('montserrat-latin-wght'))).toHaveLength(1);
      for (const address of addresses) {
        expect(address).toMatch(/^\/builder\/[a-z0-9-]+\.woff2$/);
        const font = await person.request(address);
        expect([address, font.status, font.headers.get('content-type')]).toEqual([address, 200, 'font/woff2']);
        expect(Buffer.from(await font.arrayBuffer()).subarray(0, 4).toString()).toBe('wOF2');
      }
    });
  }

  it('serves no other file of the built builder', async () => {
    const person = visitor();
    for (const address of ['/builder/app.js.map', '/builder/none.woff2', '/builder/app.woff', '/builder/..%2Fserver', '/builder/..%2F..%2Fpackage.json']) {
      expect([address, (await person.request(address)).status]).toEqual([address, 404]);
    }
  });
});
