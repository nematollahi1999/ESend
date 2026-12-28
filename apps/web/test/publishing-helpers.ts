// What the tests of publishing and of the API share: a workspace with a receipt in it, and
// a key made on the page where an owner makes one.
import { expect } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { ORIGIN, signUp, type Visitor } from './harness.ts';

export const at = (workspace: string, path: string) => `${path}?workspace=${workspace}`;

export async function shop(name = 'publisher', starter = 'receipt') {
  const person = await signUp(name);
  const workspace = await makeWorkspace(person, { name: 'Harbour Books' });
  expect((await person.json('POST', at(workspace, '/api/designs'), { name: 'receipt', starter })).status).toBe(201);
  return { person, workspace };
}

export type Draft = { design: any; sample: any };
export const open = async (person: Visitor, workspace: string): Promise<Draft> =>
  (await (await person.request(at(workspace, '/api/designs/receipt'))).json()) as Draft;

export async function change(person: Visitor, workspace: string, edit: (draft: Draft) => void): Promise<void> {
  const { design, sample } = await open(person, workspace);
  const draft = { design, sample };
  edit(draft);
  const saved = await person.json('PUT', at(workspace, '/api/designs/receipt'), draft);
  expect([saved.status, await saved.text()]).toEqual([200, expect.any(String)]);
}

export async function publish(person: Visitor, workspace: string): Promise<string> {
  const response = await person.json('POST', at(workspace, '/api/designs/receipt/publish'), {});
  const answer = (await response.json()) as { version: string; error?: string };
  expect([response.status, answer.error]).toEqual([201, undefined]);
  return answer.version;
}

/** Makes a key as an owner does, and reads it from the only page that ever shows it. */
export async function makeKey(person: Visitor, workspace: string, name = 'Our website'): Promise<string> {
  const response = await person.form(`/w/${workspace}/keys`, { name });
  expect(response.status).toBe(200);
  const key = /esk_[A-Za-z0-9_-]{43}/.exec(await response.text())?.[0];
  expect(key).toBeDefined();
  return key!;
}

/** As an app calls: no cookie and no origin, only its key. */
export const call = (key: string, path: string, body?: unknown, { url = ORIGIN, headers = {} as Record<string, string> } = {}) =>
  fetch(`${url}/api/v1/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: `Bearer ${key}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });

export type Rendered = { subject: string; preview: string; html: string; text: string; version: string };
export const render = async (key: string, data: unknown, version?: number): Promise<Rendered> => {
  const response = await call(key, 'templates/receipt/render', { data, version });
  const answer = (await response.json()) as Rendered & { error?: string };
  expect([response.status, answer.error]).toEqual([200, undefined]);
  return answer;
};
