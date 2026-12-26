// What a design system can say beyond colours and sizes: several logos, social buttons,
// uploaded pictures, and the helpers the setup wizard is made of.
import { describe, expect, it } from 'vitest';
import {
  changeDesignSystem,
  defaultDesignSystem,
  designFields,
  designSystemSchema,
  paletteFrom,
  PRESETS,
  resolveImages,
  resolveVariants,
} from '@mail/core';
import { z } from 'zod';

const UUID = '0b5d7c3e-9a1f-4f6b-8d2a-6c1e2f3a4b5c';
const change = (changes: unknown) => changeDesignSystem(defaultDesignSystem, changes);

describe('pictures', () => {
  it('takes an https address, an uploaded image or a built-in icon', () => {
    for (const src of ['https://example.com/a.png', `asset:${UUID}`, 'icon:linkedin']) {
      expect(change({ brand: { logo: { src, width: 40, alt: 'A' } } }).brand.logo?.src).toBe(src);
    }
  });

  it.each(['http://example.com/a.png', 'asset:1', 'icon:../x', 'javascript:alert(1)', `asset:${UUID}" x="`])('refuses %s', (src) => {
    expect(() => change({ brand: { logo: { src, width: 40, alt: 'A' } } })).toThrow('designSystem.brand.logo.src');
  });

  it('lets a social link write or call, and nothing that runs', () => {
    const linked = (url: string) => change({ brand: { footer: { lines: [], social: [{ label: 'A', url }] } } }).brand.footer!.social[0]!.url;
    for (const url of ['mailto:help@example.com', 'tel:+441234567890', 'https://example.com']) expect(linked(url)).toBe(url);
    for (const url of ['javascript:alert(1)', 'http://example.com', 'data:text/html,x', 'mailto:a"b']) expect(() => linked(url)).toThrow('social.0.url');
  });

  it('keeps links to https', () => {
    expect(() => change({ brand: { homeUrl: `asset:${UUID}` } })).toThrow('brand.homeUrl');
  });

  it('turns each reference into the address it is served at, and leaves the rest', () => {
    const design = change({
      brand: {
        logo: { src: `asset:${UUID}`, width: 40, alt: 'A' },
        logos: [{ name: 'mark', src: `asset:${UUID}`, width: 20, alt: '' }],
        divider: { src: 'https://example.com/d.png', width: 100, height: 2 },
        footer: { lines: [`asset:${UUID}`], social: [{ label: 'X', icon: 'icon:x', url: 'https://x.com/a' }] },
      },
    });
    const resolved = resolveImages(design, { asset: 'https://app.example/images/', icon: 'https://app.example/icons/' });
    expect(resolved.brand.logo!.src).toBe(`https://app.example/images/${UUID}`);
    expect(resolved.brand.logos![0]!.src).toBe(`https://app.example/images/${UUID}`);
    expect(resolved.brand.divider!.src).toBe('https://example.com/d.png');
    expect(resolved.brand.footer!.social[0]!.icon).toBe('https://app.example/icons/x.png');
    // Words that look like a reference are words.
    expect(resolved.brand.footer!.lines).toEqual([`asset:${UUID}`]);
    expect(design.brand.logo!.src).toBe(`asset:${UUID}`);
  });
});

describe('logos and social buttons', () => {
  it('names each further logo once', () => {
    const logo = { name: 'mark', src: 'https://example.com/m.png', width: 20, alt: '' };
    expect(change({ brand: { logos: [logo] } }).brand.logos).toHaveLength(1);
    expect(() => change({ brand: { logos: [logo, logo] } })).toThrow('brand.logos');
  });

  it('lets a social link go without a picture', () => {
    expect(change({ brand: { footer: { lines: [], social: [{ label: 'Docs', url: 'https://example.com' }] } } }).brand.footer?.social[0]?.icon).toBeUndefined();
  });

  it('has a style for social buttons, which a design system saved before still loads without', () => {
    expect(defaultDesignSystem.components.social.style).toBe('icons');
    const { social: _, ...before } = defaultDesignSystem.components;
    expect(change({ components: before }).components.social.style).toBe('icons');
  });
});

