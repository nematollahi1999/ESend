// An email that shows every kind of block, for previewing a design system and a block style.
import { details, email, f, footer, heading, t, text } from './compose.ts';
import type { Design } from './types.ts';

export const SPECIMEN: { design: Design; sample: Record<string, unknown> } = {
  design: {
    version: '1.0.0',
    title: 'Preview',
    subject: [t('Preview of your design system')],
    preview: [t('Every block, in your colours, fonts and shapes')],
    fields: [
      { name: 'customer.firstName', type: 'text' },
      { name: 'action.url', type: 'url' },
      { name: 'code', type: 'text' },
      {
        name: 'items',
        type: 'list',
        fields: [
          { name: 'description', type: 'text' },
          { name: 'amount', type: 'text' },
        ],
      },
    ],
    root: email(
      { block: 'Header', props: { badge: 'Preview' } },
      {
        block: 'Section',
        children: [
          heading(t('A large heading')),
          text(undefined, t('Hi '), f('customer.firstName'), t(', this is a paragraph of text. It shows the size, the line height and the colour your emails are written in.')),
          { block: 'Button', props: { label: [t('Main button')], link: { field: 'action.url' } } },
          { block: 'Spacer', props: { size: 's' } },
          { block: 'Button', props: { label: [t('Second button')], link: { field: 'action.url' }, variant: 'secondary' } },
          { block: 'Spacer', props: { size: 'm' } },
          { block: 'Heading', props: { level: 2, text: [t('A medium heading')] } },
          { block: 'CodeBox', props: { text: [f('code')], caption: 'A code box' } },
          details('A table', ['Status', [t('Active')], 'good'], ['Plan', [t('Pro')], 'bold']),
          {
            block: 'Table',
            props: {
              source: 'list',
              items: 'items',
              columns: [
                { field: 'description', label: 'Description' },
                { field: 'amount', label: 'Amount', align: 'right' },
              ],
            },
          },
          { block: 'Divider' },
          { block: 'Notice', props: { variant: 'note', title: 'A note', text: [t('A grey box for something worth knowing.')] } },
          { block: 'Notice', props: { variant: 'tint', title: 'In your colour', text: [t('A box tinted with the brand colour.')] } },
          { block: 'Notice', props: { variant: 'danger', title: 'A warning', text: [t('Something the reader must not miss.')] } },
          { block: 'Links', props: { links: [{ label: 'Help centre', url: 'https://example.com/help' }, { label: 'Status', url: 'https://example.com/status' }] } },
          { block: 'Social', props: { align: 'center' } },
          text('small', t('Small grey text, for the things that are said quietly.')),
        ],
      },
      footer,
    ),
  },
  sample: {
    customer: { firstName: 'Sara' },
    action: { url: 'https://example.com/go' },
    code: '482 913',
    items: [
      { description: 'Hosting', amount: '$42.00' },
      { description: 'Domain renewal', amount: '$12.00' },
    ],
  },
};
