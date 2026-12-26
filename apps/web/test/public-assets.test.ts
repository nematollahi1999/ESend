// Pictures kept in an S3-compatible store that is read from a public address, such as a
// CDN. The store here is a stand-in of this test's own: no real bucket is ever written.
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import { STARTERS } from '@mail/blocks/design/model';
import { ICONS } from '@mail/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { signUp, startApp, type Running } from './harness.ts';
import { png } from './pictures.ts';

const PORT = 3047;
const PUBLIC = 'https://cdn.example.test';
const SECRET = 'a-secret-that-no-log-may-hold';

const objects = new Map<string, { body: Buffer; headers: IncomingHttpHeaders }>();
let store: Server;
let app: Running;
let person: Awaited<ReturnType<typeof signUp>>;

beforeAll(async () => {
  store = createServer((request, response) => {
    const parts: Buffer[] = [];
    request.on('data', (part: Buffer) => parts.push(part));
    request.on('end', () => {
      const key = request.url!;
      if (request.method === 'PUT') objects.set(key, { body: Buffer.concat(parts), headers: request.headers });
      if (request.method === 'DELETE') objects.delete(key);
      const found = objects.get(key);
      if (request.method !== 'GET') return void response.writeHead(200).end();
      if (!found) return void response.writeHead(404).end();
      response.writeHead(200).end(found.body);
    });
  });
  await new Promise<void>((resolve) => store.listen(0, '127.0.0.1', resolve));
  app = await startApp({
    port: PORT,
    env: {
      S3_ENDPOINT: `http://127.0.0.1:${(store.address() as { port: number }).port}`,
      S3_BUCKET: 'shared',
      S3_REGION: 'garage',
      S3_PREFIX: 'studio/',
      S3_PUBLIC_URL: `${PUBLIC}/`,
      S3_ACCESS_KEY_ID: 'studio-key',
      S3_SECRET_ACCESS_KEY: SECRET,
    },
  });
  person = await signUp('public');
});
afterAll(async () => {
  await app?.stop();
  store?.close();
});

const send = (method: string, path: string, type: string, body?: BodyInit) =>
  person.request(app.url + path, { method, headers: { origin: app.url, 'content-type': type }, ...(body ? { body } : {}) });

describe('with a public address for the store', () => {
  it('puts the built-in icons there when it starts', () => {
    for (const name of ICONS) {
      const icon = objects.get(`/shared/studio/icons/${name}.png`);
      expect(icon?.headers['content-type'], name).toBe('image/png');
      expect(icon!.body.subarray(1, 4).toString()).toBe('PNG');
    }
  });

  it('keeps a picture under its own prefix, and names it by the public address', async () => {
    const workspace = await makeWorkspace(person);
    const picture = png(20, 10);
    const response = await send('POST', `/api/images?workspace=${workspace}&name=logo.png`, 'image/png', new Uint8Array(picture));
    expect(response.status).toBe(201);
    const made = (await response.json()) as { id: string; ref: string; url: string };
    expect(made.url).toBe(`${PUBLIC}/studio/${made.id}`);

    const kept = objects.get(`/shared/studio/${made.id}`)!;
    expect(kept.body.equals(picture)).toBe(true);
    expect(kept.headers['content-type']).toBe('image/png');
    expect(kept.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(kept.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=studio-key\/\d{8}\/garage\/s3\/aws4_request,/);

    // The design system says where pictures are, and an email is drawn with those addresses.
    const system = (await (await person.request(`${app.url}/api/design-system?workspace=${workspace}`)).json()) as {
      designSystem: { brand: object };
      imageBases: { asset: string; icon: string };
    };
    expect(system.imageBases).toEqual({ asset: `${PUBLIC}/studio/`, icon: `${PUBLIC}/studio/icons/` });
    const designSystem = {
      ...system.designSystem,
      brand: {
        ...system.designSystem.brand,
        logo: { src: made.ref, width: 40, alt: '' },
        footer: { lines: [], social: [{ label: 'X', icon: 'icon:x', url: 'https://x.com/a' }] },
      },
    };
    const drawn = await send(
      'POST',
      `/api/render?workspace=${workspace}`,
      'application/json',
      JSON.stringify({ name: 'a', design: STARTERS.blank.design, sample: STARTERS.blank.sample, designSystem }),
    );
    const { html } = (await drawn.json()) as { html: string };
    expect(html).toContain(`src="${PUBLIC}/studio/${made.id}"`);
    expect(html).toContain(`src="${PUBLIC}/studio/icons/x.png"`);
    expect(html).not.toContain(`${app.url}/images/`);

    // The app's own address for it still works, and deleting takes it out of the store.
    expect((await person.request(`${app.url}/images/${made.id}`)).status).toBe(200);
    expect((await send('DELETE', `/api/images/${made.id}?workspace=${workspace}`, 'application/json')).status).toBe(200);
    expect(objects.has(`/shared/studio/${made.id}`)).toBe(false);
  });

  it('writes no key of the store to its log', () => {
    expect(app.log()).not.toContain(SECRET);
    expect(app.log()).not.toContain('studio-key');
  });
});
