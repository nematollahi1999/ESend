// Ready-made choices for the setup wizard. Each is a change to a design system, so that
// picking one and then adjusting a value works as it should.
import type { DesignSystemChanges, FontName } from './design-system.ts';

export interface Preset {
  label: string;
  about: string;
  changes: DesignSystemChanges;
}

const corners = (card: number, button: number, box: number, badge: number): DesignSystemChanges => ({
  shape: { radius: { card, button, codeBox: box, notice: box, warning: box, box, badge } },
  components: { social: { radius: button } },
});

const room = (side: number, gap: number, paragraph: number, buttonY: number): DesignSystemChanges => ({
  spacing: {
    header: { x: side - 5, top: side, bottom: Math.round(side * 0.75) },
    section: { x: side, bottom: side + 5 },
    gap: { paragraph, block: gap, table: gap - 5, code: paragraph },
  },
  components: { button: { y: buttonY }, notice: { y: Math.round(gap / 2) + 1 } },
});

const fonts = (heading: FontName[], body: FontName[], label: FontName[] = body): DesignSystemChanges => ({ fonts: { heading, body, label } });

export const PRESETS: Record<'shape' | 'density' | 'fonts', { label: string; options: Record<string, Preset> }> = {
  shape: {
    label: 'Corners',
    options: {
      sharp: { label: 'Sharp', about: 'Square corners everywhere.', changes: corners(0, 0, 0, 0) },
      soft: { label: 'Soft', about: 'Gently rounded.', changes: corners(12, 6, 8, 4) },
      round: { label: 'Round', about: 'Large, friendly curves.', changes: corners(24, 10, 14, 8) },
      pill: { label: 'Pill', about: 'Buttons and labels fully round.', changes: corners(24, 48, 16, 48) },
    },
  },
  density: {
    label: 'Spacing',
    options: {
      compact: { label: 'Compact', about: 'More on one screen.', changes: room(28, 20, 24, 10) },
      comfortable: { label: 'Comfortable', about: 'The usual room.', changes: room(40, 30, 35, 13) },
      spacious: { label: 'Spacious', about: 'Plenty of air.', changes: room(56, 38, 44, 16) },
    },
  },
  fonts: {
    label: 'Fonts',
    options: {
      modern: { label: 'Modern', about: 'Inter, or Arial where it is missing.', changes: fonts(['Inter', 'Arial', 'sans-serif'], ['Inter', 'Arial', 'sans-serif']) },
      classic: { label: 'Classic', about: 'Georgia headings over Arial text.', changes: fonts(['Georgia', 'serif'], ['Arial', 'Helvetica', 'sans-serif']) },
      friendly: { label: 'Friendly', about: 'DM Sans throughout.', changes: fonts(['DM Sans', 'Arial', 'sans-serif'], ['DM Sans', 'Arial', 'sans-serif']) },
      plain: { label: 'Plain', about: 'Fonts every computer has.', changes: fonts(['Arial', 'Helvetica', 'sans-serif'], ['Arial', 'Helvetica', 'sans-serif']) },
    },
  },
};
