// Checks every token against the schema, and where in the HTML it sits.
import { error, unique, type Diagnostic } from './diagnostics.ts';
import type { FieldNode, Fields } from './schema.ts';
import { lookupField, type Scope } from './scope.ts';
import { parseTokens, TokenError, type Node } from './tokens-tree.ts';

export interface Sources {
  html: string;
  text: string;
  subject: string;
  preview: string;
}

interface Attribute {
  name: string;
  value: string;
  start: number;
  end: number;
}

const TYPE_NAMES: Record<FieldNode['type'], string> = {
  text: 'text',
  boolean: 'a true/false field',
  url: 'a URL',
  html: 'HTML',
  object: 'a group of fields',
  list: 'a list',
};

/** Attribute values in every tag, including tags inside Outlook comments. */
function attributes(html: string): Attribute[] {
  const found: Attribute[] = [];
  for (const tag of html.matchAll(/<[A-Za-z][\w:-]*(?:"[^"]*"|'[^']*'|[^<>"'])*>/g)) {
    for (const match of tag[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      const value = match[2] ?? match[3] ?? '';
      const start = tag.index + match.index + match[0].length - value.length - 1;
      found.push({ name: match[1]!.toLowerCase(), value, start, end: start + value.length });
    }
  }
  return found;
}

/**
 * The attribute a place is inside, if any. They come in the order of the text and never
 * overlap, so they are halved: an email of many tokens has as many attributes.
 */
function attributeAt(attrs: Attribute[], at: number): Attribute | undefined {
  let low = 0;
  let high = attrs.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (attrs[middle]!.start <= at) low = middle + 1;
    else high = middle;
  }
  const last = attrs[low - 1];
  return last && at < last.end ? last : undefined;
}

const outlookBlocks = (html: string) =>
  [...html.matchAll(/<!--\[if (?![^\]]*!mso)[^\]]*\]>([\s\S]*?)<!\[endif\]-->/g)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    body: m[1]!,
  }));

export function validateTokens(fields: Fields, sources: Sources): Diagnostic[] {
  const found: Diagnostic[] = [];
  const fail = (message: string) => found.push(error('token', message));

  const outlook = outlookBlocks(sources.html);
  if (outlook.some((block) => block.body.includes('<!--tpl:'))) {
    fail('<If> and <Each> cannot be used inside Outlook markup.');
  }
  const attrs = attributes(sources.html);
  const styles = [...sources.html.matchAll(/<style\b[\s\S]*?<\/style>/gi)].map((m) => ({ start: m.index, end: m.index + m[0].length }));

  for (const [where, source] of Object.entries(sources) as [keyof Sources, string][]) {
    let nodes: Node[];
    try {
      nodes = parseTokens(source);
    } catch (problem) {
      if (!(problem instanceof TokenError)) throw problem;
      fail(problem.message);
      continue;
    }

    const walk = (list: Node[], scope: Scope) => {
      for (const node of list) {
        if (node.kind === 'text') continue;
        const name = node.kind === 'value' ? node.name : node.kind === 'if' ? node.field : node.items;
        const field = lookupField(fields, scope, name);
        if (!field) {
          fail(`Unknown field "${name}": the schema does not define it.`);
        } else if (node.kind === 'value') {
          checkValue(node, field, where);
        } else if (node.kind === 'if' && field.type !== 'boolean') {
          fail(`<If field="${name}"> needs a true/false field, but "${name}" is ${TYPE_NAMES[field.type]}.`);
        } else if (node.kind === 'each' && field.type !== 'list') {
          fail(`<Each items="${name}"> needs a list, but "${name}" is ${TYPE_NAMES[field.type]}.`);
        }
        if (node.kind === 'if') {
          walk(node.whenTrue, scope);
          walk(node.otherwise, scope);
        }
        if (node.kind === 'each') {
          if (scope.size) fail(`<Each items="${name}"> is inside another loop. Loops go one level deep.`);
          if (Object.hasOwn(fields, node.as)) fail(`The loop variable "${node.as}" has the same name as a field.`);
          walk(node.body, new Map([...scope, [node.as, field?.type === 'list' ? field.fields : {}]]));
        }
      }
    };

    const checkValue = (node: Extract<Node, { kind: 'value' }>, field: FieldNode, part: keyof Sources) => {
      const { name, at } = node;
      if (field.type === 'boolean') return fail(`"${name}" is a true/false field. Use it with <If>, not <Var>.`);
      if (field.type === 'object' || field.type === 'list') {
        return fail(`"${name}" is ${TYPE_NAMES[field.type]} and cannot be printed.`);
      }
      if (field.type === 'html' && (part === 'subject' || part === 'preview')) {
        return fail(`"${name}" is an HTML field and cannot be used in the ${part}.`);
      }
      if (part !== 'html') return;
      if (styles.some((s) => at > s.start && at < s.end)) return fail(`"${name}" cannot be used inside a <style> block.`);
      if (field.type === 'html' && outlook.some((b) => at > b.start && at < b.end)) {
        fail(`"${name}" is an HTML field and cannot be used inside Outlook markup.`);
      }
      const attr = attributeAt(attrs, at);
      if (!attr) return;
      if (field.type === 'html') fail(`"${name}" is an HTML field and cannot be used inside an attribute.`);
      if (attr.name === 'style') fail(`"${name}" cannot be used inside a style attribute.`);
      if (/^(href|src|action|background|xlink:href)$/.test(attr.name)) {
        const startsWithIt = at === attr.start;
        const safePrefix = /^(https:|mailto:|tel:)/i.test(attr.value);
        if (startsWithIt ? field.type !== 'url' : !safePrefix) {
          fail(`"${name}" is used as a link in ${attr.name}="…", so it must be declared with field.url() in the schema.`);
        }
      }
    };

    walk(nodes, new Map());
  }
  return unique(found);
}
