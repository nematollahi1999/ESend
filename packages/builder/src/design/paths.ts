// Where a value of the design system is edited, and what it is called there.
import { designFields, type DesignFieldInfo } from '@mail/core/design-fields';

let fields: DesignFieldInfo[] | undefined;
/** Every value of a design system outside the brand. Read from the schema once. */
export const designValues = () => (fields ??= designFields());

const BRAND: Record<string, string> = {
  'brand.name': 'Brand name',
  'brand.accent': 'End of the name in the brand colour',
  'brand.homeUrl': 'Home address',
  'brand.footer.lines': 'Footer lines',
  'brand.lockup': 'Logo and name',
};
const BAND: Record<string, string> = { from: 'first colour', to: 'second colour', words: 'words' };
const PARTS: Record<string, string> = { src: 'picture', width: 'width', height: 'height', offsetY: 'position', alt: 'words', url: 'address', label: 'name', icon: 'picture' };

export function describePath(path: string, variants: { label: string }[], logos: string[] = []): string {
  const style = /^variants\.(\d+)(?:\.style\.(.+))?/.exec(path);
  if (style) {
    const name = `Style ${variants[Number(style[1])]?.label ?? Number(style[1]) + 1}`;
    const field = style[2] && designValues().find((info) => info.path === style[2] || style[2]!.startsWith(`${info.path}.`));
    return field ? `${name}: ${field.label}` : name;
  }
  const link = /^brand\.footer\.social\.(\d+)\.(\w+)/.exec(path);
  if (link) return `Social link ${Number(link[1]) + 1}: ${PARTS[link[2]!] ?? link[2]}`;
  const band = /^brand\.banner\.(\w+)/.exec(path);
  if (band) return `Header band: ${BAND[band[1]!] ?? band[1]}`;
  const logo = /^brand\.(logo|backdrop|divider)\.(\w+)/.exec(path);
  if (logo) {
    const name = { logo: 'Main logo', backdrop: 'Picture behind the header', divider: 'Line picture' }[logo[1] as 'logo'];
    return `${name}: ${PARTS[logo[2]!] ?? logo[2]}`;
  }
  const other = /^brand\.logos\.(\d+)\.(\w+)/.exec(path);
  if (other) return `Logo ${logos[Number(other[1])] ?? Number(other[1]) + 1}: ${PARTS[other[2]!] ?? other[2]}`;
  if (path.startsWith('brand.footer.lines')) return 'Footer lines';
  const info = designValues().find((field) => path === field.path || path.startsWith(`${field.path}.`));
  return info ? `${info.section}: ${info.label}` : (BRAND[path] ?? path);
}

/** The section of the design system page and the step of the wizard that hold a value. */
export function partOf(path: string): { section: string; step: string } {
  const at = (section: string, step: string) => ({ section, step });
  if (path.startsWith('variants')) return at('styles', 'review');
  if (path.startsWith('brand.footer')) return at('footer', 'footer');
  if (path === 'brand.name' || path === 'brand.homeUrl') return at('brand', 'footer');
  if (path.startsWith('brand')) return at('brand', 'logos');
  if (path.startsWith('components.social') || path.startsWith('components.footer')) return at('components', 'footer');
  if (path.startsWith('colors')) return at('colors', 'colours');
  if (path.startsWith('fonts')) return at('fonts', 'fonts');
  if (path.startsWith('spacing')) return at('spacing', 'shape');
  if (path.startsWith('shape')) return at('shape', 'shape');
  return at(path.startsWith('type') ? 'type' : 'components', 'review');
}
