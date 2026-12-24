// Reads the neutral tokens in a compiled string into a tree.

export type Node =
  | { kind: 'text'; text: string }
  | { kind: 'value'; name: string; at: number }
  | { kind: 'if'; field: string; whenTrue: Node[]; otherwise: Node[] }
  | { kind: 'each'; items: string; as: string; body: Node[] };

const NAME = String.raw`[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*`;
const TOKEN = new RegExp(
  `\\[\\[v:(${NAME})\\]\\]|<!--tpl:(if) (${NAME})-->|<!--tpl:(each) (${NAME}) ([A-Za-z_]\\w*)-->|<!--tpl:(else|/if|/each)-->`,
  'g',
);

export class TokenError extends Error {}

/** In plain text, a condition or loop token alone on its line takes the line break with it. */
export const joinControlLines = (text: string) => text.replace(/^(<!--tpl:[^>]*-->)\n/gm, '$1');

export function parseTokens(source: string): Node[] {
  const root: Node[] = [];
  const open: { node: Extract<Node, { kind: 'if' | 'each' }>; parent: Node[] }[] = [];
  let into = root;
  let from = 0;
  const text = (until: number) => {
    if (until > from) into.push({ kind: 'text', text: source.slice(from, until) });
  };

  for (const match of source.matchAll(TOKEN)) {
    const [token, value, isIf, field, isEach, items, as, other] = match;
    text(match.index);
    from = match.index + token.length;
    const top = open.at(-1);

    if (value) into.push({ kind: 'value', name: value, at: match.index });
    else if (isIf) {
      const node = { kind: 'if' as const, field: field!, whenTrue: [], otherwise: [] };
      into.push(node);
      open.push({ node, parent: into });
      into = node.whenTrue;
    } else if (isEach) {
      const node = { kind: 'each' as const, items: items!, as: as!, body: [] };
      into.push(node);
      open.push({ node, parent: into });
      into = node.body;
    } else if (other === 'else') {
      if (top?.node.kind !== 'if' || into !== top.node.whenTrue) throw new TokenError('An "else" has no matching <If>.');
      into = top.node.otherwise;
    } else {
      if (top?.node.kind !== other!.slice(1)) throw new TokenError(`A closing "${other}" token has no opening token.`);
      open.pop();
      into = top!.parent;
    }
  }
  text(source.length);
  if (open.length) throw new TokenError('An <If> or <Each> is never closed.');
  return root;
}
