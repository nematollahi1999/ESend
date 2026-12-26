// A visual design, as stored in templates/<name>/design.json. It is data only.

/** Text is a list of pieces, so that nobody types a token and typed text never becomes one. */
export type Segment = { text: string } | { field: string };

/** A short line, such as a title: a string, or pieces when it holds data fields. */
export type Words = string | Segment[];

/** A typed address, or a link field from the app's data. */
export type Link = { url: string } | { field: string };

export type Align = 'left' | 'center' | 'right';

export interface ItemField {
  name: string;
  type: 'text' | 'url';
}

export type DesignField =
  | { name: string; type: 'text' | 'boolean' | 'url' }
  | { name: string; type: 'list'; fields: ItemField[] };

/** How the words in a table cell look. "label" is the grey of a row's name. */
export type Tone = 'normal' | 'label' | 'bold' | 'mono' | 'mono-bold' | 'good' | 'warning';

export interface TableColumn {
  /** The words above the column. A table typed by hand with none has no heading row. */
  label?: Words;
  align?: Align;
  tone?: Tone;
  /** When the rows come from a list: the field of each entry that this column shows. */
  field?: string;
}

export interface TableCell {
  value: Segment[];
  /** Instead of the column's style. */
  tone?: Tone;
  link?: Link;
}

export interface TableRow {
  cells: TableCell[];
}

/** Where a table's rows come from. */
export type TableSource = 'typed' | 'list';

export interface NamedLink {
  label: Words;
  /** A typed address, or a link field. */
  url: string | { field: string };
}

export type BlockName =
  | 'Container'
  | 'Header'
  | 'Section'
  | 'Footer'
  | 'Row'
  | 'Column'
  | 'If'
  | 'Heading'
  | 'Text'
  | 'Button'
  | 'Image'
  | 'Divider'
  | 'Spacer'
  | 'Table'
  | 'CodeBox'
  | 'Notice'
  | 'Links'
  | 'Social';

/** A step of the design system's spacing scale. */
export type SpaceStep = 'xs' | 's' | 'm' | 'l' | 'xl' | 'xxl';

export type RowLayout = 'half' | 'wide-left' | 'wide-right' | 'thirds';

export interface Props {
  title?: Words;
  text?: Segment[];
  label?: Segment[];
  variant?: string;
  align?: Align;
  level?: 1 | 2 | 3;
  link?: Link;
  src?: Link;
  alt?: Words;
  width?: number;
  size?: SpaceStep;
  source?: TableSource;
  items?: string;
  columns?: TableColumn[];
  layout?: RowLayout;
  /** A true/false field: a condition's, or the one that shows a link list's note. */
  field?: string;
  badge?: Words;
  caption?: Words;
  rows?: TableRow[];
  extraTitle?: Words;
  extra?: Segment[];
  linkLabel?: Words;
  links?: NamedLink[];
  noteTitle?: Words;
  note?: Segment[];
  noteLabel?: Words;
  noteLink?: Link;
  /** Which of the workspace's further logos a header shows. */
  logo?: string;
}

export interface Node {
  block: BlockName;
  props?: Props;
  children?: Node[];
  /** Only for If: what shows when the field is false. */
  otherwise?: Node[];
}

export interface Design {
  version: string;
  title: string;
  subject: Segment[];
  preview: Segment[];
  fields: DesignField[];
  root: Node;
}
