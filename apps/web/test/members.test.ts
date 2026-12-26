// The members of a workspace: only its owners see and change them, and a person who is
// added is told once.
import { load } from 'cheerio';
import { beforeAll, describe, expect, it } from 'vitest';
import { linkFor, MAILPIT, newAddress, ORIGIN, PASSWORD, query, signUp, visitor, type Visitor } from './harness.ts';

type Person = Awaited<ReturnType<typeof signUp>>;

const ADDED = /added to a workspace/;

async function workspaceOf(owner: Person, name: string): Promise<string> {
  expect((await owner.form('/?/create', { name })).status).toBe(303);
  const [row] = await query<{ slug: string }>(
    'select w.slug from workspace w join member m on m.workspace_id = w.id where m.user_id = $1 and w.name = $2',
    [owner.id, name],
  );
  return row!.slug;
}

const rows = (slug: string) =>
  query<{ id: string; email: string; role: string; user_id: string | null }>(
    'select m.id, m.email, m.role, m.user_id from member m join workspace w on w.id = m.workspace_id where w.slug = $1 order by m.created_at, m.email',
    [slug],
  );
const idOf = async (slug: string, email: string) => (await rows(slug)).find((row) => row.email === email)!.id;

const path = (slug: string) => `/w/${slug}/members`;
const add = (who: Visitor, slug: string, email: string, role = 'editor') => who.form(`${path(slug)}?/add`, { email, role });
const setRole = (who: Visitor, slug: string, id: string, role: string) => who.form(`${path(slug)}?/role`, { id, role });
const remove = (who: Visitor, slug: string, id: string) => who.form(`${path(slug)}?/remove`, { id });

async function view(who: Visitor, slug: string) {
  const response = await who.request(path(slug));
  expect(response.status).toBe(200);
  return load(await response.text());
}
const rowFor = ($: ReturnType<typeof load>, email: string) => $('[data-member]').filter((_, row) => $(row).find('[data-email]').text() === email);

interface Message {
  ID: string;
  Subject: string;
}
async function notesTo(address: string): Promise<Message[]> {
  const found = (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)).json()) as { messages: Message[] };
  return found.messages.filter((message) => ADDED.test(message.Subject));
}
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Waits for the sends made so far: a note sent after them has to arrive first. */
async function sent(owner: Person, slug: string): Promise<void> {
  const marker = newAddress('marker');
  await add(owner, slug, marker);
  await linkFor(marker, ADDED);
  await pause(500);
}
const textOf = async (message: Message) => ((await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()) as { Text: string }).Text;

/** Signs up with an address chosen beforehand. */
async function signUpAs(email: string): Promise<Visitor> {
  const person = visitor();
  expect((await person.json('POST', '/api/auth/sign-up/email', { email, password: PASSWORD, name: 'Later' })).ok).toBe(true);
  await person.request(await linkFor(email, /Confirm your email/));
  return person;
}

