// What the server asks of the email engine: the rules about designs, design systems and
// saved sections, and drawing them. It keeps nothing: each question carries all that its
// answer needs. Where an answer lists `images`, the server checks that they are the
// workspace's own.
import { assetsOfNode, canPlace, parseDesign, upgradeDesign, variantProblems, type Node } from '@mail/blocks/design/model';
import { newTemplate, object, parsed, Refused, renderDraft, starterList, subjectOf } from '@mail/builder/operations';
import {
  assetsOfDesignSystem,
  changeDesignSystem,
  compile,
  defaultDesignSystem,
  DesignSystemError,
  ExportError,
  exportFilled,
  exportTemplate,
  fill,
  FillError,
  jsonSchema,
  nextVersion,
  type Compiled,
  type Fields,
  type Fillable,
  resolveVariants,
  variantsSchema,
  type DesignSystem,
  type ImageBases,
} from '@mail/core';
import { drawWith } from './draw.ts';

type Question = Record<string, unknown>;

/** The plain design system, with the workspace's name as its brand. */
const plain = (name: unknown) => changeDesignSystem(defaultDesignSystem, { brand: { name: String(name) } });

/**
 * What is stored is laid over the plain design system, so that a value added to the format
 * later does not break what was saved before.
 */
const complete = (workspaceName: unknown, stored: unknown) => changeDesignSystem(plain(workspaceName), stored);

/** The saved styles, checked against the design system and the blocks. */
function styles(designSystem: DesignSystem, saved: unknown) {
  if (!Array.isArray(saved)) throw new Refused(400, '"variants" must be a list.');
  const variants = resolveVariants(designSystem, saved);
  const problems = variantProblems(variants);
  if (problems.length) throw new Refused(400, problems.join(' '));
  return variants;
}

/** A checked design, and what the server keeps beside it. */
function kept(design: unknown) {
  const checked = parsed(design);
  return { design: checked, title: checked.title, subject: subjectOf(checked), images: assetsOfNode(checked.root) };
}

/** Where a block stands in an email, so that it can be read as a part of one. */
function around(node: Node): { root: Node; parent: string } {
  if (node.block === 'Header' || node.block === 'Section' || node.block === 'Footer') {
    return { root: { block: 'Container', children: [] }, parent: '' };
  }
  return { root: { block: 'Container', children: [{ block: 'Section', children: [] }] }, parent: '0' };
}

/** A saved section: blocks that have a place in an email, with their fields and samples. */
function section({ node, fields, sample }: Question) {
  const given = object(node, 'node') as unknown as Node;
  const { root, parent } = around(given);
  const slot = parent ? root.children![0]! : root;
  slot.children = [given];
  let checked;
  try {
    checked = parseDesign({ version: '1.0.0', title: '', subject: [], preview: [], fields, root });
  } catch (problem) {
    throw new Refused(400, (problem as Error).message);
  }
  const whole = checked.root.children![0]!;
  const read = parent ? whole.children![0]! : whole;
  // Only now is it known to be blocks, which is what placing them looks through.
  if (!canPlace(root, parent, read)) {
    throw new Refused(400, 'These blocks cannot be put into an email by themselves.');
  }
  return { node: read, fields: checked.fields, sample: object(sample, 'sample'), images: assetsOfNode(read) };
}

