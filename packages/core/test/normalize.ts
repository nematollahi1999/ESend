// "The same email": compared after parsing, because each language writes escaped
// characters in its own way.
import { load } from 'cheerio';

const parse = (html: string) =>
  load(html, { xml: { xmlMode: false, decodeEntities: true } }, false).root().contents().toArray();
type AnyNode = ReturnType<typeof parse>[number];

export function normalizeHtml(html: string): string[] {
  const out: string[] = [];
  let text = '';
  const flush = () => {
    const collapsed = text.replace(/[ \t\r\n]+/g, ' ').trim();
    if (collapsed) out.push(`text ${collapsed}`);
    text = '';
  };
  const walk = (nodes: AnyNode[]) => {
    for (const node of nodes) {
      if (node.type === 'text') text += node.data;
      else if (node.type === 'comment') {
        const data = node.data;
        // Tags that have been rendered leave empty comments behind.
        if (!data.trim() || data.startsWith('template: ')) continue;
        flush();
        const outlook = /^(\[if (?!!mso)[^\]]*\]>)([\s\S]*)<!\[endif\]$/.exec(data);
        if (outlook) out.push(`outlook ${outlook[1]}`, ...normalizeHtml(outlook[2]!), 'end outlook');
        else out.push(`comment ${data}`);
      } else if ('attribs' in node) {
        flush();
        const attributes = Object.entries(node.attribs).toSorted(([a], [b]) => a.localeCompare(b));
        out.push(`<${node.name} ${JSON.stringify(attributes)}>`);
        walk(node.children);
        flush();
        out.push(`</${node.name}>`);
      } else if ('children' in node) walk(node.children);
    }
  };
  walk(parse(html));
  flush();
  return out;
}

/** Line by line, so that two rows run into one are noticed. Blank lines may differ. */
export const normalizeText = (text: string) =>
  text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);
