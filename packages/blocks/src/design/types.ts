// A visual design, as stored in templates/<name>/design.json. It is data only.

/** Text is a list of pieces, so that nobody types a token and typed text never becomes one. */
export type Segment = { text: string } | { field: string };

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

export interface ListColumn {
  field: string;
  label: string;
  align?: Align;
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
  | 'ItemList';

export type RowLayout = 'half' | 'wide-left' | 'wide-right' | 'thirds';

export interface Props {
  title?: string;
  text?: Segment[];
  label?: Segment[];
  variant?: string;
  align?: Align;
  level?: 1 | 2 | 3;
  link?: Link;
  src?: Link;
  alt?: string;
  width?: number;
  height?: number;
  items?: string;
  columns?: ListColumn[];
  layout?: RowLayout;
  field?: string;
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