describe('a palette from one colour', () => {
  const ratio = (a: string, b: string) => {
    const light = (hex: string) => {
      const [r, g, bl] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
    };
    const [hi, lo] = [light(a), light(b)].toSorted((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  };

  it.each(['#2bab89', '#2563eb', '#ffdd00', '#111111', '#ffffff', '#e11d48', '#7c3aed'])('gives a whole design system that can be read, from %s', (brand) => {
    const colors = paletteFrom(brand);
    expect(() => change({ colors })).not.toThrow();
    expect(colors.brand).toBe(brand);
    expect(ratio(colors.onBrand, colors.brand)).toBeGreaterThanOrEqual(3);
    for (const words of ['ink', 'copy', 'muted'] as const) expect(ratio(colors[words], colors.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('uses a second colour for the label at the top', () => {
    expect(paletteFrom('#2563eb', '#e11d48').badge).toBe('#e11d48');
  });

  it('refuses what is not a colour', () => {
    expect(() => paletteFrom('red')).toThrow('six hex digits');
  });
});

describe('presets', () => {
  it('each leaves a valid design system', () => {
    const all = Object.values(PRESETS).flatMap((group) => Object.values(group.options));
    expect(all.length).toBeGreaterThanOrEqual(9);
    for (const preset of all) expect(() => change(preset.changes)).not.toThrow();
  });
});

describe('what the editor offers', () => {
  // Every value that is not part of the brand, which has a form of its own.
  function leaves(schema: z.core.JSONSchema.JSONSchema, path: string): string[] {
    if (schema.type === 'object' && schema.properties) {
      return Object.entries(schema.properties).flatMap(([key, value]) => leaves(value as z.core.JSONSchema.JSONSchema, path ? `${path}.${key}` : key));
    }
    return [path];
  }

  it('has a control for every value of a design system', () => {
    const all = leaves(z.toJSONSchema(designSystemSchema), '').filter((path) => !path.startsWith('brand.'));
    expect(designFields().map((field) => field.path).toSorted()).toEqual(all.toSorted());
  });

  it('names each control and says what it takes', () => {
    for (const field of designFields()) {
      expect(field.label, field.path).toBeTruthy();
      expect(field.group, field.path).toBeTruthy();
      if (field.kind === 'number') expect(field.max, field.path).toBeGreaterThan(field.min!);
      if (field.kind === 'choice') expect(field.options!.length, field.path).toBeGreaterThan(1);
    }
    const byPath = new Map(designFields().map((field) => [field.path, field]));
    expect(byPath.get('colors.brand')!.kind).toBe('color');
    expect(byPath.get('spacing.emailWidth')).toMatchObject({ kind: 'number', min: 480, max: 900 });
    expect(byPath.get('fonts.body')!.kind).toBe('font');
    expect(byPath.get('type.h1.weight')!.kind).toBe('choice');
    expect(byPath.get('type.body.line')!.kind).toBe('line');
    expect(byPath.get('components.card.shadow')!.kind).toBe('shadow');
  });
});

describe('saved block styles', () => {
  const style = { block: 'Button', name: 'big', label: 'Big', style: { components: { button: { y: 20 } } } };

  it('gives each the design system its block then reads', () => {
    const [saved] = resolveVariants(defaultDesignSystem, [style]);
    expect(saved!.design.components.button.y).toBe(20);
    expect(saved!.design.colors).toEqual(defaultDesignSystem.colors);
  });

  it('says which value is wrong', () => {
    expect(() => resolveVariants(defaultDesignSystem, [{ ...style, style: { components: { button: { y: 999 } } } }])).toThrow('variants.0.style.components.button.y');
  });

  it('does not let a style change colours or take a name twice', () => {
    expect(() => resolveVariants(defaultDesignSystem, [{ ...style, style: { colors: {} } }])).toThrow('variants.0');
    expect(() => resolveVariants(defaultDesignSystem, [style, style])).toThrow('two styles');
  });
});
