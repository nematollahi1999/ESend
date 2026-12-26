// Every colour of a design system from one or two that a person picks, so that setting up a
// brand does not mean choosing twenty-three.
import type { DesignSystem } from './design-system.ts';

type Colors = DesignSystem['colors'];

const HEX = /^#[0-9a-f]{6}$/i;
const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const written = (values: number[]) => `#${values.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
/** `amount` of the way from `from` to `to`. */
const mix = (from: string, to: string, amount: number) => {
  const target = channels(to);
  return written(channels(from).map((value, i) => value + (target[i]! - value) * amount));
};

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((value) => {
    const share = value / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** How far apart two colours are to read, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].toSorted((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

const WHITE = '#ffffff';
const DARK = '#111827';

/** `accent` is for the label at the top; without one the brand colour is used there too. */
export function paletteFrom(brand: string, accent = brand): Colors {
  if (!HEX.test(brand) || !HEX.test(accent)) throw new Error('A colour is six hex digits, such as #2bab89.');
  return {
    brand,
    // White where it can still be read, as most buttons have it.
    onBrand: contrast(brand, WHITE) >= 3 ? WHITE : contrast(brand, DARK) >= 3 ? DARK : '#000000',
    ink: DARK,
    copy: '#4b5563',
    muted: '#6b7280',
    surface: WHITE,
    page: mix('#f4f5f7', brand, 0.04),
    panel: mix('#f3f4f6', brand, 0.03),
    subtle: mix('#f9fafb', brand, 0.02),
    line: '#e5e7eb',
    rowLine: '#f1f2f4',
    headLine: '#f1f2f4',
    dashLine: '#d1d5db',
    cardEdge: mix(brand, WHITE, 0.8),
    tint: mix(brand, WHITE, 0.95),
    support: mix(brand, WHITE, 0.97),
    name: DARK,
    badge: accent,
    warning: '#b45309',
    danger: '#dc2626',
    dangerInk: '#991b1b',
    dangerSurface: '#fef2f2',
    dangerLine: '#fecaca',
  };
}
