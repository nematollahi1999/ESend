// The only way to write Outlook markup. Svelte drops hand-written comments, so
// blocks send these strings through {@html}. Every ${...} is escaped here.
import { escapeHtml } from './html.ts';

/**
 * Markup that only classic Outlook reads:
 * {@html mso`<td width="${width}">`}
 */
export function mso(strings: TemplateStringsArray, ...values: (string | number)[]): string {
  const body = strings.reduce(
    (out, part, i) => out + part + (i < values.length ? escapeHtml(String(values[i])) : ''),
    '',
  );
  return `<!--[if mso]>${body}<![endif]-->`;
}

/** Put these around markup that classic Outlook must skip. */
export const notMsoStart = '<!--[if !mso]><!-->';
export const notMsoEnd = '<!--<![endif]-->';
