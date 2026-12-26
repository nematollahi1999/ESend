import { builtInStyles, STYLABLE } from '@mail/blocks/design/model';
import { defaultDesignSystem } from '@mail/core/design-system';
import { designFields } from '@mail/core/design-fields';
import { resolveVariants } from '@mail/core/variants';
import { describe, expect, it } from 'vitest';
import { blockDesign } from '../src/design/block-design.ts';
import { stylePaths, styleWith } from '../src/design/styles.ts';
import { getIn } from '../src/design/values.ts';

describe('the values a block style can change', () => {
  const fields = new Set(designFields().map((field) => field.path));

  it('are values of the design system that a style may hold', () => {
    for (const block of STYLABLE) {
      for (const base of [undefined, ...builtInStyles(block).map((s) => s.value)]) {
        const paths = stylePaths(block, base);
        expect(paths.length, block).toBeGreaterThan(0);
        for (const path of paths) {
          expect(fields.has(path), path).toBe(true);
          const value = getIn(defaultDesignSystem, path) ?? 1.5;
          const style = styleWith({}, path, value);
          expect(() => resolveVariants(defaultDesignSystem, [{ block, name: 'mine', label: 'Mine', base, style }]), path).not.toThrow();
        }
      }
    }
  });

  it('leave out what the workspace’s own setup gives the block nothing to do with', () => {
    expect(stylePaths('Footer', undefined, { social: 'icons' })).not.toContain('components.social.radius');
    expect(stylePaths('Footer', undefined, { social: 'icons' })).toContain('components.footer.icon');
    expect(stylePaths('Footer', undefined, { social: 'outline' })).toContain('shape.border.button');
    expect(stylePaths('Footer', undefined, { social: 'outline' })).not.toContain('components.footer.icon');
    expect(stylePaths('Header', undefined, { mark: 'logo' })).not.toContain('type.name.size');
    expect(stylePaths('Header', undefined, { mark: 'name' })).not.toContain('spacing.header.logoGap');
    // An outlined button keeps its edge whatever the footer does.
    expect(stylePaths('Button', 'secondary', { social: 'icons' })).toContain('shape.border.button');
  });

  it('are stored only where they differ, and leave no empty group behind', () => {
    const style = styleWith({}, 'shape.radius.button', 0);
    expect(style).toEqual({ shape: { radius: { button: 0 } } });
    expect(styleWith(style, 'shape.radius.button', undefined)).toEqual({});
  });

  it('can each be seen in an email that shows the block in its style', () => {
    for (const block of STYLABLE) {
      const { design } = blockDesign(block, 'mine');
      expect(JSON.stringify(design), block).toContain(`"block":"${block}"`);
      expect(JSON.stringify(design), block).toContain('"variant":"mine"');
    }
  });
});