describe('the members of a workspace', () => {
  let owner: Person;
  let slug: string;
  beforeAll(async () => {
    owner = await signUp('owner');
    slug = await workspaceOf(owner, 'Members Test');
  });

  it('lists the owner, marked as you', async () => {
    const $ = await view(owner, slug);
    const row = rowFor($, owner.email);
    expect(row.length).toBe(1);
    expect(row.text()).toContain('You');
    expect(row.text()).not.toContain('Not used the app yet');
    expect(row.find('option[selected]').attr('value')).toBe('owner');
  });

  it('adds by address, marks them until they use the app, and writes to them', async () => {
    const other = await signUp('added');
    const response = await add(owner, slug, `  ${other.email.toUpperCase()} `);
    expect(response.status).toBe(200);
    expect(load(await response.text())('[role="status"]').text()).toContain(other.email);
    const row = rowFor(await view(owner, slug), other.email);
    expect(row.text()).toContain('Not used the app yet');
    expect(row.find('option[selected]').attr('value')).toBe('editor');

    const link = await linkFor(other.email, ADDED);
    expect(new URL(link).origin).toBe(ORIGIN);
    const text = await textOf((await notesTo(other.email))[0]!);
    expect(text).toContain('Members Test');
    expect(text).toContain(owner.email);

    // Their next request gives them the workspace.
    const home = load(await (await other.request('/')).text());
    const listed = home('[data-workspace]');
    expect(listed.text()).toContain('Members Test');
    expect(listed.text()).toContain('Editor');
    expect(listed.find(`a[href="${path(slug)}"]`).length).toBe(0);
    expect(rowFor(await view(owner, slug), other.email).text()).not.toContain('Not used the app yet');
  });

  it('gives the workspace to a person who signs up after being added', async () => {
    const email = newAddress('later');
    await add(owner, slug, email);
    const person = await signUpAs(email);
    const home = load(await (await person.request('/')).text());
    expect(home('[data-workspace]').text()).toContain('Members Test');
  });

  it('answers the same whether or not the address has an account', async () => {
    const known = await signUp('known');
    const unknown = newAddress('unknown');
    const seen = async (email: string) => {
      const response = await add(owner, slug, email);
      const $ = load(await response.text());
      await linkFor(email, ADDED);
      const note = await textOf((await notesTo(email))[0]!);
      const all = [String(response.status), $('[role="status"]').text(), rowFor($, email).text(), note];
      return all.map((part) => part.replaceAll(email, 'ADDRESS'));
    };
    expect(await seen(known.email)).toEqual(await seen(unknown));
  });

  it('writes once to an address, however often it is added', async () => {
    const email = newAddress('once');
    await add(owner, slug, email);
    await linkFor(email, ADDED);
    await add(owner, slug, email);
    await add(owner, slug, email.toUpperCase());
    expect((await remove(owner, slug, await idOf(slug, email))).status).toBe(200);
    await add(owner, slug, email);
    await sent(owner, slug);
    expect(await notesTo(email)).toHaveLength(1);
    expect((await rows(slug)).filter((row) => row.email === email)).toHaveLength(1);
  });

  it('stops writing to an address that many workspaces add', async () => {
    const many = await signUp('many');
    const email = newAddress('popular');
    const slugs: string[] = [];
    for (let i = 0; i < 7; i++) slugs.push(await workspaceOf(many, `Popular ${i}`));
    for (const each of slugs) expect((await add(many, each, email)).status).toBe(200);
    await sent(many, slugs[0]!);
    expect(await notesTo(email)).toHaveLength(5);
    // They are members all the same.
    expect(await query('select 1 from member where email = $1', [email])).toHaveLength(7);
  });

  it('refuses what is not one plain address, so that no address is written to under another name', async () => {
    const victim = newAddress('victim');
    const before = await rows(slug);
    for (const email of ['', 'nobody', 'two words@example.com', `a<${victim}>`, `a,${victim}`, `a;${victim}`, `"a"${victim}`, `(a)${victim}`]) {
      const response = await add(owner, slug, email);
      expect(response.status).toBe(400);
      const $ = load(await response.text());
      const field = $('input[name="email"]');
      expect(field.attr('aria-invalid')).toBe('true');
      expect($(`#${field.attr('aria-describedby')}`).text()).toContain('Enter an email address');
    }
    expect((await add(owner, slug, newAddress('role'), 'admin')).status).toBe(400);
    expect(await rows(slug)).toEqual(before);
    await sent(owner, slug);
    expect(await notesTo(victim)).toHaveLength(0);
  });

  it('changes a role and removes a member', async () => {
    const own = await workspaceOf(owner, 'Changes');
    const other = await signUp('changed');
    await add(owner, own, other.email);
    const id = await idOf(own, other.email);

    expect((await setRole(owner, own, id, 'owner')).status).toBe(200);
    expect((await rows(own)).find((row) => row.id === id)!.role).toBe('owner');
    expect((await other.request(path(own))).status).toBe(200);
    expect((await setRole(owner, own, id, 'editor')).status).toBe(200);
    expect((await other.request(path(own))).status).toBe(403);

    expect((await remove(owner, own, id)).status).toBe(200);
    expect((await rows(own)).map((row) => row.email)).toEqual([owner.email]);
    expect((await other.request(path(own))).status).toBe(404);
  });

  it('refuses an editor the page and every action', async () => {
    const own = await workspaceOf(owner, 'Editors');
    const editor = await signUp('editor');
    await add(owner, own, editor.email);
    expect((await editor.request('/')).status).toBe(200);
    const ownerId = await idOf(own, owner.email);
    const editorId = await idOf(own, editor.email);
    const before = await rows(own);

    const answered = await editor.request(path(own));
    expect(answered.status).toBe(403);
    expect(await answered.text()).not.toContain(owner.email);
    for (const attempt of [
      () => add(editor, own, newAddress('sneak'), 'owner'),
      () => add(editor, own, 'not an address', 'nothing'),
      () => setRole(editor, own, editorId, 'owner'),
      () => setRole(editor, own, ownerId, 'editor'),
      () => setRole(editor, own, ownerId, 'nothing'),
      () => remove(editor, own, ownerId),
      () => remove(editor, own, editorId),
    ]) {
      expect((await attempt()).status).toBe(403);
    }
    expect(await rows(own)).toEqual(before);
  });

  it('answers a non-member as if there were no such workspace', async () => {
    const stranger = await signUp('stranger');
    const ownerId = await idOf(slug, owner.email);
    const before = await rows(slug);
    const answers = async (target: string) => {
      const all = [
        await stranger.request(path(target)),
        await add(stranger, target, newAddress('sneak'), 'owner'),
        await setRole(stranger, target, ownerId, 'editor'),
        await remove(stranger, target, ownerId),
      ];
      return Promise.all(all.map(async (response) => [response.status, load(await response.text())('h1, h1 + p').text()]));
    };
    const real = await answers(slug);
    expect(real.map(([status]) => status)).toEqual([404, 404, 404, 404]);
    expect(real).toEqual(await answers('no-such-workspace'));
    expect(await rows(slug)).toEqual(before);
  });

  it('sends a signed-out person to sign in', async () => {
    const nobody = visitor();
    const ownerId = await idOf(slug, owner.email);
    for (const response of [await nobody.request(path(slug)), await add(nobody, slug, newAddress('x')), await setRole(nobody, slug, ownerId, 'editor'), await remove(nobody, slug, ownerId)]) {
      expect(response.status).toBe(303);
      expect(response.headers.get('location')).toBe('/sign-in');
    }
  });

  it('keeps the last owner, even beside an owner who has not used the app yet', async () => {
    const own = await workspaceOf(owner, 'Last Owner');
    await add(owner, own, newAddress('pending'), 'owner');
    const id = await idOf(own, owner.email);
    const before = await rows(own);
    for (const response of [await setRole(owner, own, id, 'editor'), await remove(owner, own, id)]) {
      expect(response.status).toBe(409);
      const $ = load(await response.text());
      // Said in the row of the member it is about.
      expect(rowFor($, owner.email).find('[role="alert"]').text()).toContain('needs an owner');
    }
    expect(await rows(own)).toEqual(before);
  });

  it('takes an owner who steps down or leaves back to the start page', async () => {
    const own = await workspaceOf(owner, 'Hand Over');
    const second = await signUp('second');
    await add(owner, own, second.email, 'owner');
    expect((await second.request('/')).status).toBe(200);

    const stepped = await setRole(owner, own, await idOf(own, owner.email), 'editor');
    expect(stepped.status).toBe(303);
    expect(stepped.headers.get('location')).toBe('/');

    await setRole(second, own, await idOf(own, owner.email), 'owner');
    const left = await remove(second, own, await idOf(own, second.email));
    expect(left.status).toBe(303);
    expect(left.headers.get('location')).toBe('/');
    expect((await rows(own)).map((row) => row.email)).toEqual([owner.email]);
  });

  it('refuses a member id from another workspace', async () => {
    const theirs = await signUp('theirs');
    const elsewhere = await workspaceOf(theirs, 'Elsewhere');
    const foreign = await idOf(elsewhere, theirs.email);
    const before = await rows(elsewhere);
    for (const response of [await setRole(owner, slug, foreign, 'editor'), await remove(owner, slug, foreign), await remove(owner, slug, 'not-an-id')]) {
      expect(response.status).toBe(404);
      expect(load(await response.text())('[role="alert"]').text()).toContain('no such member');
    }
    expect(await rows(elsewhere)).toEqual(before);
  });
});

describe('the size of a workspace', () => {
  it('stops at 100 members', async () => {
    const owner = await signUp('full');
    const slug = await workspaceOf(owner, 'Full House');
    await query(
      "insert into member (workspace_id, email, role) select w.id, 'filler-' || n || '@example.com', 'editor' from workspace w, generate_series(1, 98) n where w.slug = $1",
      [slug],
    );
    expect((await add(owner, slug, newAddress('hundredth'))).status).toBe(200);
    const over = await add(owner, slug, newAddress('over'));
    expect(over.status).toBe(409);
    expect(await over.text()).toContain('100 members');
    expect(await rows(slug)).toHaveLength(100);
    // Adding someone already there still says so, and is no error.
    expect((await add(owner, slug, 'filler-1@example.com')).status).toBe(200);
  });
});
