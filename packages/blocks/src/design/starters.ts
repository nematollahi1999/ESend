// What "New template" can start from in any workspace. A workspace adds its own in its
// workspace.ts.
import { details, email, f, footer, heading, t, text, type Starter } from './compose.ts';

export type { Starter };

export const STARTERS = {
  blank: {
    label: 'Blank',
    about: 'A header, a heading, some text and a footer.',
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
  'verify-email': {
    label: 'Verify an email address',
    about: 'A button that confirms a new account.',
    design: {
      version: '1.0.0',
      title: 'Verify your email',
      subject: [t('Confirm your email address')],
      preview: [t('One click and your account is ready')],
      fields: [
        { name: 'customer.firstName', type: 'text' },
        { name: 'verify.url', type: 'url' },
        { name: 'verify.expiresIn', type: 'text' },
      ],
      root: email(
        { block: 'Header' },
        {
          block: 'Section',
          children: [
            heading(t('Confirm your email address')),
            text('tight', t('Hi '), f('customer.firstName'), t(',')),
            text(undefined, t('Thank you for signing up. Press the button to confirm that this address is yours.')),
            { block: 'Button', props: { label: [t('Confirm my address')], link: { field: 'verify.url' }, width: 240 } },
            { block: 'Spacer', props: { size: 's' } },
            text('small', t('The link works for '), f('verify.expiresIn'), t('. If the button does not work, copy this address into your browser: '), f('verify.url')),
            text('small', t('If you did not create an account, you can ignore this email.')),
          ],
        },
        footer,
      ),
    },
    sample: {
      customer: { firstName: 'Sara' },
      verify: { url: 'https://example.com/verify/8d1f3a6b2c9e4f70', expiresIn: '24 hours' },
    },
  },
  'password-reset': {
    label: 'Password reset',
    about: 'A button and a link to copy.',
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
            text('tight', t('Hi '), f('customer.firstName'), t(',')),
            text(
              undefined,
              t('Someone asked to reset the password for your account. The link below works for '),
              f('reset.expiresIn'),
              t('.'),
            ),
            { block: 'Button', props: { label: [t('Choose a new password')], link: { field: 'reset.url' }, width: 240 } },
            { block: 'Spacer', props: { size: 's' } },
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
  'one-time-code': {
    label: 'One-time code',
    about: 'A large code to type in, with when and where it was asked for.',
    design: {
      version: '1.0.0',
      title: 'Your sign-in code',
      subject: [f('code'), t(' is your sign-in code')],
      preview: [t('It works for '), f('expiresIn')],
      fields: [
        { name: 'code', type: 'text' },
        { name: 'expiresIn', type: 'text' },
        { name: 'request.time', type: 'text' },
        { name: 'request.device', type: 'text' },
      ],
      root: email(
        { block: 'Header' },
        {
          block: 'Section',
          children: [
            heading(t('Your sign-in code')),
            text(undefined, t('Enter this code to continue. It works for '), f('expiresIn'), t('.')),
            { block: 'CodeBox', props: { text: [f('code')], caption: 'Do not share this code' } },
            details('Request', ['When', [f('request.time')]], ['Device', [f('request.device')]]),
            { block: 'Notice', props: { variant: 'danger', title: 'Was this not you?', text: [t('Ignore this email and change your password.')] } },
          ],
        },
        footer,
      ),
    },
    sample: { code: '482 913', expiresIn: '10 minutes', request: { time: '5 January 2027, 09:14', device: 'Firefox on Linux' } },
  },
  receipt: {
    label: 'Receipt',
    about: 'What was paid for, the total and a link to the receipt.',
    design: {
      version: '1.0.0',
      title: 'Receipt',
      subject: [t('Your receipt for '), f('payment.total')],
      preview: [t('Paid on '), f('payment.date')],
      fields: [
        { name: 'customer.firstName', type: 'text' },
        { name: 'payment.total', type: 'text' },
        { name: 'payment.date', type: 'text' },
        { name: 'payment.method', type: 'text' },
        { name: 'payment.receiptUrl', type: 'url' },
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
        { block: 'Header', props: { badge: 'Paid' } },
        {
          block: 'Section',
          children: [
            heading(t('Thank you, '), f('customer.firstName')),
            text(undefined, t('We received your payment. Here is what it was for.')),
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
            details(
              undefined,
              ['Total paid', [f('payment.total')], 'bold'],
              ['Date', [f('payment.date')]],
              ['Paid with', [f('payment.method')]],
            ),
            { block: 'Button', props: { label: [t('Download receipt')], link: { field: 'payment.receiptUrl' }, variant: 'secondary' } },
          ],
        },
        footer,
      ),
    },
    sample: {
      customer: { firstName: 'Sara' },
      payment: { total: '$54.00', date: '5 January 2027', method: 'Visa ending 4242', receiptUrl: 'https://example.com/receipts/1042' },
      items: [
        { description: 'Hosting', amount: '$42.00' },
        { description: 'Domain renewal', amount: '$12.00' },
      ],
    },
  },
  invitation: {
    label: 'Invitation',
    about: 'Someone invites the reader to join them.',
    design: {
      version: '1.0.0',
      title: 'Invitation',
      subject: [f('inviter.name'), t(' invited you to '), f('team.name')],
      preview: [t('Accept the invitation to get started')],
      fields: [
        { name: 'inviter.name', type: 'text' },
        { name: 'team.name', type: 'text' },
        { name: 'invite.url', type: 'url' },
        { name: 'invite.expiresIn', type: 'text' },
      ],
      root: email(
        { block: 'Header' },
        {
          block: 'Section',
          children: [
            heading(t('Join '), f('team.name')),
            text(undefined, f('inviter.name'), t(' invited you to work with them.')),
            { block: 'Button', props: { label: [t('Accept the invitation')], link: { field: 'invite.url' }, width: 240 } },
            { block: 'Spacer', props: { size: 's' } },
            text('small', t('The invitation works for '), f('invite.expiresIn'), t('. If you do not know the sender, you can ignore this email.')),
          ],
        },
        footer,
      ),
    },
    sample: {
      inviter: { name: 'Sara Ahmadi' },
      team: { name: 'Design team' },
      invite: { url: 'https://example.com/invite/5b7e1c', expiresIn: '7 days' },
    },
  },
  invoice: {
    label: 'Invoice with a list of items',
    about: 'Line items, a total and a paid notice.',
    design: {
      version: '1.0.0',
      title: 'Invoice',
      subject: [t('Invoice '), f('invoice.number')],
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
            {
              block: 'Row',
              props: { layout: 'half' },
              children: [
                { block: 'Column', children: [text('total', t('Total'))] },
                { block: 'Column', props: { align: 'right' }, children: [text('total', f('invoice.total'))] },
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
} satisfies Record<string, Starter>;

export type StarterName = keyof typeof STARTERS;
