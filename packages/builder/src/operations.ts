// What the builder's server does with a design, wherever the designs are kept. The command
// line keeps them in folders and the web app in a database. Nothing here draws Svelte: the
// caller says how a design becomes a template.
import { checkDesign, parseDesign, STARTERS, type Design, type StarterName } from '@mail/blocks/design/model';
import { compile, fill, type DesignSystem, type LoadedTemplate, type Variant } from '@mail/core';

/** A request that cannot be done, with a message that is written to be shown. */
export class Refused extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const TEMPLATE_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const BODY_LIMIT = 1_000_000;

export function parsed(design: unknown): Design {
  try {
    return parseDesign(design);
  } catch (problem) {
    throw new Refused(400, (problem as Error).message);
  }
}

export function object(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Refused(400, `"${name}" must be an object.`);
  return value as Record<string, unknown>;
}

export interface Starter {
  label: string;
  about?: string;
  design: object;
  sample: Record<string, unknown>;
}
type Starters = Record<string, Starter>;

/** A blank email first, then the workspace's own starting points, then the rest. */
export function startersOf(own: Starters): Starters {
  const { blank, ...rest } = STARTERS as Record<StarterName, Starter>;
  return { blank, ...rest, ...own };
}
export function starterList(own: Starters) {
  const all = startersOf(own);
  const ids = [...new Set(['blank', ...Object.keys(own), ...Object.keys(STARTERS)])];
  return ids.map((id) => ({ id, ...all[id]! }));
}

/** Checks what "New template" sends, and returns what to save. */
export function newTemplate(own: Starters, { name, starter }: Record<string, unknown>) {
  if (typeof name !== 'string' || !TEMPLATE_NAME.test(name)) {
    throw new Refused(400, 'Use lower-case letters, digits and hyphens for the name, such as order-shipped.');
  }
  const starters = startersOf(own);
  if (typeof starter !== 'string' || !Object.hasOwn(starters, starter)) throw new Refused(400, 'Choose a starting point.');
  const { design, sample } = starters[starter]!;
  return { name, design: parsed(design), sample };
}

export const taken = (name: string) => new Refused(409, `A template called ${name} already exists.`);

/** The subject as the dashboard shows it, with field names where data will go. */
export const subjectOf = (design: Design) => design.subject.map((piece) => ('text' in piece ? piece.text : `{${piece.field}}`)).join('');

export interface Drawing {
  /** The design as a template, with a comment around each block for the editor. */
  draw: (name: string, design: Design, sample: unknown) => LoadedTemplate | Promise<LoadedTemplate>;
  designSystem: DesignSystem;
  variants: Variant[];
}

/** What the editor shows of a design that may not be finished. */
export async function renderDraft({ draw, designSystem, variants }: Drawing, { name, design, sample }: Record<string, unknown>) {
  const data = object(sample, 'sample');
  const checked = parsed(design);
  const compiled = await compile(await draw(String(name), checked, data), designSystem);
  const problems = checkDesign(checked, variants, { social: designSystem.brand.footer?.social.length ?? 0 });
  let email: { html: string; text: string; subject: string; preview: string } = compiled;
  try {
    email = fill(compiled, data);
  } catch (problem) {
    // The tokens stay visible. The message names fields, never their values.
    problems.push({ path: '', message: (problem as Error).message });
  }
  return {
    html: email.html,
    text: email.text,
    subject: email.subject,
    preview: email.preview,
    size: Buffer.byteLength(email.html.replace(/<!--\/?edit:[^>]*-->/g, ''), 'utf8'),
    problems,
    diagnostics: compiled.diagnostics.filter((d) => d.code !== 'design'),
  };
}
