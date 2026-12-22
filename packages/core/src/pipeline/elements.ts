// Step 7: resolves what is left on each element, then adds bgcolor and width.
import postcss from 'postcss';
import { leftovers, resolveDeclarations, type Declaration } from '../css/declarations.ts';
import { error, warning, type Diagnostic } from '../diagnostics.ts';
import { decodeAttribute, encodeAttribute, parseHtml } from './dom.ts';

export function resolveElements(
  html: string,
  initial: Map<string, string>,
  /** Classes whose values step 9 has already reported. */
  reported = new Set<string>(),
): { html: string; diagnostics: Diagnostic[] } {
  const $ = parseHtml(html);
  const diagnostics: Diagnostic[] = [];

  $('[style]').each((_, element) => {
    const node = $(element);
    const source = decodeAttribute(node.attr('style') ?? '');
    let declarations: Declaration[];
    try {
      declarations = postcss
        .parse(source)
        .nodes.filter((n) => n.type === 'decl')
        .map((d) => ({ prop: d.prop, value: d.value, important: d.important }));
    } catch {
      diagnostics.push(error('css-syntax', `The style "${source}" is not valid CSS.`));
      return;
    }
    const resolved = resolveDeclarations(declarations, initial);
    const tag = 'tagName' in element ? element.tagName : 'element';
    const classes = decodeAttribute(node.attr('class') ?? '').split(/\s+/);
    if (!classes.some((name) => reported.has(name))) {
      for (const name of resolved.unresolved) {
        diagnostics.push(error('css-value', `<${tag}> uses the CSS variable ${name}. Email clients do not support CSS variables.`));
      }
      for (const left of leftovers(resolved.declarations)) {
        diagnostics.push(error('css-value', `The style on <${tag}> still has ${left} after compiling, which email clients cannot read.`));
      }
    }
    for (const prop of resolved.blended) {
      diagnostics.push(warning('opacity', `A see-through ${prop} on <${tag}> was mixed against white.`));
    }
    const style = resolved.declarations
      .map((d) => `${d.prop}: ${d.value.replace(/"/g, "'")}${d.important ? ' !important' : ''};`)
      .join(' ');
    if (style) node.attr('style', encodeAttribute(style));
    else node.removeAttr('style');

    const value = (prop: string) => resolved.declarations.find((d) => d.prop === prop)?.value;
    const background = value('background-color');
    if (/^(table|td|th|body)$/.test(tag) && background?.startsWith('#') && node.attr('bgcolor') === undefined) {
      node.attr('bgcolor', background);
    }
    const width = value('width')?.match(/^([\d.]+)(px|%)$/);
    if (/^(table|td|th|img)$/.test(tag) && width && node.attr('width') === undefined) {
      node.attr('width', width[2] === '%' ? `${width[1]}%` : width[1]!);
    }
  });

  return { html: $.html(), diagnostics };
}
