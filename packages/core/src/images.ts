// The pictures a design system names by reference, turned into the addresses they are
// served at. Only the places that hold a picture are looked at: typed words stay words.
import { DesignSystemError, type DesignSystem } from './design-system.ts';

/** The icons the app comes with, for social links: `icon:<name>`. */
export const ICONS = ['website', 'email', 'x', 'linkedin', 'youtube', 'instagram', 'facebook', 'github'] as const;

export interface ImageBases {
  /** What an uploaded image's id is added to. */
  asset: string;
  /** What a built-in icon's name is added to, with `.png` after it. */
  icon: string;
}

/** The id of the uploaded image a picture names, if it names one. */
export const assetId = (src: string): string | undefined => /^asset:(.+)$/i.exec(src)?.[1]!.toLowerCase();
const iconName = (src: string) => /^icon:(.+)$/i.exec(src)?.[1]!.toLowerCase();

export function resolveImage(src: string, bases: ImageBases): string {
  const asset = assetId(src);
  if (asset) return bases.asset + asset;
  const icon = iconName(src);
  return icon ? `${bases.icon}${icon}.png` : src;
}

/** Every place of a design system that holds a picture, changed by `change`. */
function eachPicture(design: DesignSystem, change: (src: string) => string): void {
  const { brand } = design;
  for (const picture of [brand.logo, ...(brand.logos ?? []), brand.backdrop, brand.divider]) {
    if (picture) picture.src = change(picture.src);
  }
  for (const link of brand.footer?.social ?? []) if (link.icon) link.icon = change(link.icon);
}

/** A copy of the design system with every picture as an address. */
export function resolveImages(design: DesignSystem, bases: ImageBases): DesignSystem {
  const out = structuredClone(design);
  eachPicture(out, (src) => resolveImage(src, bases));
  return out;
}

/**
 * The ids of the uploaded images a design system names. Refuses an icon that the app does
 * not have.
 */
export function assetsOfDesignSystem(design: DesignSystem): string[] {
  const found = new Set<string>();
  eachPicture(structuredClone(design), (src) => {
    const asset = assetId(src);
    const icon = iconName(src);
    if (asset) found.add(asset);
    if (icon && !(ICONS as readonly string[]).includes(icon)) {
      throw new DesignSystemError(`"icon:${icon}": the app has no icon of that name. It has: ${ICONS.join(', ')}.`);
    }
    return src;
  });
  return [...found];
}
