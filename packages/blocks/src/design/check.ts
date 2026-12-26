// What is still missing or wrong in a design. Each problem names its block, so the
// editor can show it there. A design with problems does not build.
import { BLOCKS, builtInStyles, canHold, ROW_LAYOUTS } from './registry.ts';
import type { BlockName, Design, DesignField, Link, Node, Segment } from './types.ts';
import { wordsIn } from './words.ts';

export interface Problem {
  /** The block's path, such as "1.0", or "subject" or "preview". */
  path: string;
  message: string;
}

/** `saved` are the styles the workspace has. `brand` says what its design system holds, where that is known. */
export function checkDesign(design: Design, saved: { block: string; name: string }[] = [], brand?: { social: number }): Problem[] {
  const problems: Problem[] = [];
  const fields = new Map<string, DesignField>(design.fields.map((f) => [f.name, f]));
  const missing = (name: string) => `The field "${name}" does not exist. Add it under Data fields.`;

  const text = (path: string, pieces: Segment[] = []) => {
    for (const piece of pieces) {
      if (!('field' in piece)) continue;
      const found = fields.get(piece.field);
      if (!found) problems.push({ path, message: missing(piece.field) });
      else if (found.type === 'boolean' || found.type === 'list') {
        const kind = found.type === 'list' ? 'a list' : 'true/false';
        problems.push({ path, message: `"${piece.field}" is ${kind} and cannot be written into text.` });
      }
    }
  };

  const address = (path: string, value: Link | undefined, none: string) => {
    if (!value) return problems.push({ path, message: none });
    if (!('field' in value)) return;
    const found = fields.get(value.field);
    if (!found) problems.push({ path, message: missing(value.field) });
    else if (found.type !== 'url') problems.push({ path, message: `"${value.field}" is not a link field.` });
  };

  const visit = (node: Node, path: string, chain: BlockName[]) => {
    const props = node.props ?? {};
    const say = (message: string) => problems.push({ path, message });
    const parent = chain.at(-1);
    if (parent && !canHold(chain, node.block)) {
      const where = parent === 'Container' ? 'directly in the email' : `inside a ${BLOCKS[parent].label}`;
      say(`A ${BLOCKS[node.block].label} cannot go ${where}.`);
    }

    const style = props.variant;
    if (style && !builtInStyles(node.block).some((s) => s.value === style) && !saved.some((v) => v.block === node.block && v.name === style)) {
      say(`This workspace has no ${BLOCKS[node.block].label} style called "${style}".`);
    }

    // Cells are kept while a table shows a list, and are not part of the email then.
    const columnCount = props.columns?.length ?? 0;
    const rows = props.source === 'list' ? [] : (props.rows ?? []).map((row) => ({ cells: row.cells.slice(0, columnCount) }));
    for (const pieces of wordsIn({ ...props, rows })) text(path, pieces);
    for (const cell of rows.flatMap((row) => row.cells)) if (cell.link) address(path, cell.link, '');
    for (const { url } of props.links ?? []) if (typeof url !== 'string') address(path, url, '');
    if (node.block === 'Button') {
      address(path, props.link, 'This button has no link yet.');
      if (!props.label?.length) say('This button has no label yet.');
    }
    if (node.block === 'Image') address(path, props.src, 'This image has no address yet.');
    if (node.block === 'CodeBox' && !props.text?.length) say('This code box is empty.');
    if (node.block === 'Social' && brand?.social === 0) say('There is no social link yet. Add one in the design system.');
    if (node.block === 'Table') {
      const columns = props.columns ?? [];
      if (props.source === 'list') {
        const list = fields.get(props.items ?? '');
        if (list?.type !== 'list') say('Choose which list this table shows.');
        else {
          if (!columns.length) say('Add a column to this table.');
          for (const column of columns) {
            if (!column.field) say('Choose a list field for every column.');
            else if (!list.fields.some((f) => f.name === column.field)) say(`The list "${list.name}" has no field "${column.field}".`);
          }
        }
      } else {
        if (!columns.length) say('Add a column to this table.');
        if (!props.rows?.length) say('Add a row to this table.');
      }
    }
    if (node.block === 'Notice') {
      if (props.linkLabel?.length) address(path, props.link, 'This notice has link words but no link yet.');
    }
    if (node.block === 'Links') {
      if (!props.links?.length) say('Add a link to this list.');
      if (props.noteLabel?.length) address(path, props.noteLink, 'The note has link words but no link yet.');
      if (props.field && fields.get(props.field)?.type !== 'boolean') {
        say(fields.has(props.field) ? `"${props.field}" is not a true/false field.` : missing(props.field));
      }
    }
    if (node.block === 'If' && fields.get(props.field ?? '')?.type !== 'boolean') {
      say(props.field && !fields.has(props.field) ? missing(props.field) : 'Choose the true/false field this condition uses.');
    }
    if (node.block === 'Row') {
      const wanted = ROW_LAYOUTS[props.layout ?? 'half'].columns;
      if (node.children?.length !== wanted) say(`These columns should be ${wanted} in number.`);
    }

    const inside = [...chain, node.block];
    node.children?.forEach((child, i) => visit(child, path ? `${path}.${i}` : `${i}`, inside));
    node.otherwise?.forEach((child, i) => visit(child, path ? `${path}.o${i}` : `o${i}`, inside));
  };

  text('subject', design.subject);
  text('preview', design.preview);
  visit(design.root, '', []);
  return problems;
}