export const questions: Record<string, (question: Question) => unknown> = {
  '/design-system': ({ name, designSystem }) => ({ designSystem: complete(name, designSystem) }),
  '/design-system/check': ({ workspaceName, designSystem, variants }) => {
    const system = complete(workspaceName, object(designSystem, 'designSystem'));
    styles(system, variants);
    return { designSystem: system, variants: variantsSchema.parse(variants), images: assetsOfDesignSystem(system) };
  },
  '/section': section,
  // A workspace has nowhere to keep starting points of its own yet.
  '/starters': () => ({ starters: starterList({}) }),
  '/new': (question) => {
    const made = newTemplate({}, question);
    return { name: made.name, sample: made.sample, ...kept(made.design) };
  },
  '/open': ({ design }) => ({ design: upgradeDesign(design) }),
  '/check': ({ design, sample }) => {
    const answer = kept(design);
    object(sample, 'sample');
    return answer;
  },
  '/render': async ({ designSystem, variants, workspaceName, imageBases, ...draft }) => {
    const system = complete(workspaceName, designSystem);
    const saved = styles(system, variants);
    const drawn = await renderDraft({ draw: drawWith(saved, imageBases as ImageBases), designSystem: system, variants: saved }, draft);
    return { ...drawn, images: shown(system, draft.design) };
  },
  // The email as it would be sent: no editor's marks, and nothing of it left unfilled.
  '/email': async (question) => {
    const { compiled, system, data } = await finished(question);
    const email = filled(compiled, data);
    return { subject: email.subject, html: email.html, text: email.text, images: shown(system, question.design) };
  },
  // A version to keep: the email with its tokens, what fills it, and what it was made with.
  '/publish': async (question) => {
    const { compiled, system, checked } = await finished(question);
    const { html, text, subject, preview, schema } = compiled;
    // It is read whole, and sent back here, each time an app asks for the email.
    if (JSON.stringify({ html, text, subject, preview, schema }).length > MOST_PUBLISHED) {
      throw new Refused(400, 'This email is too large to publish.');
    }
    const previous = question.previous as Parameters<typeof nextVersion>[0] | null;
    return {
      ...nextVersion(previous ?? undefined, schema),
      title: checked.title,
      schema,
      jsonSchema: jsonSchema(schema),
      html,
      text,
      subject,
      preview,
      designSystem: system,
      images: shown(system, question.design),
    };
  },
  // The number of a version whose content was published before.
  '/next-version': ({ previous, schema }) => nextVersion(previous as Parameters<typeof nextVersion>[0], schema as Fields),
  // What an app asks for: tokens replaced by its data. Nothing is compiled.
  '/fill': ({ compiled, data }) => {
    try {
      const { subject, preview, html, text } = fill(compiled as Fillable, data);
      return { subject, preview, html, text };
    } catch (problem) {
      // Each names a field and what is wrong with it, never its value.
      if (problem instanceof FillError) return { issues: problem.issues };
      throw problem;
    }
  },
  // A published version as files: in a template language, or filled with its sample data.
  '/export': ({ name, version, compiled, sample, target }) => {
    if (target !== 'handlebars' && target !== 'liquid' && target !== 'html') {
      throw new Refused(400, 'Choose handlebars, liquid or html.');
    }
    const whole: Compiled = { ...(compiled as Fillable), name: String(name), version: String(version), diagnostics: [] };
    try {
      const made = target === 'html' ? exportFilled(whole, sample) : exportTemplate(whole, { language: target });
      return {
        files: { 'email.html': made.html, 'email.txt': `${made.text}\n`, 'subject.txt': made.subject, 'preview.txt': made.preview },
        notes: 'warnings' in made ? (made.warnings as string[]) : [],
      };
    } catch (problem) {
      // Both name fields only, never the data.
      if (problem instanceof ExportError || problem instanceof FillError) throw new Refused(400, problem.message);
      throw problem;
    }
  },
};

/** The most characters of a published email, its plain text and its fields together. */
const MOST_PUBLISHED = 1_000_000;

/** A design compiled as it would be sent. One with anything wrong in it is refused. */
async function finished({ designSystem, variants, workspaceName, imageBases, name, design, sample }: Question) {
  const system = complete(workspaceName, designSystem);
  const saved = styles(system, variants);
  const data = object(sample, 'sample');
  const checked = parsed(design);
  const template = await drawWith(saved, imageBases as ImageBases, { marks: false })(String(name), checked, data);
  const compiled = await compile(template, system);
  const broken = compiled.diagnostics.find((d) => d.severity === 'error');
  if (broken) throw new Refused(400, broken.message);
  return { compiled, system, checked, data };
}

function filled(compiled: Fillable, data: unknown) {
  try {
    return fill(compiled, data);
  } catch (problem) {
    // The message names fields, never their values.
    throw new Refused(400, (problem as Error).message);
  }
}

/** The uploaded pictures that drawing this shows. */
function shown(system: DesignSystem, design: unknown) {
  return [...new Set([...assetsOfDesignSystem(system), ...assetsOfNode(parsed(design).root)])];
}

/** The server keeps no files, so what is wrong with a design is said without naming one. */
export const refusal = (problem: Refused | DesignSystemError) =>
  problem.message.replace(/^design\.json: /, '').slice(0, 1000);
export { DesignSystemError, Refused };
