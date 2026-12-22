// Steps 4 and 5: build the CSS for the classes in use, then flatten it.
import { fileURLToPath } from 'node:url';
import { compile } from '@tailwindcss/node';
import postcss from 'postcss';
import type { AtRule, ChildNode, Container, Rule } from 'postcss';
import { findCall, splitTopLevel } from './syntax.ts';

const PACKAGE_DIR = fileURLToPath(new URL('../..', import.meta.url));

/** Step 4. Preflight is left out: it resets things that email clients need. */
export async function buildCss(classes: string[], theme: string): Promise<string> {
  const compiler = await compile(
    `@import "tailwindcss/theme.css" layer(theme);
     @import "tailwindcss/utilities.css" layer(utilities);
     ${theme}`,
    { base: PACKAGE_DIR, onDependency() {} },
  );
  return compiler.build(classes);
}

export interface FlatCss {
  css: string;
  /** The `initial-value` of each removed @property rule. */
  initial: Map<string, string>;
}

/** Step 5: unwraps @layer, removes @property and @supports, and replaces theme variables. */
export function flattenCss(css: string): FlatCss {
  const root = postcss.parse(css);
  const initial = new Map<string, string>();
  const theme = new Map<string, string>();

  root.walkAtRules('property', (rule) => {
    rule.walkDecls('initial-value', (d) => void initial.set(rule.params.trim(), d.value));
    rule.remove();
  });
  root.walkAtRules('supports', (rule) => void rule.remove());
  root.walkAtRules('layer', (rule) => {
    if (rule.params === 'properties' || !rule.nodes) rule.remove();
    else rule.replaceWith(rule.nodes);
  });
  root.walkComments((comment) => void comment.remove());
  root.walkRules((rule) => {
    if (!/^:(root|host)\b/.test(rule.selector)) return;
    rule.walkDecls((d) => void theme.set(d.prop, d.value));
    rule.remove();
  });
  root.walkDecls((d) => {
    d.value = withTheme(d.value, theme, 0);
  });
  unnest(root);
  return { css: root.toString(), initial };
}

function withTheme(value: string, theme: Map<string, string>, depth: number): string {
  let out = value;
  let from = 0;
  for (;;) {
    const call = findCall(out, 'var', from);
    if (!call) return out;
    const [name = '', ...fallback] = splitTopLevel(call.inner, ',');
    const found = theme.get(name);
    if (found !== undefined && depth < 20) {
      const replacement = withTheme(found, theme, depth + 1);
      out = out.slice(0, call.start) + replacement + out.slice(call.end);
      from = call.start + replacement.length;
    } else {
      // Not a theme variable. Step into the fallback, which may name one.
      const rest = fallback.length ? `, ${withTheme(fallback.join(', '), theme, depth + 1)}` : '';
      const replacement = `var(${name}${rest})`;
      out = out.slice(0, call.start) + replacement + out.slice(call.end);
      from = call.start + replacement.length;
    }
  }
}

/** Turns nested rules and at-rules inside rules into flat ones. */
function unnest(root: Container): void {
  for (let rule = findNested(root); rule; rule = findNested(root)) {
    const { selector } = rule;
    const declarations = rule.nodes.filter((n) => n.type === 'decl');
    const lifted: ChildNode[] = [];
    if (declarations.length) lifted.push(rule.clone({ nodes: declarations.map((d) => d.clone()) }));
    for (const child of rule.nodes) {
      if (child.type === 'rule') {
        const joined = child.selector.includes('&')
          ? child.selector.replaceAll('&', selector)
          : `${selector} ${child.selector}`;
        lifted.push(child.clone({ selector: joined }));
      } else if (child.type === 'atrule') {
        const at: AtRule = child;
        const inner = rule.clone({ nodes: at.nodes?.map((n) => n.clone()) ?? [] });
        lifted.push(at.clone({ nodes: [inner] }));
      }
    }
    rule.replaceWith(lifted);
  }
}

function findNested(root: Container): Rule | undefined {
  let found: Rule | undefined;
  root.walkRules((rule) => {
    if (rule.nodes.every((n) => n.type === 'decl')) return undefined;
    found = rule;
    return false; // stops the walk
  });
  return found;
}
