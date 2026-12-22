// Template data schemas. Zod describes them; a plain JSON tree is what gets stored,
// so that filling a compiled template never needs the template's source.
import { z } from 'zod';

export { z };

// Marked on the instance with a global symbol, because this module can be loaded
// twice (by Node and by Vite) and both copies must recognise the mark.
const MARK = Symbol.for('mail.fieldType');
const marked = (kind: 'url' | 'html') => Object.assign(z.string(), { [MARK]: kind });

export const field = {
  /** A link. Only https:, mailto: and tel: are accepted. */
  url: () => marked('url'),
  /** Inserted WITHOUT escaping. Only for markup your own app produces. */
  html: () => marked('html'),
};

export type FieldNode = { required: boolean } & (
  | { type: 'text' | 'boolean' | 'url' | 'html' }
  | { type: 'object'; fields: Record<string, FieldNode> }
  | { type: 'list'; fields: Record<string, FieldNode> }
);

export type Fields = Record<string, FieldNode>;

export function defineSchema<T extends z.ZodObject>(schema: T): T {
  return schema;
}

export function toFields(schema: z.ZodType): Fields {
  const node = toNode(schema, '', false);
  if (node.type !== 'object') throw new Error('A template schema must be a z.object().');
  return node.fields;
}

function toNode(schema: z.ZodType, path: string, inList: boolean): FieldNode {
  let current = schema as any;
  let required = true;
  while (current._zod.def.type === 'optional') {
    required = false;
    current = current._zod.def.innerType;
  }
  const at = path || '(root)';
  const kind: 'url' | 'html' | undefined = current[MARK];
  if (kind) return { type: kind, required };

  switch (current._zod.def.type) {
    case 'string':
      return { type: 'text', required };
    case 'boolean':
      return { type: 'boolean', required };
    case 'object':
      return { type: 'object', required, fields: toShape(current.shape, path, inList) };
    case 'array': {
      if (inList) throw new Error(`Schema field "${at}": loops go one level deep, so a list cannot hold a list.`);
      const element = current._zod.def.element;
      if (element._zod.def.type !== 'object') {
        throw new Error(`Schema field "${at}": a list must hold objects.`);
      }
      return { type: 'list', required, fields: toShape(element.shape, `${path}[]`, true) };
    }
    default:
      throw new Error(
        `Schema field "${at}" has type "${current._zod.def.type}". Use text, true/false, field.url(), ` +
          'field.html() or a list of objects. Apps send numbers and dates as finished text.',
      );
  }
}

function toShape(shape: Record<string, z.ZodType>, path: string, inList: boolean): Fields {
  return Object.fromEntries(
    Object.entries(shape).map(([key, value]) => [
      key,
      toNode(value, path ? `${path}.${key}` : key, inList),
    ]),
  );
}
