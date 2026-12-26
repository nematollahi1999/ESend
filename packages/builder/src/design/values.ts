// Reading, changing and checking a design system that is being edited. It may be
// unfinished for a while, such as a social link with no address yet, so nothing here
// needs it to be valid.
import { designSystemSchema, type DesignSystem, type DesignSystemChanges, type FontName } from '@mail/core/design-system';
import { designValues } from './paths.ts';

const isGroup = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The value at a path such as `brand.logos.0.src`. */
export function getIn(value: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((found, key) => (found as Record<string, unknown> | undefined)?.[key], value);
}

/** A copy with one value changed. Given undefined, the key is removed. */
export function setIn<T>(value: T, path: string, next: unknown): T {
  const [key, ...rest] = path.split('.') as [string, ...string[]];
  const copy = (Array.isArray(value) ? [...value] : { ...(value as object) }) as Record<string, unknown>;
  if (rest.length) {
    if (next === undefined && copy[key] === undefined) return value;
    copy[key] = setIn(copy[key] ?? (/^\d+$/.test(rest[0]!) ? [] : {}), rest.join('.'), next);
  } else if (next === undefined) delete copy[key];
  else copy[key] = next;
  return copy as T;
}

/** The list with one entry moved up or down. */
export function moved<T>(list: T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (to < 0 || to >= list.length) return list;
  const copy = [...list];
  [copy[index], copy[to]] = [copy[to]!, copy[index]!];
  return copy;
}

/** JSON with its keys in one order, to tell whether anything has changed. */
export const stable = (value: unknown): string =>
  JSON.stringify(value, (_, item: unknown) =>
    isGroup(item) ? Object.fromEntries(Object.entries(item).toSorted(([a], [b]) => (a < b ? -1 : 1))) : item,
  );

/** Every value a set of changes gives, with its path. A list is one value, and so is a shadow. */
function leaves(changes: object, at = ''): [string, unknown][] {
  return Object.entries(changes).flatMap(([key, value]) =>
    isGroup(value) && key !== 'shadow' ? leaves(value, `${at}${key}.`) : [[`${at}${key}`, value]],
  );
}

export const applyChanges = (system: DesignSystem, changes: DesignSystemChanges): DesignSystem =>
  leaves(changes).reduce((made, [path, value]) => setIn(made, path, value), system);

/** Whether the design system has every value of these changes. */
export const matches = (system: DesignSystem, changes: DesignSystemChanges) =>
  leaves(changes).every(([path, value]) => stable(getIn(system, path)) === stable(value));

interface Issue {
  code: string;
  message: string;
  origin?: string;
  minimum?: number | bigint;
  maximum?: number | bigint;
}

/** What is wrong with one value, in words for somebody who does not write code. */
function explain(issue: Issue, path: string, value: unknown): string {
  if (value === undefined) return /\.(src|icon)$/.test(path) ? 'Choose a picture.' : 'This is needed.';
  if (path.endsWith('.line')) return 'Use a number from 1 to 2.5, or pixels such as 40px.';
  if (issue.code === 'too_small' || issue.code === 'too_big') {
    const low = issue.code === 'too_small';
    if (issue.origin === 'string') return low ? 'This cannot be empty.' : `Use at most ${issue.maximum} characters.`;
    if (issue.origin === 'array') return low ? 'Add at least one.' : `There can be at most ${issue.maximum}.`;
    const info = designValues().find((field) => field.path === path);
    if (info?.min !== undefined) return `Use a number from ${info.min} to ${info.max}.`;
    return low ? `Use at least ${issue.minimum}.` : `Use at most ${issue.maximum}.`;
  }
  if (issue.code === 'invalid_type') return 'Use a whole number.';
  return issue.message;
}

/** What is wrong, by the path of the value. Empty when the design system can be saved. */
export function problemsOf(system: unknown): Map<string, string> {
  const found = new Map<string, string>();
  const parsed = designSystemSchema.safeParse(system);
  if (parsed.success) return found;
  for (const issue of parsed.error.issues) {
    const path = issue.path.join('.');
    if (!found.has(path)) found.set(path, explain(issue as Issue, path, getIn(system, path)));
  }
  return found;
}

/** The values a server's refusal names, as `"designSystem.brand.name": …; …`. */
export function serverProblems(message: string): { path: string; message: string }[] {
  const found = [...message.matchAll(/"((?:designSystem|variants)(?:\.[\w-]+)*)": /g)];
  return found.map((match, i) => ({
    path: match[1]!.replace(/^designSystem\.?/, ''),
    message: message.slice(match.index + match[0].length, found[i + 1]?.index).replace(/;\s*$/, ''),
  }));
}

/** The design system as it is saved: without what was left empty on the way. */
export function cleaned(system: DesignSystem): DesignSystem {
  const copy = structuredClone(system);
  const { brand } = copy;
  if (!brand.accent) delete brand.accent;
  if (!brand.homeUrl) delete brand.homeUrl;
  if (brand.footer) brand.footer.lines = brand.footer.lines.map((line) => line.trim()).filter(Boolean);
  return copy;
}

/** What can be drawn of it: unfinished rows are left out. Undefined if the rest is wrong. */
export function previewable(system: DesignSystem): DesignSystem | undefined {
  const copy = cleaned(system);
  const wrong = [...problemsOf(copy).keys()];
  const fine = (at: string) => !wrong.some((path) => path === at || path.startsWith(`${at}.`));
  const { brand } = copy;
  for (const key of ['logo', 'backdrop', 'divider', 'homeUrl'] as const) if (!fine(`brand.${key}`)) delete brand[key];
  if (brand.logos) brand.logos = brand.logos.filter((_, i) => fine(`brand.logos.${i}`));
  if (brand.footer) brand.footer.social = brand.footer.social.filter((_, i) => fine(`brand.footer.social.${i}`));
  return problemsOf(copy).size ? undefined : copy;
}

/** A name the schema takes for a logo or a style, made from what a person typed. */
export function slugOf(label: string, taken: string[], fallback = 'logo'): string {
  let base = label
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (!base) base = fallback;
  else if (!/^[a-z]/.test(base)) base = `n-${base}`;
  base = base.slice(0, 40).replace(/-$/, '');
  let name = base;
  for (let i = 2; taken.includes(name); i++) name = `${base.slice(0, 39 - String(i).length)}-${i}`;
  return name;
}

/** A font with what to use where an email client does not have it. */
export function fontStackFor(font: FontName): FontName[] {
  if (font === 'Courier New') return [font, 'monospace'];
  if (font === 'Georgia') return [font, 'Times New Roman', 'serif'];
  if (font === 'Times New Roman') return [font, 'Georgia', 'serif'];
  if (font === 'Arial') return ['Arial', 'Helvetica', 'sans-serif'];
  if (font === 'Helvetica') return ['Helvetica', 'Arial', 'sans-serif'];
  return [font, 'Arial', 'sans-serif'];
}
