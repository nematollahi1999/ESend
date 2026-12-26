// "The same look": every element with its attributes and the styles that reach it. The
// order of declarations and the names of classes do not change how an email looks.
import { load } from 'cheerio';
import postcss from 'postcss';

/** What each class in the <style> block does, and under which condition. */
function classRules(css: string) {
  const byClass = new Map<string, string[]>();
  const others: string[] = [];
  postcss.parse(css).walkRules((rule) => {
    const media = rule.parent?.type === 'atrule' ? `@${(rule.parent as postcss.AtRule).params} ` : '';
    const declarations = rule.nodes.map(String).toSorted().join('; ');
    const single = /^\.([\w-]+)((?::[\w-]+)*)$/.exec(rule.selector);
    if (!single) return void others.push(`${media}${rule.selector} { ${declarations} }`);
    byClass.set(single[1]!, [...(byClass.get(single[1]!) ?? []), `${media}${single[2]} { ${declarations} }`]);
  });
  return { byClass, others };
}

export function look(html: string): string {
  const $ = load(html);
  const { byClass, others } = classRules($('style').text());
  const out: string[] = [...others.toSorted()];
  type AnyNode = ReturnType<ReturnType<typeof load>['root']>[number]['children'][number];
  const walk = (nodes: AnyNode[], depth: number) => {
    for (const node of nodes) {
      const pad = ' '.repeat(depth);
      if (node.type === 'text') {
        const text = node.data.replace(/\s+/g, ' ').trim();
        if (text) out.push(`${pad}${text}`);
      } else if (node.type === 'comment') {
        const outlook = /^(\[if (?!!mso)[^\]]*\]>)([\s\S]*)<!\[endif\]$/.exec(node.data);
        out.push(`${pad}<!-- ${(outlook ? `${outlook[1]} ${outlook[2]}` : node.data).replace(/\s+/g, ' ').trim()} -->`);
      } else if ('attribs' in node) {
        if (node.name === 'style') continue;
        const attributes = Object.entries(node.attribs)
          .toSorted(([a], [b]) => a.localeCompare(b))
          .map(([name, value]) => {
            if (name === 'style') return `style="${value.split(';').map((d) => d.trim()).filter(Boolean).toSorted().join('; ')}"`;
            if (name === 'class') return `rules="${value.split(/\s+/).flatMap((c) => byClass.get(c) ?? [c]).toSorted().join(' ')}"`;
            return `${name}="${value}"`;
          });
        out.push(`${pad}<${node.name} ${attributes.join(' ')}>`);
        walk(node.children as AnyNode[], depth + 1);
      }
    }
  };
  walk($.root()[0]!.children as AnyNode[], 0);
  return out.join('\n');
}
