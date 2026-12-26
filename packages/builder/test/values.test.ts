import { defaultDesignSystem, designSystemSchema } from '@mail/core/design-system';
import { PRESETS } from '@mail/core/presets';
import { describe, expect, it } from 'vitest';
import {
  applyChanges,
  cleaned,
  fontStackFor,
  getIn,
  matches,
  moved,
  previewable,
  problemsOf,
  serverProblems,
  setIn,
  slugOf,
  stable,
} from '../src/design/values.ts';

describe('values at a path', () => {
  it('reads and writes without changing what it is given', () => {
    const before = { a: { b: [{ c: 1 }] } };
    const after = setIn(before, 'a.b.0.c', 2);
    expect(getIn(after, 'a.b.0.c')).toBe(2);
    expect(before.a.b[0]!.c).toBe(1);
  });
  it('removes a key given undefined, and makes what is missing', () => {
    expect(setIn({ a: { b: 1, c: 2 } }, 'a.b', undefined)).toEqual({ a: { c: 2 } });
    expect(setIn({}, 'brand.footer.social', [])).toEqual({ brand: { footer: { social: [] } } });
  });
  it('moves an entry of a list by one, and not past an end', () => {
    expect(moved(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moved(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
  it('compares whatever order the keys are in', () => {
    expect(stable({ a: 1, b: { c: 2, d: 3 } })).toBe(stable({ b: { d: 3, c: 2 }, a: 1 }));
  });
});

describe('presets', () => {
  it('lays a preset over the design system and knows that it is chosen', () => {
    for (const { options } of Object.values(PRESETS)) {
      for (const { changes } of Object.values(options)) {
        const after = applyChanges(defaultDesignSystem, changes);
        expect(designSystemSchema.safeParse(after).success).toBe(true);
        expect(matches(after, changes)).toBe(true);
      }
    }
    expect(matches(defaultDesignSystem, PRESETS.shape.options.sharp!.changes)).toBe(false);
  });
});

describe('what is wrong', () => {
  it('names a value by its path, in words', () => {
    let system = setIn(defaultDesignSystem, 'shape.radius.card', 500);
    system = setIn(system, 'colors.brand', 'red');
    system = setIn(system, 'brand.footer', { lines: [], social: [{ label: 'X', url: '' }] });
    const problems = problemsOf(system);
    expect(problems.get('shape.radius.card')).toBe('Use a number from 0 to 48.');
    expect(problems.get('colors.brand')).toMatch(/six hex digits/);
    expect(problems.get('brand.footer.social.0.url')).toMatch(/https:/);
    expect(problemsOf(defaultDesignSystem).size).toBe(0);
  });
  it('asks for a picture and a name that are missing', () => {
    expect(problemsOf(setIn(defaultDesignSystem, 'brand.logo', { width: 100, alt: '' })).get('brand.logo.src')).toBe('Choose a picture.');
    expect(problemsOf(setIn(defaultDesignSystem, 'brand.name', '')).get('brand.name')).toBe('This cannot be empty.');
  });
  it('reads the paths a server’s refusal names', () => {
    expect(serverProblems('"designSystem.brand.name": Too small; "variants.0.style.type.h1.size": Too big: <=96')).toEqual([
      { path: 'brand.name', message: 'Too small' },
      { path: 'variants.0.style.type.h1.size', message: 'Too big: <=96' },
    ]);
    expect(serverProblems('Something went wrong.')).toEqual([]);
  });
});

describe('what is sent', () => {
  const rows = setIn(defaultDesignSystem, 'brand.footer', {
    lines: ['  1 High Street ', '', 'Leeds', ''],
    social: [{ label: 'Site', url: 'https://example.com' }, { label: 'New', url: '' }],
  });
  it('drops empty footer lines and an empty accent before saving', () => {
    const sent = cleaned(setIn(rows, 'brand.accent', ''));
    expect(sent.brand.footer!.lines).toEqual(['1 High Street', 'Leeds']);
    expect('accent' in sent.brand).toBe(false);
    expect(sent.brand.footer!.social).toHaveLength(2);
  });
  it('leaves unfinished rows out of the preview, but not out of what is saved', () => {
    const system = setIn(rows, 'brand.logos', [{ name: 'white', width: 100, alt: '' }]);
    const shown = previewable(system)!;
    expect(shown.brand.footer!.social.map((l) => l.label)).toEqual(['Site']);
    expect(shown.brand.logos).toEqual([]);
    expect(designSystemSchema.safeParse(shown).success).toBe(true);
    expect(previewable(setIn(system, 'colors.brand', 'red'))).toBeUndefined();
  });
  it('leaves an unfinished main logo out of the preview', () => {
    const shown = previewable(setIn(defaultDesignSystem, 'brand.logo', { width: 100, alt: '' }))!;
    expect('logo' in shown.brand).toBe(false);
  });
});

describe('names and fonts', () => {
  it('makes a name the schema takes, that is not in use', () => {
    expect(slugOf('White logo (dark)', [])).toBe('white-logo-dark');
    expect(slugOf('Café', ['cafe'])).toBe('cafe-2');
    expect(slugOf('2024', [])).toBe('n-2024');
    expect(slugOf('✨', [], 'style')).toBe('style');
    expect(slugOf('x'.repeat(80), ['x'.repeat(40)]).length).toBeLessThanOrEqual(40);
  });
  it('gives every font a fallback', () => {
    const fonts = ['Arial', 'Helvetica', 'Georgia', 'Inter', 'Courier New', 'Times New Roman', 'Verdana'] as const;
    for (const font of fonts) {
      const system = setIn(defaultDesignSystem, 'fonts.body', fontStackFor(font));
      expect(designSystemSchema.safeParse(system).success, font).toBe(true);
      expect(fontStackFor(font)[0]).toBe(font);
    }
    expect(fontStackFor('Georgia').at(-1)).toBe('serif');
    expect(fontStackFor('Courier New').at(-1)).toBe('monospace');
  });
});
