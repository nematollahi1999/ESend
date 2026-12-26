// A visual design is data. The same blocks and compiler turn it into an email.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compile, fill } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';
import { checkDesign, parseDesign, STARTERS, type Design } from '@mail/blocks/design/model';
import { normalizeHtml, normalizeText } from '../../core/test/normalize.ts';
import { starters } from '../../../workspaces/jump/starters.ts';
import { designSystem as jumpDesign } from '../../../workspaces/jump/design-system.ts';

const root = join(import.meta.dirname, '../../..');
const temporary = mkdtempSync(join(import.meta.dirname, '.tmp-'));
let loader: Loader;
beforeAll(async () => {
  loader = await createLoader(root);
});
afterAll(async () => {
  await loader.close();
  rmSync(temporary, { recursive: true, force: true });
});

let count = 0;
async function build(design: unknown, sample: unknown) {
  const directory = join(temporary, `d${count++}`);
  mkdirSync(directory);
  writeFileSync(join(directory, 'design.json'), JSON.stringify(design));
  writeFileSync(join(directory, 'sample.json'), JSON.stringify(sample));
  const template = await loader.load(directory);
  return { template, compiled: await compile(template, jumpDesign) };
}
const errors = (d: { severity: string; message: string }[]) => d.filter((x) => x.severity === 'error').map((x) => x.message);
const blank = () => structuredClone(STARTERS.blank) as { design: Design; sample: Record<string, unknown> };

describe('the invoice built from blocks', () => {
  it.each([true, false])('gives the same email as the coded invoice (paid: %s)', async (paid) => {
    const coded = await loader.load(join(root, 'workspaces/jump/templates/invoice'));
    const expected = await compile(coded, jumpDesign);
    // The coded invoice is Jump's, so its subject names the brand. The starting point names none.
    const { design } = STARTERS.invoice;
    const branded = { ...design, subject: [...design.subject, { text: ' from OperaVPS' }] };
    const { compiled } = await build(branded, STARTERS.invoice.sample);
    expect(errors(compiled.diagnostics)).toEqual([]);

    const data = { ...(coded.sample as object), paid };
    const a = fill(compiled, data);
    const b = fill(expected, data);
    expect(normalizeHtml(a.html)).toEqual(normalizeHtml(b.html));
    expect(normalizeText(a.text)).toEqual(normalizeText(b.text));
    expect(a.subject).toBe(b.subject);
    expect(a.preview).toBe(b.preview);
  });
});

describe('starting points', () => {
  const all = { ...STARTERS, ...starters };
  it.each(Object.keys(all) as (keyof typeof all)[])('%s builds and accepts its own sample data', async (name) => {
    const { template, compiled } = await build(all[name].design, all[name].sample);
    expect(errors(compiled.diagnostics)).toEqual([]);
    expect(template.schema.safeParse(template.sample).success).toBe(true);
    expect(() => fill(compiled, template.sample)).not.toThrow();
  });
});

describe('what a design may hold', () => {
  const design = (change: (d: Design) => void) => {
    const copy = blank().design;
    change(copy);
    return copy;
  };
  const section = (d: Design) => d.root.children!.find((n) => n.block === 'Section')!;
  const add = (d: Design, node: unknown) => section(d).children!.push(node as never);

  it('never turns typed text into a token', () => {
    const typed = design((d) => add(d, { block: 'Text', props: { text: [{ text: '[[v:secret]]' }] } }));
    expect(() => parseDesign(typed)).toThrow(/\[\[v:/);
    expect(() => parseDesign(design((d) => (d.subject = [{ text: '<!--tpl:if x-->' }])))).toThrow();
    // Not even split over two pieces that are written next to each other.
    expect(() => parseDesign(design((d) => (d.subject = [{ text: '[[' }, { text: 'v:secret]]' }])))).toThrow();
  });

  it('refuses unknown blocks and unknown settings', () => {
    expect(() => parseDesign(design((d) => add(d, { block: 'Script' })))).toThrow();
    expect(() => parseDesign(design((d) => add(d, { block: 'Text', props: { class: 'flex' } })))).toThrow();
  });

  it.each(['javascript:alert(1)', 'http://x.test', 'data:text/html,x'])('refuses the typed link %s', (url) => {
    const linked = design((d) => add(d, { block: 'Button', props: { label: [{ text: 'Go' }], link: { url } } }));
    expect(() => parseDesign(linked)).toThrow();
  });

  it.each(['__proto__', 'item', 'a b', 'customer'])('refuses the field name %s', (name) => {
    expect(() => parseDesign(design((d) => d.fields.push({ name, type: 'text' })))).toThrow();
  });

  it('reports a block in the wrong place', () => {
    const misplaced = design((d) => d.root.children!.push({ block: 'Text', props: { text: [] } }));
    expect(checkDesign(misplaced).map((p) => p.message).join()).toContain('cannot go');
  });

  it.each([
    ['a button with no link', { block: 'Button', props: { label: [{ text: 'Go' }] } }, 'link'],
    ['an image with no address', { block: 'Image', props: { alt: 'a', width: 100 } }, 'image'],
    ['a list with no field', { block: 'Table', props: { source: 'list', columns: [] } }, 'list'],
    ['a condition with no field', { block: 'If', props: {}, children: [] }, 'true/false'],
    ['a field that does not exist', { block: 'Text', props: { text: [{ field: 'nobody' }] } }, 'nobody'],
  ])('reports %s against its block, and the build fails', async (_, node, word) => {
    const broken = design((d) => add(d, node));
    const at = `1.${section(broken).children!.length - 1}`;
    const problems = checkDesign(broken);
    expect(problems.map((p) => p.path)).toContain(at);
    expect(problems.map((p) => p.message).join()).toContain(word);
    const { compiled } = await build(broken, blank().sample);
    expect(errors(compiled.diagnostics).join()).toContain(word);
  });

  it('refuses a folder that is both coded and visual', async () => {
    const directory = join(temporary, 'both');
    cpSync(join(root, 'workspaces/jump/templates/invoice'), directory, { recursive: true });
    writeFileSync(join(directory, 'design.json'), JSON.stringify(blank().design));
    await expect(loader.load(directory)).rejects.toThrow(/both/);
  });
});
