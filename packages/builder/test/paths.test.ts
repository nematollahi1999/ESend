import { describe, expect, it } from 'vitest';
import { describePath, partOf } from '../src/design/paths.ts';

describe('a value that needs attention', () => {
  it('is named as the screens name it', () => {
    expect(describePath('shape.radius.card', [])).toBe('Corners: Card');
    expect(describePath('components.button.shadow.y', [])).toBe('Button: Shadow');
    expect(describePath('brand.logo.width', [])).toBe('Main logo: width');
    expect(describePath('brand.logos.1.src', [], ['white', 'mark'])).toBe('Logo mark: picture');
    expect(describePath('brand.footer.social.0.url', [])).toBe('Social link 1: address');
    expect(describePath('brand.name', [])).toBe('Brand name');
    expect(describePath('brand.banner.from', [])).toBe('Header band: first colour');
    expect(describePath('brand.banner.words', [])).toBe('Header band: words');
    expect(describePath('variants.0.style.shape.radius.button', [{ label: 'Square' }])).toBe('Style Square: Button');
  });
  it('is found on its page of the design system, and on its step of the wizard', () => {
    expect(partOf('brand.logo.src')).toEqual({ section: 'brand', step: 'logos' });
    expect(partOf('brand.name')).toEqual({ section: 'brand', step: 'footer' });
    expect(partOf('brand.banner.from')).toEqual({ section: 'brand', step: 'logos' });
    expect(partOf('brand.footer.lines.0')).toEqual({ section: 'footer', step: 'footer' });
    expect(partOf('components.social.gap')).toEqual({ section: 'components', step: 'footer' });
    expect(partOf('colors.brand')).toEqual({ section: 'colors', step: 'colours' });
    expect(partOf('spacing.gap.block')).toEqual({ section: 'spacing', step: 'shape' });
    expect(partOf('type.h1.size')).toEqual({ section: 'type', step: 'review' });
    expect(partOf('variants.2.style.type.h1.size')).toEqual({ section: 'styles', step: 'review' });
  });
});
