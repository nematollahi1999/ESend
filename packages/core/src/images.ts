// The pictures a design system names by reference, turned into the addresses they are
// served at. Only the places that hold a picture are looked at: typed words stay words.
import type { DesignSystem } from './design-system.ts';

/** The icons the app comes with, for social links: `icon:<name>`. */
export const ICONS = ['website', 'email', 'x', 'linkedin', 'youtube', 'instagram', 'facebook', 'github'] as const;

export interface ImageBases {
  /** What an uploaded image's id is added to. */
  asset: string;
  /** What a built-in icon's name is added to, with `.png` after it. */
  icon: string;
}

export function resolveImage(src: string, bases: ImageBases): string {
  if (src.startsWith('asset:')) return bases.asset + src.slice('asset:'.length).toLowerCase();
  if (src.startsWith('icon:')) return `${bases.icon}${src.slice('icon:'.length)}.png`;
  return src;
}

/** A copy of the design system with every picture as an address. */
export function resolveImages(design: DesignSystem, bases: ImageBases): DesignSystem {
  const out = structuredClone(design);
  const { brand } = out;
  for (const picture of [brand.logo, ...(brand.logos ?? []), brand.backdrop, brand.divider]) {
    if (picture) picture.src = resolveImage(picture.src, bases);
  }
  for (const link of brand.footer?.social ?? []) if (link.icon) link.icon = resolveImage(link.icon, bases);
  return out;
}
