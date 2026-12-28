// Publishing, going back and exports (PRD Milestone 4). A published version never changes,
// and nothing that is edited reaches an app until someone publishes.
import { beforeAll, describe, expect, it } from 'vitest';
import { png, upload } from './pictures.ts';
import { at, change, makeKey, open, publish, render, shop } from './publishing-helpers.ts';
import type { Visitor } from './harness.ts';

type Shop = Awaited<ReturnType<typeof shop>>;

const versions = async (person: Visitor, workspace: string) =>
  ((await (await person.request(at(workspace, '/api/designs/receipt/versions'))).json()) as { versions: { version: string; publishedBy: string; publishedAt: string }[] }).versions;

const heading = (words: string) => (draft: { design: any }) => {
  draft.design.root.children[1].children[1].props.text = [{ text: words }];
};

const exported = async (person: Visitor, workspace: string, body: object) => {
  const response = await person.json('POST', at(workspace, '/api/designs/receipt/export'), body);
  return { status: response.status, ...((await response.json()) as { version: string; files: Record<string, string>; notes: string[]; error?: string }) };
};

describe('publishing', () => {
  let held: Shop;
  let key: string;
  let data: unknown;

  beforeAll(async () => {
    held = await shop();
    key = await makeKey(held.person, held.workspace);
    data = (await open(held.person, held.workspace)).sample;
  });

  it('numbers versions by whether what an app sends still fits, and keeps each as it was', async () => {
    const { person, workspace } = held;
    expect(await versions(person, workspace)).toEqual([]);
    await change(person, workspace, heading('First words'));
    expect(await publish(person, workspace)).toBe('1.0.0');
    const first = await render(key, data);
    expect([first.version, first.html.includes('First words')]).toEqual(['1.0.0', true]);

    // Saved, and not published: an app is sent what it was sent before.
    await change(person, workspace, heading('Second words'));
    const design = (await (await person.request(at(workspace, '/api/design-system'))).json()) as { designSystem: any; revision: string };
    design.designSystem.colors.brand = '#aa1155';
    expect((await person.json('PUT', at(workspace, '/api/design-system'), { designSystem: design.designSystem, variants: [], revision: design.revision })).status).toBe(200);
    expect(await render(key, data)).toEqual(first);

    expect(await publish(person, workspace)).toBe('1.1.0');
    const second = await render(key, data);
    expect(second.html).toContain('Second words');
    expect(second.html).toContain('#aa1155');
    expect(first.html).not.toContain('#aa1155');

    // A new field is one that an app does not send yet.
    await change(person, workspace, (draft) => {
      draft.design.fields.push({ name: 'customer.city', type: 'text' });
      draft.sample.customer.city = 'Aarhus';
    });
    expect(await publish(person, workspace)).toBe('2.0.0');
    // An app that says which major version it is on stays there.
    expect(await render(key, data, 1)).toEqual(second);
    expect((await versions(person, workspace)).map((v) => v.version)).toEqual(['2.0.0', '1.1.0', '1.0.0']);
    expect((await versions(person, workspace))[0]).toMatchObject({ publishedBy: 'publisher', publishedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) });
  });

  it('goes back by publishing the old content as a new version', async () => {
    const { person, workspace } = held;
    const first = await render(key, data, 1);
    const response = await person.json('POST', at(workspace, '/api/designs/receipt/versions/1.0.0/restore'), {});
    // Its fields are those of major version 1, which is not the newest: a new major one.
    expect([response.status, await response.json()]).toEqual([201, { version: '3.0.0' }]);
    const restored = await render(key, data);
    expect(restored.version).toBe('3.0.0');
    expect(restored.html).toContain('First words');
    expect(restored.html).not.toContain('#aa1155');
    // What was published before is still there, and so is what is being edited.
    expect(await render(key, data, 1)).toEqual(first.version === '1.1.0' ? first : expect.objectContaining({ version: '1.1.0' }));
    expect((await open(person, workspace)).design.fields.map((f: { name: string }) => f.name)).toContain('customer.city');
    expect((await person.json('POST', at(workspace, '/api/designs/receipt/versions/9.0.0/restore'), {})).status).toBe(404);
    expect((await person.json('POST', at(workspace, '/api/designs/receipt/versions/nonsense/restore'), {})).status).toBe(404);
  });

  it('does not publish an email that is not finished', async () => {
    const { person, workspace } = await shop('publisher-unfinished');
    await change(person, workspace, (draft) => {
      draft.design.root.children[1].children.push({ block: 'Button', props: { label: [{ text: 'Nowhere' }] } });
    });
    const response = await person.json('POST', at(workspace, '/api/designs/receipt/publish'), {});
    expect(response.status).toBe(400);
    expect(await versions(person, workspace)).toEqual([]);
  });

  it('keeps a picture that a published version shows', async () => {
    const { person, workspace } = await shop('publisher-picture');
    const image = await upload(person, workspace, png(40, 40));
    await change(person, workspace, (draft) => {
      draft.design.root.children[1].children.push({ block: 'Image', props: { src: { url: image.ref }, alt: '' } });
    });
    await publish(person, workspace);
    await change(person, workspace, (draft) => void draft.design.root.children[1].children.pop());
    const removed = await person.json('DELETE', at(workspace, `/api/images/${image.id}`));
    expect(removed.status).toBe(409);
    expect(((await removed.json()) as { error: string }).error).toContain('a published version of receipt');
  });
});

describe('exports', () => {
  let held: Shop;

  beforeAll(async () => {
    held = await shop('exporter');
  });

  it('are of a published version, so nothing is exported before one', async () => {
    const answer = await exported(held.person, held.workspace, { target: 'handlebars' });
    expect([answer.status, answer.error]).toEqual([409, 'Publish this template first: an export is of a published version.']);
  });

  it('write each language’s own syntax, and the same email as the API', async () => {
    const { person, workspace } = held;
    const key = await makeKey(person, workspace);
    const { sample } = await open(person, workspace);
    await publish(person, workspace);

    const handlebars = await exported(person, workspace, { target: 'handlebars' });
    expect(Object.keys(handlebars.files).toSorted()).toEqual(['email.html', 'email.txt', 'preview.txt', 'subject.txt']);
    expect(handlebars.version).toBe('1.0.0');
    expect(handlebars.files['email.html']).toContain('{{customer.firstName}}');
    expect(handlebars.files['email.html']).toContain('{{#each items as |item|}}');

    const liquid = await exported(person, workspace, { target: 'liquid' });
    expect(liquid.files['email.html']).toContain('{{ customer.firstName | escape }}');
    expect(liquid.files['subject.txt']).toContain('{{ payment.total');

    const html = await exported(person, workspace, { target: 'html' });
    const sent = await render(key, sample);
    expect(html.files['email.html']!.replace(/\n<!--template: receipt 1\.0\.0-->/, '')).toBe(sent.html);
    expect(html.files['subject.txt']).toBe(sent.subject);

    for (const target of ['whmcs', 'smarty', 'pdf', undefined]) {
      expect((await exported(person, workspace, { target })).status, String(target)).toBe(400);
    }
    expect((await exported(person, workspace, { target: 'liquid', version: '7.0.0' })).status).toBe(404);
  });
});
