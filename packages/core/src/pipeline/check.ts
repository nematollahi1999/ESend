// Step 9: checks the CSS against what email clients can do.
import postcss from 'postcss';
import { leftovers, resolveDeclarations, type Declaration } from '../css/declarations.ts';
import { error, warning, type Diagnostic } from '../diagnostics.ts';
import { decodeAttribute, parseHtml } from './dom.ts';
import type { ClassRule } from './split.ts';

interface Problem {
  feature: string;
  advice: string;
}

const LAYOUT = 'Use the Row and Column blocks.';
const GAP = 'Use the Spacer block.';

function forbidden({ prop, value }: Declaration): Problem | undefined {
  if (prop === 'display' && /\bflex\b/.test(value)) return { feature: 'flexbox', advice: LAYOUT };
  if (prop === 'display' && /\bgrid\b/.test(value)) return { feature: 'grid', advice: LAYOUT };
  if (/^(flex|justify-|align-items|align-content|align-self|place-)|^order$/.test(prop)) return { feature: 'flexbox', advice: LAYOUT };
  if (prop.startsWith('grid')) return { feature: 'grid', advice: LAYOUT };
  if (/^((row|column)-)?gap$/.test(prop)) return { feature: 'gap', advice: GAP };
  if (prop === 'position' && value !== 'static') return { feature: 'positioning', advice: LAYOUT };
  if (/^(top|right|bottom|left|z-index)$|^inset/.test(prop)) return { feature: 'positioning', advice: LAYOUT };
  if (/^(transform|translate|rotate|scale)$/.test(prop)) return { feature: 'transforms', advice: 'Use an image instead.' };
  if (/^(backdrop-)?filter$/.test(prop)) return { feature: 'filters', advice: 'Edit the image before uploading it.' };
  if (prop.startsWith('animation')) return { feature: 'animation', advice: 'Use an animated GIF with the Image block.' };
  if (prop.startsWith('--') && !prop.startsWith('--tw-')) return { feature: 'CSS variables', advice: 'Write the value directly.' };
  return undefined;
}

const SAFE_FONTS = /^(arial|helvetica|verdana|tahoma|trebuchet ms|georgia|times|times new roman|courier|courier new|serif|sans-serif|monospace|-apple-system|blinkmacsystemfont|segoe ui|ui-sans-serif|ui-serif|ui-monospace|system-ui)$/i;

function risky({ prop, value }: Declaration): string | undefined {
  if (prop === 'box-shadow' || prop === '--tw-shadow') return 'Shadows';
  if (/radius/.test(prop)) return 'Rounded corners';
  if (/gradient\(|--tw-gradient/.test(`${prop} ${value}`)) return 'Gradients';
  if (/^background(-image)?$/.test(prop) && /url\(/.test(value)) return 'Background images';
  if (prop === 'font-family' && !value.startsWith('var(')) {
    const custom = value.split(',').some((f) => !SAFE_FONTS.test(f.trim().replace(/^['"]|['"]$/g, '')));
    if (custom) return 'Custom fonts';
  }
  return undefined;
}

function inspect(subject: string, declarations: Declaration[]): Diagnostic[] {
  const found: Diagnostic[] = [];
  for (const declaration of declarations) {
    const problem = forbidden(declaration);
    if (problem) {
      found.push(error('css-unsupported', `${subject} uses ${problem.feature}, which email clients do not support. ${problem.advice}`));
      break;
    }
  }
  for (const declaration of declarations) {
    const name = risky(declaration);
    if (name) found.push(warning('css-partial', `${subject}: ${name.toLowerCase()} are missing in some email clients.`));
  }
  return found;
}

/** What is left of one class rule once its values are worked out. */
function checkValues(subject: string, rule: ClassRule, initial: Map<string, string>): Diagnostic[] {
  const resolved = resolveDeclarations(rule.declarations, initial);
  const found = resolved.unresolved.map((name) =>
    error('css-value', `${subject} uses the CSS variable ${name}. Email clients do not support CSS variables.`),
  );
  for (const left of leftovers(resolved.declarations)) {
    found.push(error('css-value', `${subject} still has ${left} after compiling, which email clients cannot read. Use a fixed value.`));
  }
  // Inlined rules are reported per element in step 7. Rules for the <style> block are not.
  if (resolved.blended.length && (rule.media.length || rule.selector.includes(':'))) {
    found.push(warning('opacity', `${subject}: a see-through colour was mixed against white.`));
  }
  return found;
}

export function checkClassRules(rules: ClassRule[], initial = new Map<string, string>()): Diagnostic[] {
  return rules.flatMap((rule) => {
    const subject = `Class "${rule.className}"`;
    if (/(^|:)-?space-[xy]-/.test(rule.className)) {
      return [error('css-unsupported', `${subject} adds space between children, which email clients do not support. ${GAP}`)];
    }
    const found = [...inspect(subject, rule.declarations), ...checkValues(subject, rule, initial)];
    if (/(^|:)(group-|peer-)?hover:/.test(rule.className)) {
      found.push(warning('css-partial', `${subject}: hover styles are missing in some email clients.`));
    }
    if (/(^|:)dark:/.test(rule.className)) {
      found.push(warning('css-partial', `${subject}: dark mode styles are missing in some email clients.`));
    }
    const headCapable = /^\.(?:\\[0-9a-fA-F]{1,6} ?|\\.|[\w-])+(?::(?:hover|active|focus|focus-visible|visited|link))*$/;
    if (!headCapable.test(rule.selector) && !found.some((d) => d.severity === 'error')) {
      found.push(error('css-unsupported', `${subject} needs a selector that email clients do not support.`));
    }
    return found;
  });
}

/** `style="…"` written by hand in a template or block. */
export function checkInlineStyles(html: string): Diagnostic[] {
  const $ = parseHtml(html);
  return $('[style]')
    .toArray()
    .flatMap((element) => {
      const source = decodeAttribute($(element).attr('style') ?? '');
      let declarations: Declaration[];
      try {
        declarations = postcss
          .parse(source)
          .nodes.filter((n) => n.type === 'decl')
          .map((d) => ({ prop: d.prop.toLowerCase(), value: d.value }));
      } catch {
        return []; // Step 7 reports it.
      }
      const tag = 'tagName' in element ? element.tagName : 'element';
      return inspect(`The style on <${tag}>`, declarations);
    });
}
