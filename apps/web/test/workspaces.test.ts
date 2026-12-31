// The start page: a person's own workspaces, and making one.
import { load } from 'cheerio';
import { describe, expect, it } from 'vitest';
import { query, signUp, visitor, type Visitor } from './harness.ts';

const page = async (who: Visitor, path = '/') => {
  const response = await who.request(path);
  expect(response.status).toBe(200);
  return load(await response.text());
};
const create = (who: Visitor, name: string) => who.form('/workspaces', { name });
const namesOf = async (who: Visitor) => {
  const $ = await page(who);
  return $('[data-workspace] h2')
    .map((_, h) => $(h).text())
    .get();
};
const owned = (userId: string) => query<{ name: string; slug: string }>('select w.name, w.slug from workspace w join member m on m.workspace_id = w.id where m.user_id = $1 order by w.created_at', [userId]);

describe('the start page', () => {
  it('explains the site to a signed-out visitor and lets them sign in or up', async () => {
    const $ = await page(visitor());
    expect($('main a[href="/sign-in"]').length).toBe(1);
    expect($('main a[href="/sign-up"]').length).toBe(1);
    expect($('main form').length).toBe(0);
  });

  it('sends a signed-out person who posts the form to sign in, and makes nothing', async () => {
    const response = await create(visitor(), 'Nobody');
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/sign-in');
    expect(await query('select 1 from workspace where name = $1', ['Nobody'])).toHaveLength(0);
  });

  it('has a bar across the top and no sidebar, which the pages of one workspace keep', async () => {
    const person = await signUp('unaided');
    await create(person, 'Harbour Shop');

    const home = await page(person);
    expect(home('.sidebar').length).toBe(0);
    expect(home('nav').length).toBe(0);
    // Who is signed in, and the way out, are still on it.
    expect(home('header').text()).toContain(person.email);
    expect(home('header form[action="/sign-out"] button[type="submit"]').length).toBe(1);

    const [made] = await owned(person.id);
    const members = await page(person, `/w/${made!.slug}/members`);
    expect(members('.sidebar nav a[href="/"]').length).toBe(1);
    expect(members('.sidebar form[action="/sign-out"]').length).toBe(1);
  });

  it('creates workspaces and lists them with the role and their links', async () => {
    const person = await signUp('maker');
    for (const name of ['Harbour Shop', 'Meadow Books']) {
      const response = await create(person, name);
      expect(response.status).toBe(303);
      // On to setting up its look.
      const made = (await owned(person.id)).at(-1)!;
      expect(made.name).toBe(name);
      expect(response.headers.get('location')).toBe(`/builder#/${made.slug}/~setup`);
    }
    expect(await namesOf(person)).toEqual(['Harbour Shop', 'Meadow Books']);

    const [first] = await owned(person.id);
    const $ = await page(person);
    const row = $('[data-workspace]').first();
    expect(row.text()).toContain('Owner');
    const builder = row.find(`a[href="/builder#/${first!.slug}"]`);
    expect(builder.length).toBe(1);
    expect(row.find(`a[href="/w/${first!.slug}/members"]`).length).toBe(1);
    const design = row.find(`a[href="/builder#/${first!.slug}/~design"]`);
    expect(design.length).toBe(1);
    expect(design.text().replace(/\s+/g, ' ').trim()).toBe('Design system of Harbour Shop');
  });

  it('takes a name of 1 to 60 characters and says so next to the field otherwise', async () => {
    const person = await signUp('limits');
    for (const name of ['', '   ', 'x'.repeat(61)]) {
      const response = await create(person, name);
      expect(response.status).toBe(400);
      const $ = load(await response.text());
      const field = $('input[name="name"]');
      expect(field.attr('aria-invalid')).toBe('true');
      expect($(`#${field.attr('aria-describedby')}`).text()).toContain('1 to 60 characters');
      // What was typed is still there to be corrected.
      expect(field.attr('value') ?? '').toBe(name);
    }
    expect((await person.form('/workspaces', {})).status).toBe(400);
    expect(await owned(person.id)).toHaveLength(0);

    expect((await create(person, 'y'.repeat(60))).status).toBe(303);
    expect((await create(person, ' z ')).status).toBe(303);
    expect((await owned(person.id)).map((w) => w.name)).toEqual(['y'.repeat(60), 'z']);
  });

  it('offers the design system to an editor too', async () => {
    const owner = await signUp('owns');
    const editor = await signUp('edits');
    await create(owner, 'Shared Shop');
    const [made] = await owned(owner.id);
    await query(
      "insert into member (workspace_id, email, user_id, role) select id, $2, $3, 'editor' from workspace where slug = $1",
      [made!.slug, editor.email, editor.id],
    );
    const $ = await page(editor);
    expect($(`[data-workspace] a[href="/builder#/${made!.slug}/~design"]`).length).toBe(1);
  });

  it('shows each account its own workspaces and no other', async () => {
    const one = await signUp('one');
    const two = await signUp('two');
    await create(one, 'Only Ones');
    await create(two, 'Only Twos');
    expect(await namesOf(one)).toEqual(['Only Ones']);
    expect(await namesOf(two)).toEqual(['Only Twos']);
    const [mine] = await owned(one.id);
    const other = await (await two.request('/')).text();
    expect(other).not.toContain(mine!.slug);
    expect(other).not.toContain('Only Ones');
  });

  it('refuses a form sent from another site', async () => {
    const person = await signUp('crossed');
    const response = await person.request('/workspaces', {
      method: 'POST',
      headers: { origin: 'https://elsewhere.example', 'content-type': 'application/x-www-form-urlencoded' },
      body: 'name=Planted',
    });
    expect(response.status).toBe(403);
    expect(await owned(person.id)).toHaveLength(0);
  });
});

describe('what one account can create', () => {
  /** A workspace that someone else made and added this person to as an owner. */
  const givenTo = async (person: { id: string; email: string }, slug: string) => {
    const [made] = await query<{ id: string }>('insert into workspace (slug, name) values ($1, $1) returning id', [slug]);
    await query("insert into member (workspace_id, email, user_id, role) values ($1, $2, $3, 'owner')", [made!.id, person.email, person.id]);
  };

  it('is not used up by workspaces that others added them to', async () => {
    const person = await signUp('crowded');
    for (let n = 0; n < 20; n++) await givenTo(person, `given-${n}-${person.id.toLowerCase()}`);
    expect((await create(person, 'Still Mine')).status).toBe(303);
  });

  it('stops at 20, also when the requests come at once, and leaving one frees no place', async () => {
    const person = await signUp('greedy');
    const made = await Promise.all(Array.from({ length: 25 }, (_, n) => create(person, `Burst ${n}`)));
    expect(made.map((response) => response.status).toSorted()).toEqual([...Array<number>(20).fill(303), ...Array<number>(5).fill(409)]);
    await query('delete from member where user_id = $1', [person.id]);
    expect((await create(person, 'One More')).status).toBe(409);
  });

  it('refuses a name with a control character', async () => {
    const person = await signUp('controls');
    for (const name of ['Nul\u0000Name', 'Line\nName', 'Tab\tName']) {
      expect((await create(person, name)).status).toBe(400);
    }
    expect(await owned(person.id)).toHaveLength(0);
  });
});
