// The template being edited. Every change makes a new design, which is what undo keeps.
import {
  addBlock,
  canPlace,
  capitalise,
  duplicate,
  fieldsInUse,
  insertAt,
  moveNode,
  newNode,
  nodeAt,
  remove,
  setLayout,
  shift,
  withMergeField,
  type BlockName,
  type Branch,
  type Design,
  type DesignField,
  type Node,
  type Problem,
  type Props,
  type RowLayout,
  type TableColumn,
  type Spot,
} from '@mail/blocks/design/model';
import type { MergeField, MergeGroup } from '@mail/core/workspace';
import { api, scoped } from './api.ts';
import { dropSpot, type Where } from './drop.ts';
import { setAt, type Sample } from './sample.ts';

export interface Rendered {
  html: string;
  subject: string;
  preview: string;
  size: number;
  /** Which blocks this preview was made from. */
  shape?: string;
  problems: Problem[];
  diagnostics: { severity: 'error' | 'warning'; message: string }[];
}

interface Snapshot {
  design: Design;
  sample: Sample;
  selected: string;
}

/** Which blocks sit where. Paths into two emails mean the same only if these match. */
const shapeOf = (node: Node): string =>
  `${node.block}(${(node.children ?? []).map(shapeOf).join()}|${(node.otherwise ?? []).map(shapeOf).join()})`;

export type Dragged = { block: BlockName } | { path: string };
export type Tab = 'block' | 'email' | 'data';

export class Editor {
  readonly workspace: string;
  readonly name: string;
  design = $state.raw() as Design;
  sample = $state.raw<Sample>({});
  selected = $state('');
  /** Which part of a selected condition new blocks go into. */
  branch = $state<Branch>('children');
  /** The panel on the right. */
  tab = $state<Tab>('email');
  past = $state.raw<Snapshot[]>([]);
  future = $state.raw<Snapshot[]>([]);
  rendered = $state.raw<Rendered>();
  /** Why the last preview could not be made. The one before it stays on screen. */
  renderError = $state('');
  saveError = $state('');
  saving = $state(false);
  dragged = $state.raw<Dragged>();
  /** What the workspace's app can send. */
  readonly mergeFields: MergeGroup[];
  /** The text box a merge field goes into: the last one that had the cursor. */
  target = $state.raw<{ insert(field: string): void }>();
  /** What became of the last merge field that did not simply land in a text. */
  note = $state('');
  #saved = $state('');
  #lastGroup = '';
  #lastTime = 0;
  #asked = 0;

  dirty = $derived.by(() => this.#snapshot() !== this.#saved);
  used = $derived.by(() => new Set(fieldsInUse(this.design)));
  node = $derived.by(() => (this.selected ? nodeAt(this.design.root, this.selected) : undefined));
  /** False for the moment in which the preview still shows the blocks as they were. */
  previewIsCurrent = $derived.by(() => !!this.rendered && this.rendered.shape === shapeOf(this.design.root));

  constructor(workspace: string, name: string, design: Design, sample: Sample, mergeFields: MergeGroup[] = []) {
    this.mergeFields = mergeFields;
    this.workspace = workspace;
    this.name = name;
    this.design = design;
    this.sample = sample;
    this.#saved = this.#snapshot();
  }

  static async open(workspace: string, name: string) {
    interface Opened {
      design: Design;
      sample: Sample;
      mergeFields: MergeGroup[];
    }
    const { design, sample, mergeFields } = await api<Opened>('GET', scoped(`/api/designs/${name}`, workspace));
    return new Editor(workspace, name, design, sample, mergeFields);
  }

  /** An address of the server's, for the workspace of this template. */
  address(path: string) {
    return scoped(path, this.workspace);
  }

  #snapshot() {
    return JSON.stringify([this.design, this.sample]);
  }

