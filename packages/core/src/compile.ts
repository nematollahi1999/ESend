// Template and design system in, email with tokens out. The steps are those of PRD section 7.
import { changeDesignSystem, designCss, type DesignSystem } from './design-system.ts';
import { error, unique, type Diagnostic } from './diagnostics.ts';
import { toFields, type Fields } from './schema.ts';
import { buildCss, flattenCss } from './css/stylesheet.ts';
import type { LoadedTemplate } from './pipeline/template.ts';
import { renderTemplate } from './pipeline/render.ts';
import { removeMarkerComments } from './pipeline/markers.ts';
import { collectClasses } from './pipeline/classes.ts';
import { splitCss } from './pipeline/split.ts';
import { inlineCss } from './pipeline/inline.ts';
import { resolveElements } from './pipeline/elements.ts';
import { buildMediaCss, renameClasses } from './pipeline/media.ts';
import { checkClassRules, checkInlineStyles } from './pipeline/check.ts';
import { wrapDocument } from './pipeline/wrap.ts';
import { toPlainText } from './pipeline/text.ts';
import { validateTokens } from './validate.ts';

export interface Compiled {
  name: string;
  version: string;
  html: string;
  text: string;
  subject: string;
  preview: string;
  schema: Fields;
  diagnostics: Diagnostic[];
}

export async function compile(template: LoadedTemplate, designSystem: DesignSystem): Promise<Compiled> {
  // Checked here as well as where it is read: its values are written into CSS and markup.
  const design = changeDesignSystem(designSystem, undefined);
  const schema = toFields(template.schema);
  const rendered = removeMarkerComments(renderTemplate(template, design));

  const classes = collectClasses(rendered);
  const flat = flattenCss(await buildCss(classes, designCss(design)));
  const css = splitCss(flat.css);

  const classChecks = checkClassRules(css.rules, flat.initial);
  const reported = new Set(
    css.rules.filter((rule) => checkClassRules([rule], flat.initial).some((d) => d.code === 'css-value')).map((r) => r.className),
  );
  const resolved = resolveElements(inlineCss(rendered, css.inline), flat.initial, reported);
  const media = buildMediaCss(css.rules, flat.initial);
  const body = renameClasses(resolved.html, media.renames).trim();

  const { subject, preview, lang = 'en', version = '' } = template.meta;
  const html = wrapDocument({ body, title: subject, preview, mediaCss: media.css, lang, dir: 'ltr' }, design);
  const text = toPlainText(body);

  const diagnostics = [
    ...(template.problems ?? []).map((message) => error('design', message)),
    ...(/^\d+\.\d+\.\d+$/.test(version)
      ? []
      : [error('version', 'meta.ts needs a version such as \'1.0.0\'.')]),
    ...(classes.some((c) => c.startsWith('svelte-'))
      ? [error('svelte-style', 'A <style> block is not sent with the email. Use Tailwind classes instead.')]
      : []),
    ...classChecks,
    ...checkInlineStyles(rendered),
    ...resolved.diagnostics,
    ...validateTokens(schema, { html, text, subject, preview }),
  ];

  return { name: template.name, version, html, text, subject, preview, schema, diagnostics: unique(diagnostics) };
}
