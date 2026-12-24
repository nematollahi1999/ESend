// Designs saved before the details table and the list table became one block. They are
// read as the new one, so nothing that was saved has to be edited by hand.

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What a saved row or cell had, without the keys it did not have. */
const present = (entries: Loose) => Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== undefined));

function upgradeProps(block: unknown, props: Loose): Loose | undefined {
  if (block === 'ItemList') return { source: 'list', ...props };
  if (block !== 'Details') return undefined;
  const { rows, ...rest } = props;
  return {
    ...rest,
    columns: [{ tone: 'label' }, {}],
    rows: (Array.isArray(rows) ? rows : []).map((row: unknown) => {
      if (!isObject(row)) return row;
      return { cells: [{ value: [{ text: row.label ?? '' }] }, present({ value: row.value, tone: row.tone, link: row.link })] };
    }),
  };
}

function upgradeNode(node: unknown, depth: number): unknown {
  // Parsing refuses a tree that is deeper than this, so there is no need to follow it.
  if (!isObject(node) || depth > 20) return node;
  const list = (branch: unknown) => (Array.isArray(branch) ? branch.map((child) => upgradeNode(child, depth + 1)) : branch);
  const props = upgradeProps(node.block, isObject(node.props) ? node.props : {});
  return {
    ...node,
    ...(props ? { block: 'Table', props } : {}),
    ...(node.children === undefined ? {} : { children: list(node.children) }),
    ...(node.otherwise === undefined ? {} : { otherwise: list(node.otherwise) }),
  };
}

/** A design as it was saved, in today's blocks. Whether it is a design at all is for parsing to say. */
export function upgradeDesign(value: unknown): unknown {
  return isObject(value) ? { ...value, root: upgradeNode(value.root, 0) } : value;
}