  #current(): Snapshot {
    return { design: this.design, sample: this.sample, selected: this.selected };
  }

  #restore({ design, sample, selected }: Snapshot) {
    this.design = design;
    this.sample = sample;
    const next = nodeAt(design.root, selected) ? selected : '';
    if (next !== this.selected) this.branch = 'children';
    this.selected = next;
  }

  /** A click on a block, wherever it is, shows that block's settings. */
  select(path: string, branch: Branch = 'children') {
    this.selected = path;
    this.branch = branch;
    this.tab = 'block';
  }

  /** Changes that share a `group` and follow each other quickly, such as typing, undo together. */
  change(next: { design?: Design; sample?: Sample; selected?: string }, group = '') {
    const now = Date.now();
    if (!group || group !== this.#lastGroup || now - this.#lastTime > 1000) {
      this.past = [...this.past.slice(-99), this.#current()];
    }
    this.#lastGroup = group;
    this.#lastTime = now;
    this.future = [];
    this.#restore({ ...this.#current(), ...next });
  }

  undo() {
    const previous = this.past.at(-1);
    if (!previous) return;
    this.future = [...this.future, this.#current()];
    this.past = this.past.slice(0, -1);
    this.#lastGroup = '';
    this.#restore(previous);
  }

  redo() {
    const next = this.future.at(-1);
    if (!next) return;
    this.past = [...this.past, this.#current()];
    this.future = this.future.slice(0, -1);
    this.#lastGroup = '';
    this.#restore(next);
  }

  #tree(root: Node, selected = this.selected, group = '') {
    this.change({ design: { ...this.design, root }, selected }, group);
  }

  add(block: BlockName) {
    const { root, path } = addBlock(this.design.root, this.selected, block, this.design.fields, this.branch);
    this.#tree(root, path);
    this.select(path);
  }

  /** Changes some of a block's settings. A setting given as undefined is removed. */
  setProps(path: string, changes: Partial<Record<keyof Props, unknown>>, group = '') {
    const root = structuredClone(this.design.root);
    const node = nodeAt(root, path)!;
    const entries = Object.entries({ ...node.props, ...changes }).filter(([, value]) => value !== undefined);
    node.props = Object.fromEntries(entries) as Props;
    this.#tree(root, this.selected, group && `${path} ${group}`);
  }

  /**
   * Adds the data field that a block cannot do without and has the block use it, as one
   * step to undo. `base` is numbered if a field of that name exists.
   */
  addFieldFor(path: string, base: string, field: (name: string) => { field: DesignField; example: unknown; props: Props }) {
    const taken = (name: string) => this.design.fields.some((f) => f.name === name || f.name.startsWith(`${name}.`));
    let name = base;
    for (let i = 2; taken(name); i++) name = `${base}_${i}`;
    const added = field(name);
    const root = structuredClone(this.design.root);
    const node = nodeAt(root, path)!;
    node.props = { ...node.props, ...added.props };
    this.change({
      design: { ...this.design, fields: [...this.design.fields, added.field], root },
      sample: setAt(this.sample, name, added.example),
    });
  }

  /** Everything `run` changes is one step to undo. */
  together(run: () => void) {
    const before = this.#current();
    const past = this.past;
    // Its own step, not the end of whatever was just typed.
    this.#lastGroup = '';
    run();
    if (this.past !== past) this.past = [...past.slice(-99), before];
    this.#lastGroup = '';
  }

  /** The merge fields of these kinds that the template does not have yet. */
  offered(...types: DesignField['type'][]): MergeGroup[] {
    const taken = new Set(this.design.fields.map((f) => f.name));
    return this.mergeFields
      .map(({ name, fields }) => ({ name, fields: fields.filter((f) => types.includes(f.type) && !taken.has(f.name)) }))
      .filter((group) => group.fields.length);
  }

  mergeField(name: string): MergeField | undefined {
    return this.mergeFields.flatMap((group) => group.fields).find((f) => f.name === name);
  }

  /** Puts a merge field among the data fields. False, and why, if its name is taken. */
  declare(merge: MergeField): boolean {
    const result = withMergeField(this.design.fields, merge);
    if ('error' in result) {
      this.note = result.error;
      return false;
    }
    this.note = '';
    if (result.fields !== this.design.fields) {
      this.change({ design: { ...this.design, fields: result.fields }, sample: setAt(this.sample, merge.name, merge.example) });
    }
    return true;
  }

  /** One column for each field of a list. */
  columnsOf(name: string): TableColumn[] {
    const list = this.design.fields.find((f) => f.name === name);
    return list?.type === 'list' ? list.fields.map((f) => ({ field: f.name, label: capitalise(f.name) })) : [];
  }

  /** A click on a field in the list of merge fields. */
  useMerge(merge: MergeField) {
    const { type, name } = merge;
    if (type === 'text' || type === 'url') {
      const target = this.target;
      if (!target) return void (this.note = 'Click into a text first, where the field should go.');
      this.together(() => this.declare(merge) && target.insert(name));
      return;
    }
    // A list or a true/false field goes to the block that needs one, if it is selected.
    const block = this.selected ? this.node?.block : undefined;
    this.together(() => {
      if (!this.declare(merge)) return;
      if (type === 'boolean' && (block === 'If' || block === 'Links')) this.setProps(this.selected, { field: name });
      else if (type === 'list' && block === 'Table') {
        // A table that already shows this list keeps its columns as they were set.
        const { source, items } = this.node!.props ?? {};
        if (source !== 'list' || items !== name) this.setProps(this.selected, { source: 'list', items: name, columns: this.columnsOf(name) });
      } else {
        const use = type === 'list' ? 'Add a Table and choose it as the list.' : 'A Condition block can use it.';
        this.note = `${name} is now under Data fields. ${use}`;
      }
    });
  }

  setLayout(path: string, layout: RowLayout) {
    this.#tree(setLayout(this.design.root, path, layout));
  }

  shift(path: string, by: -1 | 1) {
    const moved = shift(this.design.root, path, by);
    if (moved.root !== this.design.root) this.#tree(moved.root, moved.path);
  }

  duplicate(path: string) {
    const copy = duplicate(this.design.root, path);
    this.#tree(copy.root, copy.path);
    this.select(copy.path);
  }

  remove(path: string) {
    this.#tree(remove(this.design.root, path), '');
  }

  moveTo(path: string, parent: string, branch: Branch) {
    const index = nodeAt(this.design.root, parent)?.[branch]?.length ?? 0;
    const moved = moveNode(this.design.root, path, { parent, branch, index });
    if (moved) this.#tree(moved.root, moved.path);
  }

  /** The block being dragged, whether it is new or already in the email. */
  draggedNode(): Node | undefined {
    const dragged = this.dragged;
    if (!dragged) return undefined;
    return 'block' in dragged ? newNode(dragged.block, this.design.fields) : nodeAt(this.design.root, dragged.path);
  }

  /** Where the dragged block would go, or undefined if it cannot go there. */
  spotFor(hovered: string, position: Where) {
    const node = this.draggedNode();
    const dragged = this.dragged;
    if (!node || !dragged) return undefined;
    if ('path' in dragged && (hovered === dragged.path || hovered.startsWith(`${dragged.path}.`))) return undefined;
    return dropSpot(this.design.root, hovered, position, node);
  }

  drop(hovered: string, position: Where) {
    const spot = this.spotFor(hovered, position);
    const node = this.draggedNode();
    const dragged = this.dragged;
    this.dragged = undefined;
    if (!spot || !node || !dragged) return;
    this.#place(spot, node, dragged);
  }

  #place(spot: Spot, node: Node, dragged: Dragged) {
    const result = 'block' in dragged ? insertAt(this.design.root, spot, node) : moveNode(this.design.root, dragged.path, spot);
    if (!result) return;
    this.#tree(result.root, result.path);
    this.select(result.path);
  }

  /** Whether the dragged block may go into an empty part of a block. */
  canDropInto(parent: string): boolean {
    const node = this.draggedNode();
    const dragged = this.dragged;
    if (!node || !dragged) return false;
    if ('path' in dragged && (parent === dragged.path || parent.startsWith(`${dragged.path}.`))) return false;
    return canPlace(this.design.root, parent, node);
  }

  dropInto(parent: string, branch: Branch) {
    const node = this.draggedNode();
    const dragged = this.dragged;
    const allowed = this.canDropInto(parent);
    this.dragged = undefined;
    if (allowed) this.#place({ parent, branch, index: 0 }, node!, dragged!);
  }

  /** Asks for a new preview. An answer that arrives late is thrown away. */
  async render() {
    const asked = ++this.#asked;
    const { name, design, sample } = this;
    try {
      const rendered = await api<Rendered>('POST', this.address('/api/render'), { name, design, sample });
      if (asked !== this.#asked) return;
      this.rendered = { ...rendered, shape: shapeOf(design.root) };
      this.renderError = '';
    } catch (problem) {
      if (asked === this.#asked) this.renderError = (problem as Error).message;
    }
  }

  async save(): Promise<boolean> {
    this.saving = true;
    const snapshot = this.#snapshot();
    try {
      await api('PUT', this.address(`/api/designs/${this.name}`), { design: this.design, sample: this.sample });
      this.#saved = snapshot;
      this.saveError = '';
      return true;
    } catch (problem) {
      this.saveError = (problem as Error).message;
      return false;
    } finally {
      this.saving = false;
    }
  }
}
