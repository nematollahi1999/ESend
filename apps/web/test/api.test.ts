// The render API (PRD section 11): what an app gets for its key, and what it is told when
// something is wrong.
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ORIGIN, query, startApp, type Running } from './harness.ts';
import { at, call, change, makeKey, open, publish, render, shop } from './publishing-helpers.ts';

let held: Awaited<ReturnType<typeof shop>>;
let key: string;
let data: any;

beforeAll(async () => {
  held = await shop('api');
  key = await makeKey(held.person, held.workspace);
  data = (await open(held.person, held.workspace)).sample;
  await publish(held.person, held.workspace);
});

const status = async (response: Response) => [response.status, ((await response.json()) as { error?: string }).error];
const renderWith = (body: unknown, given = key) => call(given, 'templates/receipt/render', body);

describe('a key', () => {
  it('is shown once and kept only as a hash', async () => {
    const [row] = await query<{ first: string; all: string }>('select first, to_jsonb(k)::text as all from api_key k where hash = $1', [
      createHash('sha256').update(key).digest(),
    ]);
    expect(row).toBeDefined();
    expect(key.startsWith(row!.first)).toBe(true);
    expect(row!.first.length).toBeLessThan(12);
    expect(row!.all).not.toContain(key.slice(12));
    const page = await (await held.person.request(`/w/${held.workspace}/keys`)).text();
    expect(page).toContain('Our website');
    expect(page).toContain(row!.first);
    expect(page).not.toContain(key.slice(12));
  });

  it('stops working when it is revoked', async () => {
    const short = await makeKey(held.person, held.workspace, 'For a moment');
    expect((await renderWith({ data }, short)).status).toBe(200);
    const [{ id }] = (await query<{ id: string }>("select id from api_key where name = 'For a moment'")) as [{ id: string }];
    expect((await held.person.form(`/w/${held.workspace}/keys/revoke`, { id })).status).toBe(200);
    expect(await status(await renderWith({ data }, short))).toEqual([401, 'The API key is missing, wrong or revoked.']);
    expect(await (await held.person.request(`/w/${held.workspace}/keys`)).text()).toContain('Revoked');
  });

  it('is the only way in: not a session, and it opens nothing of the builder', async () => {
    const cookie = `session=${held.person.jar.get('session')}`;
    const withCookie = await fetch(`${ORIGIN}/api/v1/templates`, { headers: { cookie, origin: ORIGIN } });
    expect(withCookie.status).toBe(401);
    for (const authorization of ['', 'Bearer', 'Bearer wrong', `Basic ${key}`, `Bearer ${key.slice(0, -1)}`]) {
      expect((await fetch(`${ORIGIN}/api/v1/templates`, { headers: { authorization } })).status, authorization).toBe(401);
    }
    const builder = await fetch(`${ORIGIN}${at(held.workspace, '/api/designs/receipt')}`, { headers: { authorization: `Bearer ${key}` } });
    expect(builder.status).toBe(401);
  });
});

describe('rendering', () => {
  it('answers with the subject, preview, HTML, text and version', async () => {
    const answer = await render(key, data);
    expect(Object.keys(answer).toSorted()).toEqual(['html', 'preview', 'subject', 'text', 'version']);
    expect(answer.subject).toBe('Your receipt for $54.00');
    expect(answer.html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(answer.text).toContain('Sara');
    expect(answer.version).toBe('1.0.0');
  });

  it('escapes what it is sent, and leaves out what the template does not ask for', async () => {
    const answer = await render(key, { ...data, customer: { firstName: '<b>"Åse" & {x} $y سلام</b>' }, secret: 'Unasked-For' });
    expect(answer.html).toContain('&lt;b&gt;');
    expect(answer.html).not.toContain('<b>"');
    expect(answer.html).toContain('سلام');
    expect(answer.html).not.toContain('Unasked-For');
  });

  it('lists each field that is wrong, and what is wrong with it', async () => {
    const response = await renderWith({ data: { customer: {}, payment: { ...data.payment, receiptUrl: 'http://example.com' }, items: 'none' } });
    expect(response.status).toBe(422);
    const answer = (await response.json()) as { issues: { path: string; problem: string }[] };
    expect(answer.issues).toEqual([
      { path: 'customer.firstName', problem: 'is missing' },
      { path: 'payment.receiptUrl', problem: 'must be an https:, mailto: or tel: address' },
      { path: 'items', problem: 'must be a list' },
    ]);
    for (const body of [{}, { data: null }, { data: [] }, { data: 'text' }]) expect((await renderWith(body)).status, JSON.stringify(body)).toBe(422);
  });

  it('refuses what it cannot read', async () => {
    expect((await renderWith('{not json')).status).toBe(400);
    expect((await renderWith('[1]')).status).toBe(400);
    for (const version of ['1', 0, -1, 1.5]) expect((await renderWith({ data, version })).status, JSON.stringify(version)).toBe(400);
    expect((await call(key, 'templates/receipt/render', { data }, { headers: { 'content-type': 'text/plain' } })).status).toBe(415);
    expect((await renderWith({ data: { ...data, more: 'x'.repeat(1_100_000) } })).status).toBe(413);
  });

  it('says 404 for a template or version that is not published', async () => {
    expect((await renderWith({ data, version: 2 })).status).toBe(404);
    expect((await call(key, 'templates/nothing/render', { data })).status).toBe(404);
    expect((await held.person.json('POST', at(held.workspace, '/api/designs'), { name: 'unpublished', starter: 'blank' })).status).toBe(201);
    expect((await call(key, 'templates/unpublished/render', { data })).status).toBe(404);
    expect((await call(key, 'no-such-thing')).status).toBe(404);
    expect((await call(key, 'no-such-thing', {})).status).toBe(404);
  });

  it('lists the published templates and the JSON Schema of each', async () => {
    const list = await (await call(key, 'templates')).json();
    expect(list).toEqual({ templates: [{ name: 'receipt', title: 'Receipt', version: '1.0.0' }] });
    const schema = (await (await call(key, 'templates/receipt/schema')).json()) as any;
    expect(schema.required).toEqual(expect.arrayContaining(['customer', 'payment', 'items']));
    expect(schema.properties.items.items.required).toEqual(['description', 'amount']);
    expect((await call(key, 'templates/receipt/schema?version=4')).status).toBe(404);
    expect((await call(key, 'templates/unpublished/schema')).status).toBe(404);
  });
});

describe('when something fails behind the API', () => {
  const port = Number(new URL(ORIGIN).port) + 120;
  let app: Running;

  beforeAll(async () => {
    app = await startApp({ port, env: { RENDERER_URL: 'http://127.0.0.1:9' } });
  });
  afterAll(() => app.stop());

  it('says so, and logs neither the key nor the data', async () => {
    await change(held.person, held.workspace, () => {});
    const response = await call(key, 'templates/receipt/render', { data: { ...data, customer: { firstName: 'Private-Sample' } } }, { url: app.url });
    expect(response.status).toBe(503);
    expect(app.log()).toContain('asking the renderer');
    for (const secret of [key, key.slice(8), 'Private-Sample', held.workspace]) expect(app.log()).not.toContain(secret);
  });
});
