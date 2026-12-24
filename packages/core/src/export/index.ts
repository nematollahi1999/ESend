// Replaces the neutral tokens with another language's syntax.
import type { Compiled } from '../compile.ts';
import { fill, type Filled } from '../fill.ts';
import { lookupField } from '../scope.ts';
import type { Fields } from '../schema.ts';
import { joinControlLines, parseTokens, type Node } from '../tokens-tree.ts';
import type { Mapping } from '../workspace.ts';
import { WRITERS, type Language, type Mode, type Reference } from './languages.ts';
import { checkMapping } from './mapping.ts';

export type { Language } from './languages.ts';

export interface Exported extends Filled {
  warnings: string[];
}

export class ExportError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(problems.join(' '));
    this.name = 'ExportError';
    this.problems = problems;
  }
}

/** A comment just inside <body>, so that old copies can be recognised. */
function withVersion(html: string, { name, version }: Compiled): string {
  return html.replace(/<body\b[^>]*>/, (tag) => `${tag}\n<!--template: ${name} ${version}-->`);
}

function assertExportable(compiled: Compiled): void {
  const problems = compiled.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(compiled.name)) {
    problems.push(`The template folder "${compiled.name}" must be named with small letters, digits and single hyphens.`);
  }
  if (problems.length) throw new ExportError(problems);
}

/** Plain filled HTML: the same as `fill`, with the version comment. */
export function exportFilled(compiled: Compiled, data: unknown): Filled {
  assertExportable(compiled);
  const filled = fill(compiled, data);
  return { ...filled, html: withVersion(filled.html, compiled) };
}

export function exportTemplate(compiled: Compiled, options: { language: Language; mapping?: Mapping }): Exported {
  assertExportable(compiled);
  const { language, mapping } = options;
  const parts = {
    html: parseTokens(compiled.html),
    text: parseTokens(joinControlLines(compiled.text)),
    subject: parseTokens(compiled.subject),
    preview: parseTokens(compiled.preview),
  };
  const problems = checkMapping(compiled.schema, mapping, language, loopVariables(Object.values(parts).flat()));
  if (problems.length) throw new ExportError(problems);

  const warnings = new Set<string>();
  const run = (nodes: Node[], mode: Mode) => write(nodes, compiled.schema, language, mapping, mode, warnings);
  return {
    html: withVersion(run(parts.html, 'html'), compiled),
    text: run(parts.text, 'text'),
    subject: run(parts.subject, 'line'),
    preview: run(parts.preview, 'line'),
    warnings: [...warnings],
  };
}

function loopVariables(nodes: Node[]): Set<string> {
  return new Set(
    nodes.flatMap((node) => {
      if (node.kind === 'each') return [node.as, ...loopVariables(node.body)];
      return node.kind === 'if' ? [...loopVariables(node.whenTrue), ...loopVariables(node.otherwise)] : [];
    }),
  );
}

interface Loop {
  /** The schema path of the list. */
  list: string;
  fields: Fields;
}

function write(
  nodes: Node[],
  fields: Fields,
  language: Language,
  mapping: Mapping | undefined,
  mode: Mode,
  warnings: Set<string>,
): string {
  const writer = WRITERS[language];
  let out = '';
  const append = (piece: string) => {
    // Handlebars reads a backslash before a tag as "do not run this".
    if (language === 'handlebars' && piece.startsWith('{{') && out.endsWith('\\')) out += '\\';
    out += piece;
  };
  const control = (tag: string) => append(mode === 'html' ? `<!--${tag}-->` : tag);

  /** The app's name for a field, or `undefined` when the mapping leaves it out. */
  const resolve = (name: string, scope: Map<string, Loop>): { ref: Reference; expression?: string } | undefined => {
    const [first = '', ...rest] = name.split('.');
    const loop = scope.get(first);
    const key = loop ? [loop.list, ...rest].join('.') : name;
    const entry = mapping && Object.hasOwn(mapping, key) ? mapping[key] : undefined;
    if (mapping && !loop && entry === undefined) return undefined;
    const expression = typeof entry === 'object' ? entry.condition : undefined;
    const own = typeof entry === 'string' ? entry : loop ? rest.join('.') : name;
    const path = loop ? `${first}.${own}` : own;
    return { ref: { path, local: !!loop, inLoop: scope.size > 0 }, expression };
  };

  const walk = (list: Node[], scope: Map<string, Loop>) => {
    for (const node of list) {
      if (node.kind === 'text') {
        if (mode !== 'html') append(writer.literal(node.text, mode));
        else {
          node.text.split(/(<style\b[^>]*>[\s\S]*?<\/style>)/i).forEach((part, i) => {
            append(i % 2 ? writer.style(part) : writer.literal(part, mode));
          });
        }
      } else if (node.kind === 'value') {
        const found = resolve(node.name, scope);
        if (!found) continue;
        const loopFields = new Map([...scope].map(([as, loop]) => [as, loop.fields]));
        const isHtml = lookupField(fields, loopFields, node.name)?.type === 'html';
        if (isHtml && mode === 'text') {
          warnings.add(`"${node.name}" holds HTML, which ${writer.label} cannot turn into plain text, so the plain text leaves it out.`);
          continue;
        }
        append(writer.value(found.ref, isHtml, mode));
      } else if (node.kind === 'if') {
        const found = resolve(node.field, scope);
        // An optional field the app does not have is false.
        if (!found) {
          walk(node.otherwise, scope);
          continue;
        }
        control(found.expression === undefined ? writer.openIf(found.ref) : writer.openExpression(found.expression));
        walk(node.whenTrue, scope);
        if (node.otherwise.length) {
          control(writer.otherwise);
          walk(node.otherwise, scope);
        }
        control(writer.closeIf);
      } else {
        const found = resolve(node.items, scope);
        if (!found) continue;
        const field = lookupField(fields, new Map(), node.items);
        const loop = { list: node.items, fields: field?.type === 'list' ? field.fields : {} };
        control(writer.openEach(found.ref, node.as));
        walk(node.body, new Map([...scope, [node.as, loop]]));
        control(writer.closeEach);
      }
    }
  };

  walk(nodes, new Map());
  return out;
}
