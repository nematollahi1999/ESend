// A short email that shows one block in one of its styles.
import { content, details, email, footer, t, text, type BlockName, type Design, type Node } from '@mail/blocks/design/model';

const around = text(undefined, t('The rest of the email stays as the design system has it.'));
const link = { url: 'https://example.com/' };

function sampleNode(block: BlockName): Node {
  switch (block) {
    case 'Footer':
      return { block, props: { text: [t('An extra line under the address.')] } };
    case 'Text':
      return { block, props: { text: [t('A paragraph in this style. It is long enough to run onto a second line, so that the line height shows.')] } };
    case 'Button':
      return { block, props: { label: [t('A button in this style')], link } };
    case 'CodeBox':
      return { block, props: { text: [t('482 913')], caption: 'A code box' } };
    case 'Table':
      return details('A table', ['Status', [t('Active')], 'good'], ['Plan', [t('Pro')], 'bold']);
    case 'Notice':
      return { block, props: { title: 'A title', text: [t('A notice in this style, with a second paragraph.')], extraTitle: 'And:', extra: [t('more words.')] } };
    case 'Links':
      return {
        block,
        props: { links: [{ label: 'Help centre', url: link.url }, { label: 'Status', url: link.url }], noteTitle: 'Note:', note: [t('words under the list.')] },
      };
    default:
      return { block };
  }
}

export function blockDesign(block: BlockName, variant: string): { design: Design; sample: Record<string, unknown> } {
  const inStyle = (node: Node): Node => ({ ...node, props: { ...node.props, variant } });
  // A heading style holds all three sizes, so all three are shown.
  const shown =
    block === 'Heading'
      ? (['Large', 'Medium', 'Small'] as const).map((size, i): Node => inStyle({ block: 'Heading', props: { level: ([1, 2, 3] as const)[i]!, text: [t(`${size} heading in this style`)] } }))
      : [inStyle(sampleNode(block))];
  const styled = shown[0]!;
  const header: Node = { block: 'Header', props: { badge: 'Preview' } };
  const root =
    block === 'Header'
      ? email({ ...styled, props: { ...styled.props, badge: 'Preview' } }, content(around))
      : block === 'Footer'
        ? email(content(around), styled)
        : email(header, content(around, ...shown, around), footer);
  return { design: { version: '1.0.0', title: 'Style', subject: [t('A block style')], preview: [], fields: [], root }, sample: {} };
}
