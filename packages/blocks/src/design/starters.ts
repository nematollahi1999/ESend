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
const footer: Node = { block: 'Footer' };

const content = (...children: Node[]): Node => ({ block: 'Section', children });
const header = (badge: string): Node => ({ block: 'Header', props: { badge } });
const SUPPORT = 'https://dash.operavps.com/open-ticket/';
const needHelp: Node = {
  block: 'Notice',
  props: {
    variant: 'help',
    title: 'Need help?',
    text: [t('any support needs, reply to this email or')],
    linkLabel: 'open a ticket',
    link: { url: SUPPORT },
  },
};

const oneTimeCode: Starter = {
  label: 'One-time code',
  design: {
    version: '1.0.0',
    title: '2FA code',
    subject: [t('Your verification code')],
    preview: [t('Your one-time verification code to proceed')],
    fields: ['code', 'email', 'request_date', 'browser', 'os', 'ip'].map((name) => ({ name, type: 'text' })),
    root: email(
      header('Two-Factor Auth'),
      content(
        heading(t('2FA Code')),
        text(undefined, t('Your one-time verification code to proceed:')),
        { block: 'CodeBox', props: { text: [f('code')], caption: 'EXPIRES IN 10 MINUTES' } },
        {
          block: 'Details',
          props: {
            title: 'Login Request Information',
            rows: [
              { label: 'Account', value: [f('email')], tone: 'mono' },
              { label: 'Request Date', value: [f('request_date')] },
              { label: 'Device', value: [f('browser'), t(' on '), f('os')] },
              { label: 'IP Address', value: [f('ip')], tone: 'mono' },
            ],
          },
        },
        {
          block: 'Notice',
          props: {
            text: [
              t("If you didn't request this code, it's possible someone else may be trying to access your account. It might just be a mix-up, but just to be safe, we recommend changing [or setting up] your password to keep your account secure."),
            ],
            extraTitle: 'Important:',
            extra: [t('Never share this code with anyone.')],
          },
        },
        needHelp,
      ),
      footer,
    ),
  },
  sample: {
    code: '482913',
    email: 'sara@example.com',
    request_date: '24 December 2026, 12:40',
    browser: 'Chrome',
    os: 'Windows 11',
    ip: '203.0.113.24',
  },
};

const invoiceCreated: Starter = {
  label: 'Invoice created',
  design: {
    version: '1.0.0',
    title: 'Invoice Created',
    subject: [t('Invoice #'), f('invoice_num'), t(' has been created')],
    preview: [t('Invoice #'), f('invoice_num'), t(', due '), f('invoice_date_due')],
    fields: [
      { name: 'client_first_name', type: 'text' },
      { name: 'invoice_date_created', type: 'text' },
      { name: 'invoice_num', type: 'text' },
      { name: 'invoice_date_due', type: 'text' },
      { name: 'invoice_url', type: 'url' },
      {
        name: 'invoice_items',
        type: 'list',
        fields: [
          { name: 'description', type: 'text' },
          { name: 'amount', type: 'text' },
        ],
      },
    ],
    root: email(
      header('Invoice Created'),
      content(
        heading(t('Hello, '), f('client_first_name')),
        text(undefined, t('This is a notice that an invoice has been generated on '), f('invoice_date_created'), t(' and is awaiting your payment.')),
        {
          block: 'Details',
          props: {
            title: 'Billing Summary',
            rows: [
              { label: 'Invoice Number', value: [t('#'), f('invoice_num')], tone: 'mono' },
              { label: 'Invoice Status', value: [t('Unpaid')], tone: 'warning' },
              { label: 'Due Date', value: [f('invoice_date_due')], tone: 'bold' },
            ],
          },
        },
        {
          block: 'ItemList',
          props: {
            items: 'invoice_items',
            columns: [
              { field: 'description', label: 'Description' },
              { field: 'amount', label: 'Amount', align: 'right' },
            ],
          },
        },
        {
          block: 'Notice',
          props: {
            title: 'Payment Note:',
            text: [t('If you have enough available credit on your OperaVPS account, upcoming invoices will be paid automatically.')],
          },
        },
        { block: 'Button', props: { label: [t('Pay Invoice Now\u00a0 →')], link: { field: 'invoice_url' }, width: 220 } },
        needHelp,
      ),
      footer,
    ),
  },
  sample: {
    client_first_name: 'Sara',
    invoice_date_created: '24 December 2026',
    invoice_num: '1042',
    invoice_date_due: '5 January 2027',
    invoice_url: 'https://dash.operavps.com/invoices/1042',
    invoice_items: [
      { description: 'VPS Linux 2 (24/12/2026 - 23/01/2027)', amount: '$12.00' },
      { description: 'Additional IP address', amount: '$3.00' },
    ],
  },
};

const tutorial = (label: string, path: string) => ({ label, url: `https://operavps.com/${path}/` });

