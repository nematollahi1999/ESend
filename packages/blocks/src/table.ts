// What a table's cells share.
export type CellAlign = 'left' | 'center' | 'right';

export const TONES = {
  normal: 'font-sans text-ink',
  label: 'font-sans text-muted',
  bold: 'font-sans font-bold text-ink',
  mono: 'font-mono text-ink',
  'mono-bold': 'font-mono font-bold text-ink',
  good: 'font-sans font-bold text-brand',
  warning: 'font-sans font-bold text-warning',
};
export type CellTone = keyof typeof TONES;

export const ALIGNS = { left: 'text-left', center: 'text-center', right: 'text-right' };

export interface HeadColumn {
  label?: string;
  align?: CellAlign;
  tone?: CellTone;
}

/** A first column of labels takes about a third of the table. */
export const isNarrow = (columns: HeadColumn[], index: number) =>
  index === 0 && columns.length > 1 && columns[0]!.tone === 'label';
