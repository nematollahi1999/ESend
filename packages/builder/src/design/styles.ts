// Which values of the design system each block reads, which a saved style of that block
// may change. Read from the block's own component in @mail/blocks.
import type { BlockName } from '@mail/blocks/design/model';
import type { VariantStyle } from '@mail/core/variants';
import { setIn } from './values.ts';

const under = (prefix: string, ...keys: string[]) => keys.map((key) => `${prefix}.${key}`);

/** `base` is the built-in style it starts from, where the block has them. */
export function stylePaths(block: BlockName, base?: string): string[] {
  switch (block) {
    case 'Header':
      return [
        ...under('type', 'name.size', 'name.weight', 'name.line', 'badge.size', 'badge.weight'),
        ...under('spacing.header', 'x', 'top', 'bottom', 'logoGap', 'badgeGap'),
        ...under('shape', 'radius.badge', 'border.badge'),
        ...under('components.badge', 'x', 'y'),
      ];
    case 'Footer':
      return [
        ...under('type', 'footer.size', 'footer.line', 'footerName.size'),
        ...under('spacing.footer', 'x', 'y', 'nameTop', 'extraTop'),
        ...under('components', 'social.style', 'social.radius', 'social.x', 'social.y', 'social.gap', 'footer.icon'),
      ];
    case 'Heading':
      return [
        ...under('type', 'h1.size', 'h1.weight', 'h1.line', 'h2.size', 'h2.weight', 'h2.line', 'h3.size', 'h3.weight', 'h3.line'),
        ...under('spacing.gap', 'heading', 'subheading'),
      ];
    case 'Text': {
      const text = base === 'small' ? 'small' : 'body';
      const gap = base === undefined || base === 'body' ? ['paragraph'] : base === 'total' ? [] : ['tight'];
      return [...under(`type.${text}`, 'size', 'line', 'weight'), ...under('spacing.gap', ...gap)];
    }
    case 'Button':
      return [
        ...under('type.button', 'size', 'weight', 'tracking'),
        ...under('shape', 'radius.button'),
        ...(base === 'secondary' ? ['shape.border.button'] : []),
        ...under('components.button', 'x', 'y', ...(base === 'secondary' ? [] : ['shadow']), 'outlookWidth'),
      ];
    case 'CodeBox':
      return [
        ...under('type', 'code.size', 'code.weight', 'caption.size', 'caption.weight'),
        ...under('shape', 'radius.codeBox', 'border.box'),
        ...under('components.codeBox', 'x', 'y', 'border', 'captionGap', 'captionTracking'),
        'spacing.gap.code',
      ];
    case 'Table':
      return [
        ...under('type', 'table.size', 'caption.size', 'caption.weight'),
        ...under('shape', 'radius.box', 'border.box'),
        ...under('components.table', 'cell', 'titleX', 'titleY'),
        'spacing.gap.table',
      ];
    case 'Divider':
      return under('components.divider', 'thickness', 'y');
    case 'Notice': {
      const danger = base === 'danger';
      return [
        ...under('type', 'small.size', 'small.line', 'small.weight', ...(danger ? ['caption.size', 'caption.weight'] : [])),
        ...(danger ? under('shape', 'radius.warning', 'border.box') : ['shape.radius.notice']),
        ...under('components.notice', 'x', ...(danger ? ['warningY', 'warningBar', 'titleGap', 'titleTracking'] : ['y']), 'paragraphGap'),
        danger ? 'spacing.gap.table' : 'spacing.gap.block',
      ];
    }
    case 'Links':
      return [
        ...under('type', 'list.size', 'list.line', 'small.size', 'small.weight'),
        ...under('shape', 'radius.box', 'border.box'),
        ...under('components.linkList', 'padding', 'indent', 'noteGap'),
        'spacing.gap.block',
      ];
    default:
      return [];
  }
}

const prune = (value: unknown): unknown => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const kept = Object.entries(value)
    .map(([key, item]) => [key, prune(item)] as const)
    .filter(([, item]) => item !== undefined);
  return kept.length ? Object.fromEntries(kept) : undefined;
};

/** A style with one value set, or, given undefined, left to the workspace again. */
export const styleWith = (style: VariantStyle, path: string, value: unknown): VariantStyle =>
  (prune(setIn(style, path, value)) ?? {}) as VariantStyle;