const reinstall: Starter = {
  label: 'Server reinstall',
  design: {
    version: '1.0.0',
    title: 'Reinstall complete',
    subject: [t('Your server reinstall is complete')],
    preview: [t('Your service is operational now')],
    fields: [
      { name: 'client_first_name', type: 'text' },
      { name: 'service_product_name', type: 'text' },
      { name: 'service_domain', type: 'text' },
      { name: 'service_dedicated_ip', type: 'text' },
      { name: 'service_username', type: 'text' },
      { name: 'service_url', type: 'url' },
      { name: 'service_next_due_date', type: 'text' },
      { name: 'service_assigned_ips', type: 'text' },
      // WHMCS compares the username with "admin" and "root". A condition needs true or false.
      { name: 'is_admin_user', type: 'boolean' },
      { name: 'is_root_user', type: 'boolean' },
    ],
    root: email(
      header('Service Reinstall'),
      content(
        heading(t('Dear, '), f('client_first_name')),
        text(undefined, t('The OS change/reinstall was successful, and your service is operational now. Please find your server details below.')),
        {
          block: 'Details',
          props: {
            title: 'Server Information',
            rows: [
              { label: 'Product', value: [f('service_product_name')] },
              { label: 'Server Name', value: [f('service_domain')], tone: 'mono' },
              { label: 'Main IP', value: [f('service_dedicated_ip')], tone: 'mono-bold' },
              { label: 'Username', value: [f('service_username')], tone: 'mono' },
              { label: 'Password', value: [t('(Check Dashboard)')], link: { field: 'service_url' } },
            ],
          },
        },
        {
          block: 'If',
          props: { field: 'is_admin_user' },
          children: [
            {
              block: 'Notice',
              props: {
                variant: 'danger',
                title: 'Critical Security Note',
                text: [t('Running "Bridge" on Mikrotik VPS is forbidden; if you run it, VPS will be canceled without a refund. (no discussable).')],
              },
            },
          ],
          otherwise: [],
        },
        {
          block: 'Details',
          props: {
            rows: [
              { label: 'Status', value: [t('Active')], tone: 'good' },
              { label: 'Next Due Date', value: [f('service_next_due_date')] },
              { label: 'Additional IPs', value: [f('service_assigned_ips')], tone: 'mono' },
            ],
          },
        },
        { block: 'Heading', props: { level: 3, text: [t('Useful Tutorials & Access')] } },
        {
          block: 'Links',
          props: {
            links: [
              tutorial('How to Use Putty', 'how-to-use-putty-to-connect-a-linux-vps-ssh'),
              tutorial('How To Use Windows RDP?', 'how-to-use-windows-rdp-remote-desktop'),
              tutorial('How To Change Windows VPS Password?', 'how-to-change-windows-vps-password'),
              tutorial('How To Keep RDP Safe and Secure?', '4-basic-configuration-tasks-after-ordering-rdp'),
              tutorial('How to Connect Mikrotik VPS', 'how-to-connect-mikrotik-vps'),
            ],
            noteTitle: 'SSH Access Information:',
            note: [t('Access your server via PuTTY:')],
            noteLabel: 'Download PuTTY Client',
            noteLink: { url: 'https://www.chiark.greenend.org.uk/~sgtatham/putty/latest.html' },
            field: 'is_root_user',
          },
        },
        {
          block: 'Notice',
          props: {
            variant: 'tint',
            title: 'Need help?',
            text: [t('For any support needs, reply to this email or open a ticket.')],
            extra: [
              t('Please include any necessary information to provide you with faster service, such as the root password, and a description of the problem / or assistance needed. This will speed up the support time by allowing our administrators to immediately begin diagnosing the problem.'),
            ],
          },
        },
        { block: 'Spacer', props: { height: 40 } },
        { block: 'Button', props: { label: [t('Access Dashboard\u00a0 →')], link: { url: 'https://dash.operavps.com/' }, width: 220 } },
        needHelp,
      ),
      footer,
    ),
  },
  sample: {
    client_first_name: 'Sara',
    service_product_name: 'VPS Linux 2',
    service_domain: 'srv1042.example.com',
    service_dedicated_ip: '203.0.113.24',
    service_username: 'root',
    service_url: 'https://dash.operavps.com/services/318',
    service_next_due_date: '24 January 2027',
    service_assigned_ips: '203.0.113.25',
    // Both true, so that the preview shows the warning and the SSH note.
    is_admin_user: true,
    is_root_user: true,
  },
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
  otp: oneTimeCode,
  'invoice-created': invoiceCreated,
  reinstall,
  invoice: {
    label: 'Invoice with a list table',
    design: {
      version: '1.0.0',
      title: 'Invoice',
      subject: [t('Invoice '), f('invoice.number'), t(' from OperaVPS')],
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
            text('tight', t('Hi '), f('customer.firstName'), t(',')),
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
