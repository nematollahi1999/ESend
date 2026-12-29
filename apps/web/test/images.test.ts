// Pictures of a workspace: what is taken, how it is served, and how it gets into an email.
import { SPECIMEN } from '@mail/blocks/design/model';
import { ICONS } from '@mail/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { makeWorkspace } from './builder-workspace.ts';
import { ORIGIN, query, signUp, visitor, type Visitor } from './harness.ts';
import { GIF, JPEG, png, send, upload, type Uploaded } from './pictures.ts';

type Person = Visitor & { email: string; id: string };

const at = (path: string, workspace: string) => `${path}?workspace=${workspace}`;
const read = async <T = any>(response: Response) => (await response.json()) as T;
const list = async (workspace: string) => (await read(await person.request(at('/api/images', workspace)))).images as Uploaded[];
const remove = (workspace: string, id: string) => person.json('DELETE', at(`/api/images/${id}`, workspace));

let person: Person;

beforeAll(async () => {
  person = await signUp('pictures');
});

describe('an uploaded picture', () => {
  it.each([
    ['image/png', png(12, 7), 12, 7],
    ['image/jpeg', JPEG, 3, 2],
    ['image/gif', GIF, 3, 2],
  ])('is kept and served as %s', async (type, bytes, width, height) => {
    const workspace = await makeWorkspace(person);
    const made = await upload(person, workspace, bytes, type, 'my logo.png');
    expect(made).toEqual({ id: made.id, ref: `asset:${made.id}`, url: `${ORIGIN}/images/${made.id}`, name: 'my logo.png', width, height, bytes: bytes.length });
    expect(made.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(await list(workspace)).toEqual([made]);

    // An email client is signed in to nothing. A person who is gets no cookie with it either.
    await query("update session set expires_at = now() + interval '1 day' where user_id = $1", [person.id]);
    for (const who of [visitor(), person]) {
      const served = await who.request(made.url);
      expect(served.status).toBe(200);
      expect(served.headers.get('content-type')).toBe(type);
      expect(served.headers.get('x-content-type-options')).toBe('nosniff');
      expect(served.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
      expect(served.headers.get('set-cookie')).toBeNull();
      expect(Buffer.from(await served.arrayBuffer()).equals(bytes)).toBe(true);
    }
    expect((await visitor().request(made.url, { method: 'HEAD' })).status).toBe(200);
  });

  // Whoever gets an email could read what a camera or an editor wrote into its pictures.
  it('is kept without the notes that say where and when it was made', async () => {
    const workspace = await makeWorkspace(person);
    const place = '51.5074N-0.1278W';
    // A comment just after the start of a JPEG, and as much after its end.
    const comment = Buffer.concat([Buffer.from([0xff, 0xfe, 0, place.length + 2]), Buffer.from(place)]);
    const given = Buffer.concat([JPEG.subarray(0, 2), comment, JPEG.subarray(2), Buffer.from(place)]);
    const made = await upload(person, workspace, given, 'image/jpeg', 'photo.jpg');
    expect([made.width, made.height, made.bytes]).toEqual([3, 2, JPEG.length]);
    const served = Buffer.from(await (await visitor().request(made.url)).arrayBuffer());
    expect(served.equals(JPEG)).toBe(true);
  });

  // By what is in it: its name and what the sender calls it count for nothing.
  it('is judged by what it holds', async () => {
    const workspace = await makeWorkspace(person);
    const made = await upload(person, workspace, JPEG, 'image/png', 'really-a-jpeg.png');
    expect((await visitor().request(made.url)).headers.get('content-type')).toBe('image/jpeg');
  });

  it('is refused when it is not one of the three, or is too big, and nothing is kept', async () => {
    const workspace = await makeWorkspace(person);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const webp = Buffer.from('RIFF\x1a\x00\x00\x00WEBPVP8L\x0d\x00\x00\x00\x2f\x00\x00\x00', 'latin1');
    const big = Buffer.concat([png(), Buffer.alloc(2_000_000)]);
    const cases: [string, Buffer, string, number][] = [
      ['an SVG', svg, 'image/svg+xml', 400],
      ['an SVG that says it is a PNG', svg, 'image/png', 400],
      ['a WebP', webp, 'image/png', 400],
      ['text', Buffer.from('hello'), 'image/png', 400],
      ['nothing', Buffer.alloc(0), 'image/png', 400],
      ['a PNG cut short', png(40, 40).subarray(0, 50), 'image/png', 400],
      ['a PNG with no type', png(), 'application/octet-stream', 400],
      ['a PNG called HTML', png(), 'text/html', 400],
      // Refused by what its header claims, before anything of that size is made.
      ['a header of 100000 by 100000', png(4, 3, [100_000, 100_000]), 'image/png', 413],
      ['a header of 6000 by 6000', png(4, 3, [6000, 6000]), 'image/png', 413],
      ['more than 2 MB', big, 'image/png', 413],
    ];
    for (const [what, bytes, type, status] of cases) {
      const answer = await send(person, workspace, bytes, type);
      expect(answer.status, what).toBe(status);
      expect((await read(answer)).error, what).toBeTruthy();
    }
    expect(await list(workspace)).toEqual([]);
  });

  it('keeps a name that can be shown', async () => {
    const workspace = await makeWorkspace(person);
    expect((await upload(person, workspace, png(), 'image/png', '../../etc/a\u0000b\nc.png')).name).toBe('abc.png');
    // A long name is cut short, and still says what kind of file it is.
    const long = await upload(person, workspace, png(), 'image/png', `${'n'.repeat(200)}.png`);
    expect(long.name).toBe(`${'n'.repeat(96)}.png`);
    expect((await upload(person, workspace, png(), 'image/png', `  `)).name).toBe('image');
    expect((await upload(person, workspace, png(), 'image/png', 'é'.repeat(300))).name).toBe('é'.repeat(100));
  });

  it('counts against what a workspace can hold, by number and by size', async () => {
    const many = await makeWorkspace(person);
    const fill = (workspace: string, count: number, bytes: number) =>
      query('insert into asset (workspace_id, width, height, bytes) select id, 1, 1, $3 from workspace, generate_series(1, $2) where slug = $1', [workspace, count, bytes]);
    await fill(many, 99, 10);
    await upload(person, many);
    const full = await send(person, many, png());
    expect([full.status, (await read(full)).error]).toEqual([409, expect.stringContaining('100 pictures')]);

    const heavy = await makeWorkspace(person);
    await fill(heavy, 25, 2_000_000);
    const over = await send(person, heavy, png());
    expect([over.status, (await read(over)).error]).toEqual([409, expect.stringContaining('50 MB')]);
  });

  it('is gone once deleted, from the list and from its address', async () => {
    const workspace = await makeWorkspace(person);
    const made = await upload(person, workspace);
    const answer = await remove(workspace, made.id);
    expect([answer.status, await answer.json()]).toEqual([200, {}]);
    expect(await list(workspace)).toEqual([]);
    const gone = await visitor().request(made.url);
    expect([gone.status, gone.headers.get('cache-control')]).toEqual([404, 'no-store']);
    expect((await remove(workspace, made.id)).status).toBe(404);
    for (const id of ['not-an-id', '%00', '..%2F..%2Fetc', made.id.toUpperCase() + 'x']) {
      expect((await remove(workspace, id)).status, id).toBe(404);
      expect((await visitor().request(`/images/${id}`)).status, id).toBe(404);
    }
  });

  it('cannot be deleted while the design system, a template or a saved section shows it', async () => {
    const workspace = await makeWorkspace(person);
    const inSystem = await upload(person, workspace);
    const inTemplate = await upload(person, workspace);
    const inSection = await upload(person, workspace);
    const picture = (ref: string) => ({ block: 'Image', props: { src: { url: ref }, alt: 'A' } });

    const current = await read(await person.request(at('/api/design-system', workspace)));
    const designSystem = { ...current.designSystem, brand: { ...current.designSystem.brand, logo: { src: inSystem.ref, width: 40, alt: '' } } };
    expect((await person.json('PUT', at('/api/design-system', workspace), { designSystem, variants: [], revision: current.revision })).status).toBe(200);
    await person.json('POST', at('/api/designs', workspace), { name: 'shows', starter: 'blank' });
    const design = structuredClone((await read(await person.request(at('/api/designs/shows', workspace)))).design);
    design.root.children[1].children.push(picture(inTemplate.ref));
    expect((await person.json('PUT', at('/api/designs/shows', workspace), { design, sample: {} })).status).toBe(200);
    expect((await person.json('POST', at('/api/sections', workspace), { name: 'Banner', node: picture(inSection.ref), fields: [], sample: {} })).status).toBe(201);

    for (const [image, where] of [
      [inSystem, 'design system'],
      [inTemplate, 'shows'],
      [inSection, 'Banner'],
    ] as const) {
      const refused = await remove(workspace, image.id);
      expect([refused.status, (await read(refused)).error], where).toEqual([409, expect.stringContaining(where)]);
      expect((await visitor().request(image.url)).status, where).toBe(200);
    }
    expect((await list(workspace)).length).toBe(3);
  });
});

describe('pictures in an email', () => {
  it('are drawn from their addresses, wherever they are named', async () => {
    const workspace = await makeWorkspace(person, { name: 'Picture Shop' });
    const [logo, second, backdrop, divider, block] = await Promise.all(Array.from({ length: 5 }, () => upload(person, workspace)));
    const current = await read(await person.request(at('/api/design-system', workspace)));
    const designSystem = {
      ...current.designSystem,
      brand: {
        ...current.designSystem.brand,
        logo: { src: logo!.ref, width: 40, alt: 'Main' },
        logos: [{ name: 'other', src: second!.ref, width: 60, alt: 'Other' }],
        backdrop: { src: backdrop!.ref, width: 800, offsetY: 0 },
        // Written in capitals, it is the same picture.
        divider: { src: divider!.ref.toUpperCase(), width: 600, height: 4 },
        footer: { lines: ['One Street'], social: [{ label: 'On X', icon: 'icon:x', url: 'https://example.com/x' }] },
      },
    };
    // A saved style of the header is drawn from a design system of its own.
    const variants = [{ block: 'Header', name: 'tall', label: 'Tall', style: { spacing: { header: { top: 60 } } } }];
    const design = structuredClone(SPECIMEN.design) as any;
    design.root.children[1].children.push({ block: 'Image', props: { src: { url: block!.ref }, alt: 'Block' } });
    const withOther = structuredClone(design);
    withOther.root.children[0] = { block: 'Header', props: { logo: 'other', variant: 'tall' } };

    const unsaved = await read(await person.json('POST', at('/api/render', workspace), { name: 'p', design, sample: SPECIMEN.sample, designSystem, variants }));
    const saved = await person.json('PUT', at('/api/design-system', workspace), { designSystem, variants, revision: current.revision });
    expect(saved.status).toBe(200);
    const first = await read(await person.json('POST', at('/api/render', workspace), { name: 'p', design, sample: SPECIMEN.sample }));
    expect(first).toEqual(unsaved);
    const other = await read(await person.json('POST', at('/api/render', workspace), { name: 'p', design: withOther, sample: SPECIMEN.sample }));

    for (const image of [logo!, backdrop!, divider!, block!]) expect(first.html).toContain(image.url);
    expect(first.html).toContain(`${ORIGIN}/icons/x.png`);
    expect(other.html).toContain(second!.url);
    expect(other.problems).toEqual([]);
    for (const email of [first, other]) {
      // The markup that only classic Outlook reads included.
      expect(email.html).not.toMatch(/(asset|icon):/i);
      expect(email.problems).toEqual([]);
    }
    // What is stored stays the reference, so that the address of the app can change.
    const stored = await read(await person.request(at('/api/design-system', workspace)));
    expect(stored.designSystem.brand.logo.src).toBe(logo!.ref);
  });

  it('must be the workspace’s own', async () => {
    const workspace = await makeWorkspace(person);
    const current = await read(await person.request(at('/api/design-system', workspace)));
    const missing = 'asset:00000000-0000-4000-8000-000000000000';
    const designSystem = { ...current.designSystem, brand: { ...current.designSystem.brand, logo: { src: missing, width: 40, alt: '' } } };
    const answer = await person.json('PUT', at('/api/design-system', workspace), { designSystem, variants: [], revision: current.revision });
    expect([answer.status, (await read(answer)).error]).toEqual([400, expect.stringContaining('A picture used here')]);
  });
});

describe('the built-in icons', () => {
  it('are all served, to anyone, as pictures', async () => {
    for (const name of ICONS) {
      const served = await visitor().request(`/icons/${name}.png`);
      expect(served.status, name).toBe(200);
      expect(served.headers.get('content-type'), name).toBe('image/png');
      expect(served.headers.get('x-content-type-options')).toBe('nosniff');
      expect(served.headers.get('cache-control')).toContain('public, max-age=');
      const bytes = Buffer.from(await served.arrayBuffer());
      expect(bytes.subarray(1, 4).toString('latin1'), name).toBe('PNG');
      // Twice the largest size a design system can ask for.
      expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], name).toEqual([128, 128]);
    }
    for (const path of ['nothing.png', 'x', 'x.svg', '..%2Fweb.css', '%00.png']) {
      expect((await visitor().request(`/icons/${path}`)).status, path).toBe(404);
    }
  });
});
