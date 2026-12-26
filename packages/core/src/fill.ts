// Replaces the tokens of a compiled template with real data.
import { escapeHtml, stripLineBreaks } from './html.ts';
import { toPlainText } from './pipeline/text.ts';
import type { Fields } from './schema.ts';
import { lookupField, type Scope } from './scope.ts';
import { joinControlLines, parseTokens, type Node } from './tokens-tree.ts';

export interface Fillable {
  html: string;
  text: string;
  subject: string;
  preview: string;
  schema: Fields;
}

export type Filled = Omit<Fillable, 'schema'>;

export interface DataIssue {
  path: string;
  problem: string;
}

export class FillError extends Error {
  readonly issues: DataIssue[];

  constructor(issues: DataIssue[]) {
    // Paths only: the data itself must never reach a log.
    super(`The data does not match the schema: ${issues.map((i) => `"${i.path}" ${i.problem}`).join('; ')}`);
    this.name = 'FillError';
    this.issues = issues;
  }
}

type Data = Record<string, unknown>;
type Mode = 'html' | 'text' | 'line';

const isObject = (value: unknown): value is Data => typeof value === 'object' && value !== null && !Array.isArray(value);
const own = (data: unknown, key: string) => (isObject(data) && Object.hasOwn(data, key) ? data[key] : undefined);

/** As many wrong values as are named. Data can be wrong in millions of places. */
const MOST_ISSUES = 100;
/**
 * The most characters that filling writes into any part of an email, far more than a mail
 * program shows. A few bytes of data for each of many tokens would otherwise ask for more
 * memory than there is.
 */
const MOST_FILLED = 5_000_000;

export function checkData(fields: Fields, data: unknown): DataIssue[] {
  const found: DataIssue[] = [];
  check(fields, data, '', found);
  return found;
}

function check(fields: Fields, data: unknown, prefix: string, found: DataIssue[]): void {
  if (!isObject(data)) {
    found.push({ path: prefix.replace(/\.$/, '') || '(data)', problem: 'must be an object' });
    return;
  }
  for (const [key, field] of Object.entries(fields)) {
    if (found.length >= MOST_ISSUES) return;
    const path = `${prefix}${key}`;
    const value = own(data, key);
    const issue = (problem: string) => found.push({ path, problem });
    if (value === undefined || value === null) {
      if (field.required) issue('is missing');
      continue;
    }
    switch (field.type) {
      case 'boolean':
        if (typeof value !== 'boolean') issue('must be true or false');
        break;
      case 'object':
        check(field.fields, value, `${path}.`, found);
        break;
      case 'list':
        if (!Array.isArray(value)) issue('must be a list');
        else for (let i = 0; i < value.length && found.length < MOST_ISSUES; i++) check(field.fields, value[i], `${path}[${i}].`, found);
        break;
      case 'url':
        if (typeof value !== 'string') issue('must be a string');
        else if (value === '' && !field.required) break;
        // eslint-disable-next-line no-control-regex
        else if (!/^(https:|mailto:|tel:)[^\u0000-\u0020]+$/i.test(value)) issue('must be an https:, mailto: or tel: address');
        break;
      default:
        if (typeof value !== 'string') issue('must be a string');
    }
  }
}

export function fill(compiled: Fillable, data: unknown): Filled {
  const issues = checkData(compiled.schema, data);
  if (issues.length) throw new FillError(issues);
  const run = (source: string, mode: Mode) => render(parseTokens(source), compiled.schema, data as Data, mode);

  const text = joinControlLines(compiled.text);
  return {
    html: run(compiled.html, 'html'),
    text: run(text, 'text').replace(/\n{3,}/g, '\n\n').trim(),
    subject: stripLineBreaks(run(compiled.subject, 'line')),
    preview: stripLineBreaks(run(compiled.preview, 'line')),
  };
}

function render(nodes: Node[], fields: Fields, data: Data, mode: Mode): string {
  let filled = 0;
  // Counted as it is written, so that too much is refused before it takes the memory.
  const write = (part: string) => {
    if ((filled += part.length) > MOST_FILLED) throw new FillError([{ path: '(data)', problem: 'makes an email that is too large' }]);
    return part;
  };
  // The entry that each loop is on is kept beside the data rather than copied into it:
  // data may hold much that no template asks for, and a list many entries.
  const walk = (list: Node[], scope: Scope, entries: ReadonlyMap<string, unknown>): string =>
    list
      .map((node) => {
        if (node.kind === 'text') return write(node.text);
        const name = node.kind === 'value' ? node.name : node.kind === 'if' ? node.field : node.items;
        const [first = '', ...rest] = name.split('.');
        const value = rest.reduce<unknown>(own, entries.has(first) ? entries.get(first) : own(data, first));
        if (node.kind === 'if') return walk(value === true ? node.whenTrue : node.otherwise, scope, entries);
        if (node.kind === 'each') {
          const field = lookupField(fields, scope, name);
          const inner = new Map([...scope, [node.as, field?.type === 'list' ? field.fields : {}]]);
          return (Array.isArray(value) ? value : [])
            .map((item) => walk(node.body, inner, new Map([...entries, [node.as, item]])))
            .join('');
        }
        const string = typeof value === 'string' ? value : '';
        const isHtml = lookupField(fields, scope, name)?.type === 'html';
        if (mode === 'html') return write(isHtml ? string : escapeHtml(string));
        return write(isHtml ? toPlainText(string) : string);
      })
      .join('');
  return walk(nodes, new Map(), new Map());
}
