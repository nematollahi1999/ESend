// What publishing decides (PRD Milestone 4). A published version never changes, and an app
// stays on its major version until it chooses to move, so the number says whether the data
// it already sends still fits.
import type { FieldNode, Fields } from './schema.ts';

export interface VersionNumber {
  major: number;
  minor: number;
}

/**
 * Renaming or removing a field, or adding a required one, makes a new major version, and so
 * does changing what a field holds. `previous` is the newest version there is.
 */
export function nextVersion(previous: (VersionNumber & { schema: Fields }) | undefined, schema: Fields): VersionNumber {
  if (!previous) return { major: 1, minor: 0 };
  return breaks(previous.schema, schema) ? { major: previous.major + 1, minor: 0 } : { major: previous.major, minor: previous.minor + 1 };
}

/** Whether data that fitted `before` may not fit `after`, or be shown by it. */
function breaks(before: Fields, after: Fields): boolean {
  if (Object.keys(before).some((name) => !Object.hasOwn(after, name))) return true;
  return Object.entries(after).some(([name, field]) => {
    const old = Object.hasOwn(before, name) ? before[name]! : undefined;
    if (!old) return field.required;
    if (old.type !== field.type || (field.required && !old.required)) return true;
    return 'fields' in old && 'fields' in field && breaks(old.fields, field.fields);
  });
}

// As `fill` accepts an address. A pattern takes no flags, so both cases are written out.
const ADDRESS = '^([Hh][Tt][Tt][Pp][Ss]|[Mm][Aa][Ii][Ll][Tt][Oo]|[Tt][Ee][Ll]):[^\\u0000-\\u0020]+$';

function property(field: FieldNode): Record<string, unknown> {
  switch (field.type) {
    case 'boolean':
      return { type: 'boolean' };
    case 'url':
      return { type: 'string', format: 'uri', pattern: ADDRESS };
    case 'html':
      return { type: 'string', description: 'HTML, inserted as it is.' };
    case 'object':
      return object(field.fields);
    case 'list':
      return { type: 'array', items: object(field.fields) };
    default:
      return { type: 'string' };
  }
}

const object = (fields: Fields) => ({
  type: 'object',
  required: Object.entries(fields)
    .filter(([, field]) => field.required)
    .map(([name]) => name),
  properties: Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, property(field)])),
});

/** The data a template takes, for an app to check what it is about to send. */
export const jsonSchema = (fields: Fields): Record<string, unknown> => ({ $schema: 'https://json-schema.org/draft/2020-12/schema', ...object(fields) });
