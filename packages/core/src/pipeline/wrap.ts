// Step 10: the full HTML document.
import { escapeHtml } from '../html.ts';
import type { DesignSystem } from '../design-system.ts';

export interface Document {
  body: string;
  /** Subject, preview and title may hold value tokens. */
  title: string;
  preview: string;
  mediaCss: string;
  lang: string;
  dir: 'ltr' | 'rtl';
}

export function wrapDocument(document: Document, design: DesignSystem): string {
  const { body, title, preview, mediaCss, lang, dir } = document;
  const style = mediaCss ? `\n<style>\n${mediaCss}\n</style>` : '';
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}" dir="${dir}" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(title)}</title>${style}
</head>
<body bgcolor="${design.colors.page}" style="margin: 0; padding: 0; background-color: ${design.colors.page};">
<div style="display: none; max-height: 0; overflow: hidden; mso-hide: all;">${escapeHtml(preview)}</div>
${body}
</body>
</html>
`;
}
