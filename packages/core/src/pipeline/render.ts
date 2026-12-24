// Step 2: server rendering.
import { THEME_KEY, type Theme } from '../theme.ts';
import type { LoadedTemplate } from './load.ts';

export function renderTemplate(template: LoadedTemplate, theme: Theme): string {
  const { body } = template.render(template.component, {
    props: template.props,
    context: new Map([[THEME_KEY, theme]]),
  });
  return body;
}
