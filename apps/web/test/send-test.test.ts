// "Send test": the email in the editor, filled with its sample data, to the address of
// the person who asked and to nobody else.
import { STARTERS } from '@mail/blocks/design/model';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { mailCount, MAILPIT, newAddress, ORIGIN, query, signUp, startApp, type Running, type Visitor } from './harness.ts';
import { png, upload } from './pictures.ts';

type Person = Awaited<ReturnType<typeof signUp>>;

interface Arrived {
  Subject: string;
  HTML: string;
  Text: string;
  To: { Address: string }[];
  Cc: { Address: string }[] | null;
  Bcc: { Address: string }[] | null;
}

/** The test emails an address has had, newest first. */
async function testsTo(address: string): Promise<Arrived[]> {
  const found = (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)).json()) as {
    messages: { ID: string; Subject: string }[];
  };
  const tests = found.messages.filter((message) => message.Subject.startsWith('[Test]'));
  return Promise.all(tests.map(async (message) => (await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()) as Arrived));
}

const draft = (heading = 'Your heading') => {
  const design = structuredClone(STARTERS.blank.design) as any;
  design.subject = [{ text: 'Hello ' }, { field: 'customer.firstName' }];
  design.root.children[1].children[0].props.text = [{ text: heading }];
  return design;
};
const sample = { customer: { firstName: 'Nadia-Quill' } };

const at = (workspace: string) => `/api/send-test?workspace=${workspace}`;
const send = (who: Visitor, workspace: string, body: object) => who.json('POST', at(workspace), { name: 'hello', design: draft(), sample, ...body });

let person: Person;
let workspace: string;

beforeAll(async () => {
  person = await signUp('sender');
  workspace = await makeWorkspace(person, { name: 'Test Shop' });
});

describe('sending a test', () => {
  it('emails the draft as it is in the editor, filled with its sample data, to the signed-in address', async () => {
    expect((await person.json('POST', `/api/designs?workspace=${workspace}`, { name: 'hello', starter: 'blank' })).status).toBe(201);
    const saved = async () => (await query('select design from template_draft d join template t on t.id = d.template_id order by d.design::text')) as unknown[];
    const before = await saved();
    const other = newAddress('someone-else');

    const response = await send(person, workspace, {
      design: draft('Not saved yet'),
      // A recipient named by the request counts for nothing.
      to: other,
      email: other,
      recipients: [other],
    });
    expect([response.status, await response.json()]).toEqual([200, { to: person.email }]);

    const [message, ...rest] = await testsTo(person.email);
    expect(rest).toEqual([]);
    expect(message!.Subject).toBe('[Test] Hello Nadia-Quill');
    expect(message!.To.map((to) => to.Address)).toEqual([person.email]);
    expect([...(message!.Cc ?? []), ...(message!.Bcc ?? [])]).toEqual([]);
    expect(message!.HTML).toContain('Not saved yet');
    expect(message!.HTML).toContain('Nadia-Quill');
    expect(message!.Text).toContain('Nadia-Quill');
    // Nothing of the editor's own is in what is sent, and nothing is left unfilled.
    expect(message!.HTML).not.toContain('<!--edit:');
    expect(message!.HTML + message!.Text).not.toContain('⟦');
    expect(await mailCount(other, /./)).toBe(0);
    expect(await saved()).toEqual(before);
  });

  it('keeps a line break in a value out of the headers', async () => {
    const someone = await signUp('sender-lines');
    const own = await makeWorkspace(someone);
    const added = newAddress('added-by-subject');
    const response = await send(someone, own, { sample: { customer: { firstName: `Mo\r\nBcc: ${added}` } } });
    expect(response.status).toBeLessThan(500);
    expect(await mailCount(added, /./)).toBe(0);
    for (const message of await testsTo(someone.email)) expect(message.Bcc ?? []).toEqual([]);
  });

  it('refuses an email that cannot be filled, and sends nothing', async () => {
    const someone = await signUp('sender-unfilled');
    const own = await makeWorkspace(someone);
    const response = await send(someone, own, { sample: { customer: {} } });
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toContain('customer.firstName');
    await mailCount(someone.email, /./);
    expect(await testsTo(someone.email)).toEqual([]);
  });

  it('refuses an email with a block that is not finished', async () => {
    const someone = await signUp('sender-unfinished');
    const own = await makeWorkspace(someone);
    const design = draft();
    design.root.children[1].children.push({ block: 'Button', props: { label: [{ text: 'Nowhere' }] } });
    const response = await send(someone, own, { design });
    expect(response.status).toBe(400);
    await mailCount(someone.email, /./);
    expect(await testsTo(someone.email)).toEqual([]);
  });

  it('refuses a picture of another workspace', async () => {
    const other = await signUp('sender-other');
    const theirs = await upload(other, await makeWorkspace(other), png());
    const someone = await signUp('sender-borrowing');
    const design = draft();
    design.root.children[1].children.push({ block: 'Image', props: { src: { url: theirs.ref }, alt: '' } });
    const response = await send(someone, await makeWorkspace(someone), { design });
    expect(response.status).toBe(400);
    await mailCount(someone.email, /./);
    expect(await testsTo(someone.email)).toEqual([]);
  });
});

describe('when the mail server cannot be reached', () => {
  const port = Number(new URL(ORIGIN).port) + 110;
  let app: Running;

  beforeAll(async () => {
    // Nothing listens on port 9.
    app = await startApp({ port, env: { SMTP_PORT: '9' } });
  });
  afterAll(() => app.stop());

  it('says so, and logs neither the address nor what was to be sent', async () => {
    const response = await person.request(`${app.url}${at(workspace)}`, {
      method: 'POST',
      headers: { origin: app.url, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'hello', design: draft(), sample }),
    });
    expect([response.status, await response.json()]).toEqual([502, { error: 'The test email could not be sent. Check the mail server settings.' }]);
    expect(app.log()).toContain('sending a test email');
    expect(app.log()).not.toContain(person.email);
    expect(app.log()).not.toContain('Nadia-Quill');
  });
});
