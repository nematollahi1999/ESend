// A workspace's design system while it is being edited, shared by the wizard and the
// design system page. Every change makes a new object.
import type { DesignSystem, DesignSystemChanges } from '@mail/core/design-system';
import type { ImageBases } from '@mail/core/images';
import { variantsSchema, type SavedStyle } from '@mail/core/variants';
import { api, ApiError, scoped } from '../api.ts';
import type { DesignSystemAnswer, DesignSystemSave } from '../design-api.ts';
import { applyChanges, cleaned, problemsOf, serverProblems, setIn, stable } from './values.ts';

export class Draft {
  readonly workspace: string;
  name = $state('');
  system = $state.raw() as DesignSystem;
  variants = $state.raw<SavedStyle[]>([]);
  imageBases = $state.raw<ImageBases>({ asset: '', icon: '' });
  saving = $state(false);
  saveError = $state('');
  /** Somebody else saved while this one was being edited. */
  conflict = $state(false);
  /** A value to take the person to. Without a path, a save has just failed. */
  wanted = $state.raw<{ path?: string }>();
  #revision = '';
  #saved = $state('');
  /** What the server named as wrong, until that value is changed. */
  #refused = $state.raw<{ path: string; message: string; value: string }[]>([]);

  dirty = $derived.by(() => this.#now() !== this.#saved);

  /** What stops a save, by the path of the value. Variants are under `variants.<i>`. */
  problems = $derived.by(() => {
    const found = problemsOf(cleaned(this.system));
    const styles = variantsSchema.safeParse(this.variants);
    if (!styles.success) for (const issue of styles.error.issues) found.set(['variants', ...issue.path].join('.'), issue.message);
    // What a style changes is checked as the design system it makes.
    const system = problemsOf(this.system);
    this.variants.forEach((variant, i) => {
      for (const [path, message] of problemsOf(applyChanges(this.system, variant.style ?? {}))) {
        if (!system.has(path)) found.set(`variants.${i}.style.${path}`, message);
      }
    });
    for (const { path, message, value } of this.#refused) if (!found.has(path) && this.#at(path) === value) found.set(path, message);
    return found;
  });

  private constructor(workspace: string, answer: DesignSystemAnswer) {
    this.workspace = workspace;
    this.#take(answer);
  }

  static async load(workspace: string) {
    return new Draft(workspace, await api<DesignSystemAnswer>('GET', scoped('/api/design-system', workspace)));
  }

  address(path: string) {
    return scoped(path, this.workspace);
  }

  #now() {
    return stable([this.system, this.variants]);
  }

  #at(path: string) {
    const root = path.startsWith('variants') ? { variants: this.variants } : this.system;
    return stable(path.split('.').reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], root) ?? null);
  }

  #take({ name, designSystem, variants, revision, imageBases }: DesignSystemAnswer) {
    this.name = name;
    this.system = designSystem;
    this.variants = variants;
    this.imageBases = imageBases;
    this.#revision = revision;
    this.#saved = this.#now();
    this.#refused = [];
    this.saveError = '';
    this.conflict = false;
  }

  /** Notes the values a server's refusal names, to show it beside them. */
  refuse(message: string) {
    this.#refused = serverProblems(message).map((found) => ({ ...found, value: this.#at(found.path) }));
  }

  /** Changes one value, or removes it when given undefined. */
  set(path: string, value: unknown) {
    this.system = setIn(this.system, path, value);
  }

  apply(changes: DesignSystemChanges) {
    this.system = applyChanges(this.system, changes);
  }

  /** Throws away what was not saved and takes what is stored now. */
  async reload() {
    this.#take(await api<DesignSystemAnswer>('GET', this.address('/api/design-system')));
  }

  /** After a conflict: saves this one over what somebody else saved. */
  async overwrite() {
    const { revision } = await api<DesignSystemAnswer>('GET', this.address('/api/design-system'));
    this.#revision = revision;
    this.conflict = false;
    return this.save();
  }

  async save(): Promise<boolean> {
    if (this.saving) return false;
    if (!this.dirty) return true;
    this.saveError = '';
    this.conflict = false;
    this.#refused = [];
    if (this.problems.size) {
      this.saveError = 'Some values need attention first.';
      this.wanted = {};
      return false;
    }
    this.saving = true;
    const body: DesignSystemSave = { designSystem: cleaned(this.system), variants: this.variants, revision: this.#revision };
    const before = this.#now();
    try {
      const { revision } = await api<{ revision: string }>('PUT', this.address('/api/design-system'), body);
      this.#revision = revision;
      // What was typed while the request was on its way is still unsaved.
      if (this.#now() === before) {
        this.system = body.designSystem;
        this.#saved = this.#now();
      } else this.#saved = stable([body.designSystem, body.variants]);
      return true;
    } catch (problem) {
      const { message } = problem as Error;
      if (problem instanceof ApiError && problem.status === 409) this.conflict = true;
      else {
        this.refuse(message);
        this.saveError = this.#refused.length ? 'The server did not accept some values.' : message;
      }
      this.wanted = {};
      return false;
    } finally {
      this.saving = false;
    }
  }
}
