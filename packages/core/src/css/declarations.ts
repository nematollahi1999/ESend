// Step 7: turns the declarations left on one element into CSS that email clients read.
import { convertColors } from './color.ts';
import { evaluateCalc, remToPx } from './calc.ts';
import { findCall, splitTopLevel } from './syntax.ts';

export interface Declaration {
  prop: string;
  value: string;
  important?: boolean;
}

export interface Resolved {
  declarations: Declaration[];
  /** Variables that have no value, so the CSS cannot be written. */
  unresolved: string[];
  /** Properties whose see-through colour was mixed against white. */
  blended: string[];
}

const UNREADABLE = /(?<![\w-])(var|calc|oklch|oklab|color-mix)\(|\d(?:\.\d+)?(rem)(?![\w-])/;

/** CSS that is still there after resolving and that email clients cannot read. */
export function leftovers(declarations: Declaration[]): string[] {
  const found = new Set<string>();
  for (const { value } of declarations) {
    const match = UNREADABLE.exec(value.replace(/url\([^)]*\)/g, ''));
    if (match) found.add(match[1] ? `${match[1]}()` : match[2]!);
  }
  return [...found];
}

export function resolveDeclarations(input: Declaration[], initial: Map<string, string>): Resolved {
  const own = new Map(input.filter((d) => d.prop.startsWith('--')).map((d) => [d.prop, d.value.trim()]));
  const unresolved = new Set<string>();
  const blended = new Set<string>();
  const out: Declaration[] = [];

  for (const declaration of input) {
    const prop = declaration.prop.startsWith('--') ? declaration.prop : declaration.prop.toLowerCase();
    if (prop.startsWith('--')) continue;
    let value = substitute(declaration.value, own, initial, unresolved, 0);
    value = value.replace(/\s+in (?:oklab|oklch)(?=\s*[,)])/g, '').replace(/\s+/g, ' ').trim();
    if (prop === 'box-shadow') value = withoutEmptyShadows(value);
    value = remToPx(evaluateCalc(value));
    if (takesColor(prop)) {
      const converted = convertColors(value, blendsAgainstWhite(prop));
      value = converted.value;
      if (converted.blended) blended.add(prop);
    }
    if (prop === 'opacity' && value.endsWith('%')) value = String(parseFloat(value) / 100);
    if (!value) continue;
    for (const [name, text] of physical(prop, value)) {
      out.push({ prop: name, value: text, important: declaration.important });
    }
  }

  return { declarations: pxLineHeight(dedupe(out)), unresolved: [...unresolved], blended: [...blended] };
}

function substitute(
  value: string,
  own: Map<string, string>,
  initial: Map<string, string>,
  unresolved: Set<string>,
  depth: number,
): string {
  let out = value;
  for (;;) {
    const call = findCall(out, 'var');
    if (!call) return out;
    const [name = '', ...rest] = splitTopLevel(call.inner, ',');
    const fallback = rest.length ? rest.join(', ') : undefined;
    let found = own.get(name);
    if (found === 'initial') found = undefined;
    found ??= initial.get(name) ?? fallback;
    if (found === undefined) {
      // Tailwind leaves many of its own variables unset on purpose.
      if (!name.startsWith('--tw-')) unresolved.add(name);
      found = '';
    }
    if (depth > 20) {
      unresolved.add(name);
      found = '';
    }
    const replacement = substitute(found, own, initial, unresolved, depth + 1);
    out = out.slice(0, call.start) + replacement + out.slice(call.end);
  }
}

const withoutEmptyShadows = (value: string) =>
  splitTopLevel(value, ',')
    .filter((layer) => layer !== '0 0 #0000')
    .join(', ');

const blendsAgainstWhite = (prop: string) =>
  /^(color|background|background-color|text-decoration-color|outline|outline-color|border(-(top|right|bottom|left|inline|block)(-(start|end))?)?(-color)?)$/.test(
    prop,
  );

const takesColor = (prop: string) =>
  blendsAgainstWhite(prop) || prop === 'box-shadow' || prop === 'text-shadow' || prop === 'background-image';

/** Writes logical properties as left and right. Right-to-left arrives in Phase 3. */
function physical(prop: string, value: string): [string, string][] {
  if (prop === 'text-align') return [[prop, value === 'start' ? 'left' : value === 'end' ? 'right' : value]];

  const pair = /^(margin|padding|inset|border)-(inline|block)(-(width|style|color))?$/.exec(prop);
  if (pair) {
    const [, group, axis, suffix = ''] = pair;
    const sides = axis === 'inline' ? ['left', 'right'] : ['top', 'bottom'];
    const values = splitTopLevel(value, ' ');
    const shared = group === 'border' && !suffix;
    return sides.map((side, i): [string, string] => [
      group === 'inset' ? side : `${group}-${side}${suffix}`,
      shared ? value : (values[i] ?? values[0]!),
    ]);
  }

  const single = /^(margin|padding|inset|border)-(inline|block)-(start|end)(-(width|style|color))?$/.exec(prop);
  if (single) {
    const [, group, axis, edge, suffix = ''] = single;
    const side = axis === 'inline' ? (edge === 'start' ? 'left' : 'right') : edge === 'start' ? 'top' : 'bottom';
    return [[group === 'inset' ? side : `${group}-${side}${suffix}`, value]];
  }
  return [[prop, value]];
}

/** Keeps the last of each property, unless an earlier one is !important. */
function dedupe(declarations: Declaration[]): Declaration[] {
  const kept = new Map<string, Declaration>();
  for (const declaration of declarations) {
    const earlier = kept.get(declaration.prop);
    if (earlier?.important && !declaration.important) continue;
    kept.delete(declaration.prop);
    kept.set(declaration.prop, declaration);
  }
  return [...kept.values()];
}

/** Classic Outlook handles a pixel line height far better than a bare number. */
function pxLineHeight(declarations: Declaration[]): Declaration[] {
  const size = declarations.find((d) => d.prop === 'font-size')?.value.match(/^([\d.]+)px$/)?.[1];
  if (!size) return declarations;
  return declarations.map((d) =>
    d.prop === 'line-height' && /^[\d.]+$/.test(d.value)
      ? { ...d, value: `${Math.round(Number(d.value) * Number(size))}px` }
      : d,
  );
}
