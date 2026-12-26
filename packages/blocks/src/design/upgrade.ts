// Designs saved in an older format: before the details table and the list table became
// one block, and before a spacer took a step of the spacing scale. They are read as
// today's, so nothing that was saved has to be edited by hand.

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What a saved row or cell had, without the keys it did not have. */
const present = (entries: Loose) => Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== undefined));

/** The heights a spacer offered, and the step each one was. */
const STEPS: Record<number, string> = { 8: 'xs', 16: 's', 24: 'm', 32: 'l', 40: 'xl', 48: 'xxl' };

function upgradeProps(block: unknown, props: Loose): { block: string; props: Loose } | undefined {
  if (block === 'Spacer' && typeof props.height === 'number' && STEPS[props.height]) {
    const { height, ...rest } = props;
    return { block: 'Spacer', props: { ...rest, size: STEPS[height as number] } };
  }
  if (block === 'ItemList') return { block: 'Table', props: { source: 'list', ...props } };
  if (block !== 'Details') return undefined;
  const { rows, ...rest } = props;
  return { block: 'Table', props: {
    ...rest,
    columns: [{ tone: 'label' }, {}],
    rows: (Array.isArray(rows) ? rows : []).map((row: unknown) => {
      if (!isObject(row)) return row;
      return { cells: [{ value: [{ text: row.label ?? '' }] }, present({ value: row.value, tone: row.tone, link: row.link })] };
    }),
  } };
}

function upgradeNode(node: unknown, depth: number): unknown {
  // Parsing refuses a tree that is deeper than this, so there is no need to follow it.
  if (!isObject(node) || depth > 20) return node;
  const list = (branch: unknown) => (Array.isArray(branch) ? branch.map((child) => upgradeNode(child, depth + 1)) : branch);
  const changed = upgradeProps(node.block, isObject(node.props) ? node.props : {});
  return {
    ...node,
    ...changed,
    ...(node.children === undefined ? {} : { children: list(node.children) }),
    ...(node.otherwise === undefined ? {} : { otherwise: list(node.otherwise) }),
  };
}

/** A design as it was saved, in today's blocks. Whether it is a design at all is for parsing to say. */
export function upgradeDesign(value: unknown): unknown {
  return isObject(value) ? { ...value, root: upgradeNode(value.root, 0) } : value;
}
