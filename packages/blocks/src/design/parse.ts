// Reads design.json. Anything that is not exactly a design is refused.
import { field, z } from '@mail/core/schema';
import { BLOCK_NAMES, BLOCKS, HOLDS_BLOCKS, MAX_COLUMNS, MAX_ROWS, STYLABLE, TONE_NAMES, type Setting } from './registry.ts';
import type { Design, DesignField, Node, Segment, Tone } from './types.ts';
import { upgradeDesign } from './upgrade.ts';

const MAX_DEPTH = 8;
const MAX_BLOCKS = 300;
const RESERVED = ['__proto__', 'constructor', 'prototype'];

/** Text that the compiler would read as a token. */
export const looksLikeToken = (text: string) => text.includes('[[v:') || text.includes('<!--tpl:');
const NOT_A_TOKEN = 'Typed text cannot contain [[v: or <!--tpl:. Use the + button to add a field.';

const oneLine = (text: string) => text.replace(/[\r\n\u2028\u2029]+/g, ' ');

const plain = z
  .string()
  .max(5000)
  .transform(oneLine)
  .refine((text) => !looksLikeToken(text), NOT_A_TOKEN);

export const isFieldName = (name: string) =>
  /^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/.test(name) && !name.split('.').some((part) => RESERVED.includes(part));
const fieldName = z.string().max(100).refine(isFieldName, 'A field name uses letters, digits, underscores and dots.');
const itemName = fieldName.refine((name) => !name.includes('.'), 'A field of a list item has no dots.');

/** Pieces that sit next to each other are joined first, so a token cannot be split across them. */
const segments = z
  .array(z.union([z.strictObject({ text: plain }), z.strictObject({ field: fieldName })]))
  .max(200)
  .transform((pieces) => {
    const joined: Segment[] = [];
    for (const piece of pieces) {
      const last = joined.at(-1);
      if ('text' in piece && last && 'text' in last) last.text += piece.text;
      else if (!('text' in piece) || piece.text) joined.push({ ...piece });
    }
    return joined;
  })
  .refine((pieces) => !pieces.some((piece) => 'text' in piece && looksLikeToken(piece.text)), NOT_A_TOKEN)
  // What was joined is what is kept, and it is read again.
  .refine((pieces) => pieces.every((piece) => !('text' in piece) || piece.text.length <= 5000), 'A text has at most 5000 characters.');

/** A string, or pieces when it holds data fields. */
const words = z.union([plain, segments]);

const address = (pattern: RegExp, message: string) =>
  z.string().max(2000).refine((url) => pattern.test(url) && !looksLikeToken(url), message);

export const LINK = /^(https:\/\/|mailto:|tel:)\S+$/i;
/** An https address, or an image uploaded to the workspace. */
export const IMAGE_LINK = /^(https:\/\/\S+|asset:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

const link = (pattern: RegExp, message: string) =>
  z.union([z.strictObject({ url: address(pattern, message) }), z.strictObject({ field: fieldName })]);

const styleName = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'A style name uses small letters, digits and hyphens.');
const align = z.enum(['left', 'center', 'right']);
const tone = z.enum(Object.keys(TONE_NAMES) as [Tone, ...Tone[]]);

function settingSchema(setting: Setting): z.ZodType {
  switch (setting.kind) {
    case 'rich':
      return segments;
    case 'plain':
      return words;
    case 'link':
      return link(LINK, 'A link must start with https://, mailto: or tel:.');
    case 'image':
      return link(IMAGE_LINK, 'An image address must start with https://.');
    case 'condition':
    case 'list':
      return fieldName;
    case 'columns':
      return z
        .array(z.strictObject({ label: words.optional(), align: align.optional(), tone: tone.optional(), field: itemName.optional() }))
        .max(MAX_COLUMNS);
    case 'rows':
      return z
        .array(
          z.strictObject({
            cells: z
              .array(
                z.strictObject({
                  value: segments,
                  tone: tone.optional(),
                  link: link(LINK, 'A link must start with https://, mailto: or tel:.').optional(),
                }),
              )
              .max(MAX_COLUMNS),
          }),
        )
        .max(MAX_ROWS);
    case 'links':
      return z
        .array(
          z.strictObject({
            label: words,
            url: z.union([address(LINK, 'A link must start with https://, mailto: or tel:.'), z.strictObject({ field: fieldName })]),
          }),
        )
        .max(20);
    case 'logo':
      return z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'A logo name uses small letters, digits and hyphens.');
    case 'number':
      return z.int().min(setting.min).max(setting.max);
    case 'choice':
      return z.literal(setting.options.map((option) => option.value));
  }
}

