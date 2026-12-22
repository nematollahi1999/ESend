import { describe, expect, it } from 'vitest';
import { convertColors } from '../src/css/color.ts';
import { resolveDeclarations } from '../src/css/declarations.ts';
import { mediaCondition } from '../src/pipeline/media.ts';

const resolve = (css: Record<string, string>, initial: [string, string][] = []) =>
  resolveDeclarations(
    Object.entries(css).map(([prop, value]) => ({ prop, value })),
    new Map(initial),
  );
const written = (css: Record<string, string>, initial: [string, string][] = []) =>
  Object.fromEntries(resolve(css, initial).declarations.map((d) => [d.prop, d.value]));

describe('colours become hex', () => {
  it.each([
    ['oklch(100% 0 0)', '#ffffff'],
    ['oklch(0% 0 0)', '#000000'],
    ['oklch(62.8% 0.25768 29.234)', '#ff0000'],
    ['#abc', '#aabbcc'],
    ['rgb(255 0 0)', '#ff0000'],
    ['color-mix(in srgb, #000 50%, #fff)', '#808080'],
    ['transparent', 'transparent'],
    ['#0000', 'transparent'],
  ])('%s is %s', (input, output) => {
    expect(convertColors(input, true).value).toBe(output);
  });

  it('mixes see-through colours against white and says so', () => {
    for (const input of ['color-mix(in srgb, #000 50%, transparent)', 'color-mix(in oklab, #000 50%, transparent)', 'rgb(0 0 0 / 50%)', '#00000080']) {
      const result = resolve({ color: input });
      expect(result.declarations[0]!.value).toMatch(/^#(7f7f7f|808080)$/);
      expect(result.blended).toEqual(['color']);
    }
  });
});

describe('what is left on an element', () => {
  it('resolves --tw- variables from the element, then @property, then the fallback', () => {
    expect(
      written(
        { '--tw-leading': '1.5rem', 'border-style': 'var(--tw-border-style)', 'line-height': 'var(--tw-leading, 2)', 'letter-spacing': 'var(--tw-tracking, 1px)' },
        [['--tw-border-style', 'solid']],
      ),
    ).toEqual({ 'border-style': 'solid', 'line-height': '24px', 'letter-spacing': '1px' });
  });

  it('reports a variable that has no value', () => {
    expect(resolve({ color: 'var(--brand)' }).unresolved).toEqual(['--brand']);
  });

  it('writes logical properties as left and right', () => {
    expect(written({ 'padding-inline': '8px', 'margin-block': '1px 2px', 'padding-inline-start': '3px', 'text-align': 'start' })).toEqual({
      'padding-left': '3px',
      'padding-right': '8px',
      'margin-top': '1px',
      'margin-bottom': '2px',
      'text-align': 'left',
    });
  });

  it('writes a unitless line height in pixels when the font size is known', () => {
    expect(written({ 'font-size': '0.875rem', 'line-height': 'calc(1.25 / 0.875)' })['line-height']).toBe('20px');
  });

  it('writes breakpoints the old way', () => {
    expect(mediaCondition('(width >= 40rem)')).toBe('(min-width: 640px)');
    expect(mediaCondition('(width < 48rem)')).toBe('(max-width: 767px)');
  });
});
