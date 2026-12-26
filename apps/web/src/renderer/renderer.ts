// What the server asks of the email engine: the rules about designs, and drawing them. It
// keeps nothing: each question carries all that its answer needs.
import { upgradeDesign } from '@mail/blocks/design/model';
import { newTemplate, object, parsed, Refused, renderDraft, starterList, subjectOf } from '@mail/builder/operations';
import { changeDesignSystem, defaultDesignSystem } from '@mail/core';
import { drawWith } from './draw.ts';

type Question = Record<string, unknown>;

/** The plain design system, with the workspace's name as its brand. */
const plain = (name: unknown) => changeDesignSystem(defaultDesignSystem, { brand: { name: String(name) } });

/** A checked design, and what the server keeps beside it. */
function kept(design: unknown) {
  const checked = parsed(design);
  return { design: checked, title: checked.title, subject: subjectOf(checked) };
}

export const questions: Record<string, (question: Question) => unknown> = {
  '/design-system': ({ name }) => ({ designSystem: plain(name) }),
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
  // What is stored is laid over the plain design system, so that a value added to the
  // format later does not break what was saved before.
  '/render': ({ designSystem, workspaceName, ...draft }) =>
    renderDraft({ draw: drawWith([]), designSystem: changeDesignSystem(plain(workspaceName), designSystem), variants: [] }, draft),
};

/** The server keeps no files, so what is wrong with a design is said without naming one. */
export const refusal = (problem: Refused) => problem.message.replace(/^design\.json: /, '');
export { Refused };
