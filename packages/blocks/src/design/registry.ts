// What each block is, which settings it has and where it may go. The editor's side
// panel and the validation on the server both read this, so they cannot disagree.
import type { BlockName, RowLayout, SpaceStep, TableSource, Tone } from './types.ts';

/** `source`: the setting only matters for a table whose rows come from there. */
export type Setting = { key: string; label: string; hint?: string; source?: TableSource } & (
  /** `logo`: one of the workspace's further logos, by name. */
  | { kind: 'rich' | 'plain' | 'link' | 'image' | 'condition' | 'list' | 'columns' | 'rows' | 'links' | 'logo' }
  | { kind: 'choice'; options: { value: string | number; label: string }[]; initial: string | number }
  /** Left empty, the workspace's design system decides. */
  | { kind: 'number'; min: number; max: number }
);

export interface BlockInfo {
  label: string;
  group: 'layout' | 'content';
  description: string;
  settings: Setting[];
}

/** No design system gives a block more room than this. */
const WIDEST = 900;

export const SPACE_STEPS: Record<SpaceStep, string> = {
  xs: 'Extra small',
  s: 'Small',
  m: 'Medium',
  l: 'Large',
  xl: 'Extra large',
  xxl: 'Huge',
};

export const TONE_NAMES: Record<Tone, string> = {
  normal: 'Normal',
  label: 'Grey, as a label',
  bold: 'Bold',
  mono: 'Code letters',
  'mono-bold': 'Code letters, bold',
  good: 'Brand colour',
  warning: 'Amber',
};

export const MAX_COLUMNS = 8;
export const MAX_ROWS = 20;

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

export const ROW_LAYOUTS: Record<RowLayout, { label: string; columns: number }> = {
  half: { label: 'Two equal columns', columns: 2 },
  'wide-left': { label: 'Wide left, narrow right', columns: 2 },
  'wide-right': { label: 'Narrow left, wide right', columns: 2 },
  thirds: { label: 'Three columns', columns: 3 },
};

export const BLOCKS: Record<BlockName, BlockInfo> = {
  Container: { label: 'Email', group: 'layout', description: 'The whole email.', settings: [] },
  Header: {
    label: 'Header',
    group: 'layout',
    description: 'Logo and brand name at the top.',
    settings: [
      { key: 'badge', label: 'Label at the top right', kind: 'plain', hint: 'Such as "Invoice Created". Leave empty for none.' },
      { key: 'title', label: 'Title', kind: 'plain', hint: 'Leave empty to show the brand name.' },
      { key: 'logo', label: 'Logo', kind: 'logo', hint: 'Which of the design system\u2019s logos to show.' },
    ],
  },
  Section: { label: 'Section', group: 'layout', description: 'A padded area that holds content.', settings: [] },
  Footer: {
    label: 'Footer',
    group: 'layout',
    description: 'Address and social links, under the card.',
    settings: [{ key: 'text', label: 'Extra line', kind: 'rich' }],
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
          { value: 'tight', label: 'Normal, less space below' },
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
      { ...ALIGN, initial: 'center' },
      {
        key: 'width',
        label: 'Width in classic Outlook (px)',
        kind: 'number',
        min: 80,
        max: 600,
        hint: 'Other email clients size the button to its label. Leave empty for the usual width.',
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
      { key: 'width', label: 'Width (px)', kind: 'number', min: 16, max: WIDEST, hint: 'Leave empty to fill the space.' },
    ],
  },
  Divider: { label: 'Divider', group: 'content', description: 'A thin line.', settings: [] },
  Spacer: {
    label: 'Spacer',
    group: 'content',
    description: 'Empty space.',
    settings: [
      {
        key: 'size',
        label: 'Height',
        kind: 'choice',
        initial: 's',
        options: Object.entries(SPACE_STEPS).map(([value, label]) => ({ value, label })),
      },
    ],
  },
  CodeBox: {
    label: 'Code box',
    group: 'content',
    description: 'A one-time code, large.',
    settings: [
      { key: 'text', label: 'Code', kind: 'rich' },
      { key: 'caption', label: 'Line under the code', kind: 'plain' },
    ],
  },
  Table: {
    label: 'Table',
    group: 'content',
    description: 'Rows and columns in a bordered box, such as server details or invoice lines.',
    settings: [
      { key: 'title', label: 'Title', kind: 'plain', hint: 'Leave empty for no title row.' },
      {
        key: 'source',
        label: 'Rows',
        kind: 'choice',
        initial: 'typed',
        options: [
          { value: 'typed', label: 'Typed here, one by one' },
          { value: 'list', label: 'One for each entry of a list' },
        ],
      },
      { key: 'items', label: 'List', kind: 'list', source: 'list' },
      { key: 'columns', label: 'Columns', kind: 'columns' },
      { key: 'rows', label: 'Table rows', kind: 'rows', source: 'typed' },
    ],
  },
  Notice: {
    label: 'Notice',
    group: 'content',
    description: 'A box with a note, a warning or an offer of help.',
    settings: [
      {
        key: 'variant',
        label: 'Style',
        kind: 'choice',
        initial: 'note',
        options: [
          { value: 'note', label: 'Grey note' },
          { value: 'tint', label: 'Brand-colour note' },
          { value: 'help', label: 'Help line, centred' },
          { value: 'danger', label: 'Red warning' },
        ],
      },
      { key: 'title', label: 'Bold title', kind: 'plain' },
      { key: 'text', label: 'Text', kind: 'rich' },
      { key: 'linkLabel', label: 'Link words', kind: 'plain', hint: 'Added after the text. Leave empty for no link.' },
      { key: 'link', label: 'Link', kind: 'link' },
      { key: 'extraTitle', label: 'Second paragraph: bold start', kind: 'plain' },
      { key: 'extra', label: 'Second paragraph', kind: 'rich' },
    ],
  },
  Social: {
    label: 'Social links',
    group: 'content',
    description: 'The social links of the design system, as pictures or buttons.',
    settings: [{ ...ALIGN, initial: 'center' }],
  },
  Links: {
    label: 'Link list',
    group: 'content',
    description: 'A boxed list of links, with an optional note.',
    settings: [
      { key: 'links', label: 'Links', kind: 'links' },
      { key: 'noteTitle', label: 'Note: bold start', kind: 'plain' },
      { key: 'note', label: 'Note', kind: 'rich' },
      { key: 'noteLabel', label: 'Note: link words', kind: 'plain' },
      { key: 'noteLink', label: 'Note: link', kind: 'link' },
      { key: 'field', label: 'Show the note only when', kind: 'condition', hint: 'Leave at "Choose…" to always show it.' },
    ],
  },
};