const PROPS = Object.fromEntries(
  BLOCK_NAMES.map((name) => {
    const shape: Record<string, z.ZodType> = Object.fromEntries(BLOCKS[name].settings.map((s) => [s.key, settingSchema(s).optional()]));
    // A built-in style, or one the workspace saved. `check` knows which there are.
    if (STYLABLE.includes(name)) shape.variant = styleName.optional();
    return [name, z.strictObject(shape)];
  }),
);

const node = z.strictObject({
  block: z.enum(BLOCK_NAMES),
  props: z.record(z.string(), z.unknown()).optional(),
  children: z.array(z.unknown()).max(100).optional(),
  otherwise: z.array(z.unknown()).max(100).optional(),
});

const itemField = z.strictObject({ name: itemName, type: z.enum(['text', 'url']) });
const dataField = z.union([
  z.strictObject({ name: fieldName, type: z.enum(['text', 'boolean', 'url']) }),
  z.strictObject({ name: fieldName, type: z.literal('list'), fields: z.array(itemField).min(1).max(20) }),
]);

const design = z.strictObject({
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'The version looks like 1.0.0.'),
  title: plain,
  subject: segments,
  preview: segments,
  fields: z.array(dataField).max(200),
  root: z.unknown(),
});

/** Zod's own message, as one readable line. It names settings, never their values. */
function read<T>(schema: z.ZodType<T>, value: unknown, at: string): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  // A union only says "invalid input". The reason from the closest choice is more useful.
  const inner =
    issue.code === 'invalid_union' ? issue.errors.flat().find((i) => i.code === 'custom') : undefined;
  const where = [at, ...issue.path].filter((part) => part !== '').join('.');
  throw new Error(`design.json: ${where}: ${(inner ?? issue).message}`);
}

export function parseDesign(value: unknown): Design {
  const top = read(design, upgradeDesign(value), '');
  let count = 0;

  const parseNode = (input: unknown, at: string, depth: number): Node => {
    if (++count > MAX_BLOCKS || depth > MAX_DEPTH) throw new Error('design.json: there are too many blocks.');
    const raw = read(node, input, at);
    const props = read(PROPS[raw.block]!, raw.props ?? {}, `${at}.props`);
    const list = (branch: 'children' | 'otherwise') =>
      raw[branch]?.map((child, i) => parseNode(child, `${at}.${branch}.${i}`, depth + 1));
    if (raw.children && !HOLDS_BLOCKS.includes(raw.block)) throw new Error(`design.json: ${at}: ${raw.block} holds no blocks.`);
    if (raw.otherwise && raw.block !== 'If') throw new Error(`design.json: ${at}: only a condition has "otherwise".`);
    return {
      block: raw.block,
      ...(Object.keys(props).length ? { props } : {}),
      ...(raw.children ? { children: list('children') } : {}),
      ...(raw.otherwise ? { otherwise: list('otherwise') } : {}),
    };
  };

  const root = parseNode(top.root, 'root', 0);
  if (root.block !== 'Container') throw new Error('design.json: root: the first block must be the Container.');
  const parsed = { ...top, root };
  designSchema(parsed.fields); // Refuses names that clash.
  return parsed;
}

/** The same kind of schema that a coded template writes in schema.ts. */
export function designSchema(fields: DesignField[]) {
  interface Group {
    [name: string]: Group | z.ZodType;
  }
  const tree: Group = Object.create(null) as Group;
  const clash = (name: string) => new Error(`The field name "${name}" is used twice, or is also a group of fields.`);

  for (const entry of fields) {
    const path = entry.name.split('.');
    // The list table calls each row "item".
    if (path[0] === 'item') throw new Error('"item" is used for the rows of a list. Choose another field name.');
    let group = tree;
    for (const part of path.slice(0, -1)) {
      const next = (group[part] ??= Object.create(null) as Group);
      if (next instanceof z.ZodType) throw clash(entry.name);
      group = next;
    }
    const last = path.at(-1)!;
    if (last in group) throw clash(entry.name);
    if (entry.type === 'list') {
      const item = new Map(entry.fields.map((f) => [f.name, f.type === 'url' ? field.url() : z.string()]));
      if (item.size !== entry.fields.length) throw new Error(`The list "${entry.name}" has the same field twice.`);
      group[last] = z.array(z.object(Object.fromEntries(item)));
    } else {
      group[last] = entry.type === 'url' ? field.url() : entry.type === 'boolean' ? z.boolean() : z.string();
    }
  }

  const build = (group: Group): z.ZodObject =>
    z.object(
      Object.fromEntries(
        Object.entries(group).map(([name, value]) => [name, value instanceof z.ZodType ? value : build(value)]),
      ),
    );
  return build(tree);
}
