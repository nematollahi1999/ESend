// Short ways to write a design in code, for starting points.
import type { Design, Link, Node, Segment, TableCell, Tone } from './types.ts';

export interface Starter {
  label: string;
  /** One line for the person choosing. */
  about?: string;
  design: Design;
  sample: Record<string, unknown>;
}

export const t = (text: string): Segment => ({ text });
export const f = (field: string): Segment => ({ field });
export const text = (variant: string | undefined, ...pieces: Segment[]): Node => ({
  block: 'Text',
  props: { ...(variant ? { variant } : {}), text: pieces },
});
export const heading = (...pieces: Segment[]): Node => ({ block: 'Heading', props: { text: pieces } });
export const email = (...children: Node[]): Node => ({ block: 'Container', children });
export const footer: Node = { block: 'Footer' };

export type Row = [label: string, value: Segment[], tone?: Tone, link?: Link];
/** A table of names and values, as most of these emails have. */
export const details = (title: string | undefined, ...rows: Row[]): Node => ({
  block: 'Table',
  props: {
    ...(title ? { title } : {}),
    columns: [{ tone: 'label' }, {}],
    rows: rows.map(([label, value, tone, link]) => {
      const cell: TableCell = { value, ...(tone ? { tone } : {}), ...(link ? { link } : {}) };
      return { cells: [{ value: [t(label)] }, cell] };
    }),
  },
});

export const content = (...children: Node[]): Node => ({ block: 'Section', children });
export const header = (badge: string): Node => ({ block: 'Header', props: { badge } });

