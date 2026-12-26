// The widths that follow from a design system, and how a row shares its width.
import type { DesignSystem } from '@mail/core/design-system';
import type { RowLayout } from './design/types.ts';

export function widthsOf({ spacing, shape }: DesignSystem) {
  // Inside the card's edge and its padding.
  const content = spacing.emailWidth - 2 * shape.border.card - 2 * spacing.section.x;
  // Columns this wide stay side by side in a window as wide as the email, where the card
  // is narrower by the space around it, even when the <style> block is removed.
  return { email: spacing.emailWidth, content, columns: content - 2 * spacing.page.x };
}

/** The pixel widths of one row's columns: whole numbers that add up to `total`. */
export function columnWidths(layout: RowLayout, total: number): number[] {
  if (layout === 'thirds') {
    const third = Math.floor(total / 3);
    return [third, total - 2 * third, third];
  }
  const first = layout === 'half' ? Math.floor(total / 2) : Math.round((total * (layout === 'wide-left' ? 2 : 1)) / 3);
  return [first, total - first];
}
