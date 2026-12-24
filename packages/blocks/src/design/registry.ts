// What each block is, which settings it has and where it may go. The editor's side
// panel and the validation on the server both read this, so they cannot disagree.
import type { BlockName, RowLayout } from './types.ts';

export type Setting = { key: string; label: string; hint?: string } & (
  | { kind: 'rich' | 'plain' | 'link' | 'image' | 'condition' | 'list' | 'columns' }
  | { kind: 'choice'; options: { value: string | number; label: string }[]; initial: string | number }
  | { kind: 'number'; min: number; max: number; initial: number }
);

export interface BlockInfo {
  label: string;
  group: 'layout' | 'content';
  description: string;
  settings: Setting[];
}

const ALIGN: Setting = {
  key: 'align',
  label: 'Alignment',
  kind: 'choice',
  initial: 'left',
  options: [
    { value: 'left', label: 'Left' },
    { value: 'center', label: 'Centre' },
    { value: 'right', label: 'Right' },
  ],
};

/** The email is 600px wide. Inside a section there are 536px for content. */
export const CONTENT_WIDTH = 536;

export const ROW_LAYOUTS: Record<RowLayout, { label: string; widths: number[] }> = {
  half: { label: 'Two equal columns', widths: [268, 268] },
  'wide-left': { label: 'Wide left, narrow right', widths: [357, 179] },
  'wide-right': { label: 'Narrow left, wide right', widths: [179, 357] },
  thirds: { label: 'Three columns', widths: [179, 178, 179] },
};

export const BLOCKS: Record<BlockName, BlockInfo> = {
  Container: { label: 'Email', group: 'layout', description: 'The whole email.', settings: [] },
  Header: {
    label: 'Header',
    group: 'layout',
    description: 'Logo or brand name at the top.',
    settings: [{ key: 'title', label: 'Title', kind: 'plain', hint: 'Leave empty to show the brand name.' }],
  },
  Section: { label: 'Section', group: 'layout', description: 'A padded area that holds content.', settings: [] },
  Footer: {
    label: 'Footer',
    group: 'layout',
    description: 'Small print at the bottom.',
    settings: [{ key: 'text', label: 'Text', kind: 'rich' }],
  },
  Row: {
    label: 'Columns',
    group: 'layout',
    description: 'Content side by side. Stacks on a phone.',
    settings: [
      {
        key: 'layout',
        label: 'Layout',
        kind: 'choice',
        initial: 'half',
        options: Object.entries(ROW_LAYOUTS).map(([value, { label }]) => ({ value, label })),
      },
    ],
  },
  Column: { label: 'Column', group: 'layout', description: 'One column of a row.', settings: [ALIGN] },
  If: {
    label: 'Condition',
    group: 'layout',
    description: 'Shows content only when a true/false field is true.',
    settings: [{ key: 'field', label: 'True/false field', kind: 'condition' }],
  },
  Heading: {
    label: 'Heading',
    group: 'content',
    description: 'A title.',
    settings: [
      { key: 'text', label: 'Text', kind: 'rich' },
      {
        key: 'level',
        label: 'Size',
        kind: 'choice',
        initial: 1,
        options: [
          { value: 1, label: 'Large' },
          { value: 2, label: 'Medium' },
          { value: 3, label: 'Small' },
        ],
      },
      ALIGN,
    ],
  },
  Text: {
    label: 'Text',
    group: 'content',
    description: 'A paragraph.',
    settings: [
      { key: 'text', label: 'Text', kind: 'rich' },
      {
        key: 'variant',
        label: 'Style',
        kind: 'choice',
        initial: 'body',
        options: [
          { value: 'body', label: 'Normal' },
          { value: 'strong', label: 'Bold' },
          { value: 'total', label: 'Total line (bold, no space below)' },
          { value: 'small', label: 'Small and grey' },
        ],
      },
      ALIGN,
    ],
  },
  Button: {
    label: 'Button',
    group: 'content',
    description: 'A link that looks like a button.',
    settings: [
      { key: 'label', label: 'Label', kind: 'rich' },
      { key: 'link', label: 'Link', kind: 'link' },
      {
        key: 'variant',
        label: 'Style',
        kind: 'choice',
        initial: 'primary',
        options: [
          { value: 'primary', label: 'Filled' },
          { value: 'secondary', label: 'Outlined' },
        ],
      },
      ALIGN,
      {
        key: 'width',
        label: 'Width in classic Outlook (px)',
        kind: 'number',
        min: 80,
        max: CONTENT_WIDTH,
        initial: 200,
        hint: 'Other email clients size the button to its label.',
      },
    ],
  },
  Image: {
    label: 'Image',
    group: 'content',
    description: 'A picture from a web address.',
    settings: [
      { key: 'src', label: 'Image address', kind: 'image' },
      { key: 'alt', label: 'Description for people who cannot see it', kind: 'plain' },
      { key: 'width', label: 'Width (px)', kind: 'number', min: 16, max: CONTENT_WIDTH, initial: CONTENT_WIDTH },
    ],
  },
  Divider: { label: 'Divider', group: 'content', description: 'A thin line.', settings: [] },
  Spacer: {
    label: 'Spacer',
    group: 'content',
    description: 'Empty space.',
    settings: [
      {
        key: 'height',
        label: 'Height',
        kind: 'choice',
        initial: 16,
        options: [8, 16, 24, 32, 48].map((value) => ({ value, label: `${value}px` })),
      },
    ],
  },
  ItemList: {
    label: 'List table',
    group: 'content',
    description: 'One table row for each item of a list, such as invoice lines.',
    settings: [
      { key: 'items', label: 'List', kind: 'list' },
      { key: 'columns', label: 'Columns', kind: 'columns' },
    ],
  },
};

export const BLOCK_NAMES = Object.keys(BLOCKS) as BlockName[];

export const HOLDS_BLOCKS: BlockName[] = ['Container', 'Section', 'Row', 'Column', 'If'];

const CONTENT: BlockName[] = ['Heading', 'Text', 'Button', 'Image', 'Divider', 'Spacer', 'ItemList'];

/** Whether `block` may go directly inside the last block of `chain` (the path from the root). */
export function canHold(chain: BlockName[], block: BlockName): boolean {
  switch (chain.at(-1)) {
    case 'Container':
      return block === 'Header' || block === 'Section' || block === 'Footer';
    case 'Section':
      return CONTENT.includes(block) || block === 'Row' || (block === 'If' && !chain.includes('If'));
    case 'Row':
      return block === 'Column';
    case 'Column':
      return CONTENT.includes(block) || (block === 'If' && !chain.includes('If'));
    case 'If':
      return CONTENT.includes(block) || (block === 'Row' && !chain.includes('Column'));
    default:
      return false;
  }
}
