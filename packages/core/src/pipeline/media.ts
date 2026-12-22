// Step 8: rules that cannot be inlined go into one <style> in the head.
import { resolveDeclarations } from '../css/declarations.ts';
import { remToPx, evaluateCalc } from '../css/calc.ts';
import { decodeAttribute, encodeAttribute, parseHtml } from './dom.ts';
import { unescapeCss, type ClassRule } from './split.ts';

const PSEUDO = /^(?::(?:hover|active|focus|focus-visible|visited|link))+$/;
const HEAD_RULE = /^\.((?:\\[0-9a-fA-F]{1,6} ?|\\.|[\w-])+)((?::[\w-]+)*)$/;

export interface MediaResult {
  css: string;
  /** Old class name to the short one used in the email. */
  renames: Map<string, string>;
}

export function buildMediaCss(rules: ClassRule[], initial: Map<string, string>): MediaResult {
  const renames = new Map<string, string>();
  const groups = new Map<string, string[]>();

  for (const rule of rules) {
    const match = HEAD_RULE.exec(rule.selector);
    const pseudo = match?.[2] ?? '';
    // Anything else, such as space-x, is reported by the checks in step 9.
    if (!match || (pseudo && !PSEUDO.test(pseudo)) || (!pseudo && !rule.media.length)) continue;
    const className = unescapeCss(match[1]!);
    const { declarations } = resolveDeclarations(rule.declarations, initial);
    if (!declarations.length) continue;

    let short = renames.get(className);
    if (!short) renames.set(className, (short = `r${renames.size + 1}`));
    // !important, because inline styles win otherwise.
    const body = declarations.map((d) => `${d.prop}:${d.value} !important`).join(';');
    const condition = rule.media.map(mediaCondition).join(' and ');
    const group = groups.get(condition) ?? [];
    group.push(`.${short}${pseudo}{${body}}`);
    groups.set(condition, group);
  }

  const css = [...groups]
    .map(([condition, list]) => (condition ? `@media ${condition}{${list.join('')}}` : list.join('')))
    .join('\n');
  return { css, renames };
}

/** `(width >= 40rem)` becomes `(min-width: 640px)`, which old clients understand. */
export function mediaCondition(params: string): string {
  return remToPx(evaluateCalc(params))
    .replace(/\(\s*width\s*>=\s*([\d.]+px)\s*\)/g, '(min-width: $1)')
    .replace(/\(\s*width\s*<\s*([\d.]+)px\s*\)/g, (_, n: string) => `(max-width: ${Number(n) - 1}px)`);
}

/** Gives elements their short class names and removes every other class. */
export function renameClasses(html: string, renames: Map<string, string>): string {
  const $ = parseHtml(html);
  $('[class]').each((_, element) => {
    const node = $(element);
    const names = decodeAttribute(node.attr('class') ?? '')
      .split(/\s+/)
      .flatMap((name) => renames.get(name) ?? []);
    if (names.length) node.attr('class', encodeAttribute(names.join(' ')));
    else node.removeAttr('class');
  });
  return $.html();
}
