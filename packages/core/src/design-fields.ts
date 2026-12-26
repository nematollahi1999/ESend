// Every value of a design system outside the brand, with the words an editor shows for it.
// What each takes is read from the schema, so the two cannot disagree.
import { z } from 'zod';
import { designSystemSchema, FONTS } from './design-system.ts';

export type FieldKind = 'color' | 'number' | 'choice' | 'font' | 'line' | 'shadow';

export interface DesignFieldInfo {
  /** Where the value is, such as `spacing.gap.paragraph`. */
  path: string;
  /** The tab it is on, and the heading it is under. */
  group: 'colors' | 'fonts' | 'type' | 'spacing' | 'shape' | 'components';
  section: string;
  label: string;
  kind: FieldKind;
  min?: number;
  max?: number;
  options?: (string | number)[];
}

/** By section: each value's name within it, and its label. */
type Labels = [group: DesignFieldInfo['group'], section: string, prefix: string, labels: Record<string, string>][];

const LABELS: Labels = [
  ['colors', 'Brand', 'colors', { brand: 'Brand colour', onBrand: 'Words on the brand colour', name: 'Brand name', badge: 'Label at the top' }],
  ['colors', 'Words', 'colors', { ink: 'Headings', copy: 'Text', muted: 'Quiet text' }],
  ['colors', 'Backgrounds', 'colors', { surface: 'Card', page: 'Around the card', panel: 'Grey box', subtle: 'Table heading', tint: 'Tinted box', support: 'Help box' }],
  ['colors', 'Lines', 'colors', { cardEdge: 'Edge of the card', line: 'Box edges and dividers', rowLine: 'Between table rows', headLine: 'Under a table heading', dashLine: 'Dashed edge of a code box' }],
  ['colors', 'Warnings', 'colors', { warning: 'Warning', danger: 'Danger', dangerInk: 'Danger words', dangerSurface: 'Danger box', dangerLine: 'Danger edge' }],
  ['fonts', 'Fonts', 'fonts', { heading: 'Headings', body: 'Text', label: 'Labels', code: 'Codes' }],
  ['type', 'Headings', 'type', { 'h1.size': 'Large heading size', 'h1.weight': 'Large heading weight', 'h1.line': 'Large heading line height', 'h2.size': 'Medium heading size', 'h2.weight': 'Medium heading weight', 'h2.line': 'Medium heading line height', 'h3.size': 'Small heading size', 'h3.weight': 'Small heading weight', 'h3.line': 'Small heading line height' }],
  ['type', 'Text', 'type', { 'body.size': 'Text size', 'body.line': 'Text line height', 'body.weight': 'Text weight', 'small.size': 'Small text size', 'small.line': 'Small text line height', 'small.weight': 'Small text weight', 'base.size': 'Column text size', 'base.line': 'Column text line height', 'list.size': 'List size', 'list.line': 'List line height' }],
  ['type', 'Header and footer', 'type', { 'name.size': 'Brand name size', 'name.weight': 'Brand name weight', 'name.line': 'Brand name line height', 'footer.size': 'Footer size', 'footer.line': 'Footer line height', 'footerName.size': 'Brand name size in the footer' }],
  ['type', 'Parts', 'type', { 'button.size': 'Button size', 'button.weight': 'Button weight', 'button.tracking': 'Button letter spacing', 'badge.size': 'Label size', 'badge.weight': 'Label weight', 'caption.size': 'Caption size', 'caption.weight': 'Caption weight', 'code.size': 'Code size', 'code.weight': 'Code weight', 'table.size': 'Table size' }],
  ['spacing', 'Page', 'spacing', { emailWidth: 'Email width', 'page.x': 'Sides of the page', 'page.top': 'Above the card', 'page.bottom': 'Below the card', 'section.x': 'Sides inside the card', 'section.bottom': 'Bottom of the card', phoneX: 'Sides on a phone' }],
  ['spacing', 'Header', 'spacing.header', { x: 'Sides', top: 'Above', bottom: 'Below', logoGap: 'Between logo and name', badgeGap: 'Before the label' }],
  ['spacing', 'Footer', 'spacing.footer', { x: 'Sides', y: 'Above and below', nameTop: 'Above the name', extraTop: 'Above an extra line' }],
  ['spacing', 'Under a block', 'spacing.gap', { heading: 'Under a heading', subheading: 'Under a small heading', paragraph: 'Under a paragraph', tight: 'Under a close paragraph', block: 'Under a box', table: 'Under a table', code: 'Under a code box' }],
  ['spacing', 'Spacer steps', 'spacing.scale', { xs: 'Extra small', s: 'Small', m: 'Medium', l: 'Large', xl: 'Extra large', xxl: 'Huge' }],
  ['shape', 'Corners', 'shape.radius', { card: 'Card', button: 'Button', codeBox: 'Code box', notice: 'Notice', warning: 'Warning', box: 'Table and other boxes', badge: 'Label at the top' }],
  ['shape', 'Edges', 'shape.border', { card: 'Card', button: 'Button', box: 'Boxes', badge: 'Label at the top' }],
  ['components', 'Card', 'components.card', { shadow: 'Shadow' }],
  ['components', 'Button', 'components.button', { x: 'Room at the sides', y: 'Room above and below', shadow: 'Shadow', outlookWidth: 'Width in classic Outlook' }],
  ['components', 'Social links', 'components.social', { style: 'Style', radius: 'Corners', x: 'Room at the sides', y: 'Room above and below', gap: 'Between them' }],
  ['components', 'Footer', 'components.footer', { icon: 'Social picture size' }],
  ['components', 'Label at the top', 'components.badge', { x: 'Room at the sides', y: 'Room above and below' }],
  ['components', 'Notice', 'components.notice', { x: 'Room at the sides', y: 'Room above and below', warningY: 'Warning: room above and below', warningBar: 'Warning: bar width', paragraphGap: 'Between paragraphs', titleGap: 'Under the title', titleTracking: 'Title letter spacing' }],
  ['components', 'Table', 'components.table', { cell: 'Room in a cell', titleX: 'Title: room at the sides', titleY: 'Title: room above and below' }],
  ['components', 'Code box', 'components.codeBox', { x: 'Room at the sides', y: 'Room above and below', border: 'Edge', captionGap: 'Under the caption', captionTracking: 'Caption letter spacing' }],
  ['components', 'Divider', 'components.divider', { thickness: 'Thickness', y: 'Room above and below' }],
  ['components', 'Link list', 'components.linkList', { padding: 'Room inside', indent: 'Indent', noteGap: 'Above the note' }],
];

