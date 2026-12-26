// Step 2: server rendering.
import { DESIGN_KEY, type DesignSystem } from '../design-system.ts';
import type { LoadedTemplate } from './template.ts';

export function renderTemplate(template: LoadedTemplate, design: DesignSystem): string {
  const { body } = template.render(template.component, {
    props: template.props,
    context: new Map([[DESIGN_KEY, design]]),
  });
  return body;
}
