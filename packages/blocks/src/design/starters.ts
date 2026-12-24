// What "New template" can start from.
import type { Design, Node, Segment } from './types.ts';

export interface Starter {
  label: string;
  design: Design;
  sample: Record<string, unknown>;
}

const t = (text: string): Segment => ({ text });
const f = (field: string): Segment => ({ field });
const text = (variant: string | undefined, ...pieces: Segment[]): Node => ({
  block: 'Text',
  props: { ...(variant ? { variant } : {}), text: pieces },
});
const heading = (...pieces: Segment[]): Node => ({ block: 'Heading', props: { text: pieces } });
const email = (...children: Node[]): Node => ({ block: 'Container', children });
const footer: Node = {
  block: 'Footer',
  props: { text: [t('You are receiving this because you have an account with Example Hosting.')] },
};

export const STARTERS = {
  blank: {
    label: 'Blank',
    design: {
      version: '1.0.0',
      title: 'New email',
      subject: [t('Your subject')],
      preview: [t('A short summary shown in the inbox')],
      fields: [{ name: 'customer.firstName', type: 'text' }],
      root: email(
        { block: 'Header' },
        {
          block: 'Section',
          children: [heading(t('Your heading')), text(undefined, t('Hi '), f('customer.firstName'), t(','))],
        },
        footer,
      ),
    },
    sample: { customer: { firstName: 'Sara' } },
  },
  invoice: {
    label: 'Invoice',
    design: {
      version: '1.0.0',
      title: 'Invoice',
      subject: [t('Invoice '), f('invoice.number'), t(' from Example Hosting')],
      preview: [t('Invoice '), f('invoice.number'), t(', total '), f('invoice.total')],
      fields: [
        { name: 'customer.firstName', type: 'text' },
        { name: 'invoice.number', type: 'text' },
        { name: 'invoice.total', type: 'text' },
        { name: 'invoice.dueDate', type: 'text' },
        { name: 'invoice.url', type: 'url' },
        {
          name: 'items',
          type: 'list',
          fields: [
            { name: 'description', type: 'text' },
            { name: 'amount', type: 'text' },
          ],
        },
        { name: 'paid', type: 'boolean' },
      ],
      root: email(
        { block: 'Header' },
        {
          block: 'Section',
          children: [
            heading(t('Invoice '), f('invoice.number')),
            text(undefined, t('Hi '), f('customer.firstName'), t(',')),
            {
              block: 'If',
              props: { field: 'paid' },
              children: [text(undefined, t('This invoice is paid. Thank you.'))],
              otherwise: [text(undefined, t('Here is your invoice. Please pay it by '), f('invoice.dueDate'), t('.'))],
            },
            {
              block: 'ItemList',
              props: {
                items: 'items',
                columns: [
                  { field: 'description', label: 'Description' },
                  { field: 'amount', label: 'Amount', align: 'right' },
                ],
              },
            },
            {
              block: 'Row',
              props: { layout: 'half' },
              children: [
                { block: 'Column', children: [text('strong', t('Total'))] },
                { block: 'Column', props: { align: 'right' }, children: [text('strong', f('invoice.total'))] },
              ],
            },
            { block: 'Button', props: { label: [t('View invoice')], link: { field: 'invoice.url' } } },
          ],
        },
        footer,
      ),
    },
    sample: {
      customer: { firstName: 'Sara' },
      invoice: {
        number: '1042',
        total: '$54.00',
        dueDate: '5 January 2027',
        url: 'https://example.com/invoices/1042',
      },
      items: [
        { description: 'Hosting', amount: '$42.00' },
        { description: 'Domain renewal', amount: '$12.00' },
      ],
      paid: false,
    },
  },
  'password-reset': {
    label: 'Password reset',
    design: {
      version: '1.0.0',
      title: 'Password reset',
      subject: [t('Reset your password')],
      preview: [t('Choose a new password for your account')],
      fields: [
        { name: 'customer.firstName', type: 'text' },
        { name: 'reset.url', type: 'url' },
        { name: 'reset.expiresIn', type: 'text' },
      ],
      root: email(
        { block: 'Header' },
        {
          block: 'Section',
          children: [
            heading(t('Reset your password')),
            text(undefined, t('Hi '), f('customer.firstName'), t(',')),
            text(
              undefined,
              t('Someone asked to reset the password for your account. The link below works for '),
              f('reset.expiresIn'),
              t('.'),
            ),
            { block: 'Button', props: { label: [t('Choose a new password')], link: { field: 'reset.url' }, width: 240 } },
            { block: 'Spacer', props: { height: 16 } },
            text('small', t('If the button does not work, copy this address into your browser: '), f('reset.url')),
            text('small', t('If you did not ask for this, you can ignore this email. Your password stays the same.')),
          ],
        },
        footer,
      ),
    },
    sample: {
      customer: { firstName: 'Sara' },
      reset: { url: 'https://example.com/password/reset/4f9c2a7d1e8b46b0a3c5d9e2f7a14c86', expiresIn: '60 minutes' },
    },
  },
} satisfies Record<string, Starter>;

export type StarterName = keyof typeof STARTERS;
