// Sorts the flat CSS into rules that can be inlined and rules that cannot.
import postcss from 'postcss';
import type { ChildNode, Rule } from 'postcss';
import type { Declaration } from '../css/declarations.ts';

export interface ClassRule {
  className: string;
  selector: string;
  /** Conditions of the surrounding @media rules, outermost first. */
  media: string[];
  declarations: Declaration[];
}

export interface SplitCss {
  /** Plain `.class { … }` rules, for juice. */
  inline: string;
  /** Every rule, for the checks. */
  rules: ClassRule[];
}

const PART = String.raw`(?:\\[0-9a-fA-F]{1,6} ?|\\.|[\w-])+`;
const SIMPLE = new RegExp(`^\\.(${PART})$`);
const FIRST_CLASS = new RegExp(`\\.(${PART})`);

export const unescapeCss = (text: string) =>
  text
    .replace(/\\([0-9a-fA-F]{1,6}) ?/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/\\(.)/g, '$1');

export function splitCss(css: string): SplitCss {
  const inline: string[] = [];
  const rules: ClassRule[] = [];

  const visit = (nodes: ChildNode[], media: string[]) => {
    for (const node of nodes) {
      if (node.type === 'atrule') {
        if (node.name === 'media') visit(node.nodes ?? [], [...media, node.params]);
        continue;
      }
      if (node.type !== 'rule') continue;
      const rule: Rule = node;
      const found = FIRST_CLASS.exec(rule.selector)?.[1];
      if (!found) continue;
      const declarations = rule.nodes
        .filter((n) => n.type === 'decl')
        .map((d) => ({ prop: d.prop, value: d.value, important: d.important }));
      rules.push({ className: unescapeCss(found), selector: rule.selector, media, declarations });
      if (!media.length && SIMPLE.test(rule.selector)) inline.push(rule.toString());
    }
  };
  visit(postcss.parse(css).nodes, []);
  return { inline: inline.join('\n'), rules };
}