export const BLOCK_NAMES = Object.keys(BLOCKS) as BlockName[];

/**
 * Blocks a workspace can save styles for. Those that hold other blocks are not among
 * them: the style would reach everything inside.
 */
export const STYLABLE: readonly BlockName[] = ['Header', 'Footer', 'Heading', 'Text', 'Button', 'CodeBox', 'Table', 'Divider', 'Notice', 'Links'];

/** The styles a block has without any being saved for it. */
export function builtInStyles(block: BlockName): { value: string; label: string }[] {
  const setting = BLOCKS[block].settings.find((s) => s.key === 'variant');
  return setting?.kind === 'choice' ? setting.options.map((o) => ({ value: String(o.value), label: o.label })) : [];
}

/** What a workspace's saved styles get wrong about the blocks. */
export function variantProblems(variants: { block: string; name: string; base?: string }[]): string[] {
  return variants.flatMap(({ block, name, base }) => {
    if (!STYLABLE.includes(block as BlockName)) {
      return [`A style cannot be saved for ${block} ("${name}"). It can for: ${STYLABLE.join(', ')}.`];
    }
    const own = builtInStyles(block as BlockName).map((style) => style.value);
    if (own.includes(name)) return [`${block} already has a style called ${name}.`];
    if (base !== undefined && !own.includes(base)) return [`The style ${name}: ${block} has no style called ${base} to start from.`];
    return [];
  });
}

/**
 * Blocks a workspace can replace, with a file of the same name in its blocks/ folder.
 * The parts of a table are not among them yet: its look follows the theme.
 */
export const REPLACEABLE = [
  'Container',
  'Header',
  'Section',
  'Footer',
  'Heading',
  'Text',
  'Button',
  'CodeBox',
  'Notice',
  'LinkList',
  'LinkNote',
  'Image',
  'Divider',
  'Spacer',
];

export const HOLDS_BLOCKS: BlockName[] = ['Container', 'Section', 'Row', 'Column', 'If'];

const CONTENT: BlockName[] = [
  'Heading',
  'Text',
  'Button',
  'CodeBox',
  'Table',
  'Notice',
  'Links',
  'Social',
  'Image',
  'Divider',
  'Spacer',
];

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