type Schema = z.core.JSONSchema.JSONSchema;

function at(schema: Schema, path: string): Schema {
  let found = schema;
  for (const key of path.split('.')) {
    const next = found.properties?.[key];
    if (!next || typeof next !== 'object') throw new Error(`The design system has no value at ${path}.`);
    found = next;
  }
  return found;
}

function takes(path: string, schema: Schema): Pick<DesignFieldInfo, 'kind' | 'min' | 'max' | 'options'> {
  if (path.startsWith('colors.')) return { kind: 'color' };
  if (path.startsWith('fonts.')) return { kind: 'font', options: Object.keys(FONTS) };
  if (path.endsWith('.line')) return { kind: 'line', min: 1, max: 2.5 };
  if (path.endsWith('.shadow')) return { kind: 'shadow' };
  // A literal of several values is written as `enum` or as a choice of constants.
  const choices = schema.enum ?? schema.anyOf?.map((one) => (one as Schema).const);
  if (choices) return { kind: 'choice', options: choices as (string | number)[] };
  return { kind: 'number', min: schema.minimum!, max: schema.maximum! };
}

let made: DesignFieldInfo[] | undefined;

export function designFields(): DesignFieldInfo[] {
  if (made) return made;
  const schema = z.toJSONSchema(designSystemSchema) as Schema;
  return (made = LABELS.flatMap(([group, section, prefix, labels]) =>
    Object.entries(labels).map(([key, label]) => {
      const path = `${prefix}.${key}`;
      return { path, group, section, label, ...takes(path, at(schema, path)) };
    }),
  ));
}
