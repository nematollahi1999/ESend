// Replaces the tokens of a compiled template with real data.
import { escapeHtml, stripLineBreaks } from './html.ts';
import { toPlainText } from './pipeline/text.ts';
import type { Fields } from './schema.ts';
import { lookupField, type Scope } from './scope.ts';
import { parseTokens, type Node } from './tokens-tree.ts';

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

export function checkData(fields: Fields, data: unknown, prefix = ''): DataIssue[] {
  if (!isObject(data)) return [{ path: prefix.replace(/\.$/, '') || '(data)', problem: 'must be an object' }];
  return Object.entries(fields).flatMap(([key, field]) => {
    const path = `${prefix}${key}`;
    const value = own(data, key);
    const issue = (problem: string) => [{ path, problem }];
    if (value === undefined || value === null) return field.required ? issue('is missing') : [];
    switch (field.type) {
      case 'boolean':
        return typeof value === 'boolean' ? [] : issue('must be true or false');
      case 'object':
        return checkData(field.fields, value, `${path}.`);
      case 'list':
        if (!Array.isArray(value)) return issue('must be a list');
        return value.flatMap((item, i) => checkData(field.fields, item, `${path}[${i}].`));
      case 'url':
        if (typeof value !== 'string') return issue('must be a string');
        if (value === '' && !field.required) return [];
        // eslint-disable-next-line no-control-regex
        return /^(https:|mailto:|tel:)[^\u0000-\u0020]+$/i.test(value)
          ? []
          : issue('must be an https:, mailto: or tel: address');
      default:
        return typeof value === 'string' ? [] : issue('must be a string');
    }
  });
}

export function fill(compiled: Fillable, data: unknown): Filled {
  const issues = checkData(compiled.schema, data);
  if (issues.length) throw new FillError(issues);
  const run = (source: string, mode: Mode) => render(parseTokens(source), compiled.schema, data as Data, mode);

  // A condition or loop token alone on its line takes the line break with it.
  const text = compiled.text.replace(/^(<!--tpl:[^>]*-->)\n/gm, '$1');
  return {
    html: run(compiled.html, 'html'),
    text: run(text, 'text').replace(/\n{3,}/g, '\n\n').trim(),
    subject: stripLineBreaks(run(compiled.subject, 'line')),
    preview: stripLineBreaks(run(compiled.preview, 'line')),
  };
}

function render(nodes: Node[], fields: Fields, data: Data, mode: Mode): string {
  const walk = (list: Node[], scope: Scope, values: Data): string =>
    list
      .map((node) => {
        if (node.kind === 'text') return node.text;
        const name = node.kind === 'value' ? node.name : node.kind === 'if' ? node.field : node.items;
        const value = name.split('.').reduce<unknown>(own, values);
        if (node.kind === 'if') return walk(value === true ? node.whenTrue : node.otherwise, scope, values);
        if (node.kind === 'each') {
          const field = lookupField(fields, scope, name);
          const inner = new Map([...scope, [node.as, field?.type === 'list' ? field.fields : {}]]);
          return (Array.isArray(value) ? value : [])
            .map((item) => walk(node.body, inner, { ...values, [node.as]: item }))
            .join('');
        }
        const string = typeof value === 'string' ? value : '';
        const isHtml = lookupField(fields, scope, name)?.type === 'html';
        if (mode === 'html') return isHtml ? string : escapeHtml(string);
        return isHtml ? toPlainText(string) : string;
      })
      .join('');
  return walk(nodes, new Map(), data);
}
