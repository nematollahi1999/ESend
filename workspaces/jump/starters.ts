// Jump's starting points: the OperaVPS emails in use today, rebuilt from blocks.
import {
  content,
  details,
  email,
  f,
  footer,
  header,
  heading,
  t,
  text,
  type Starter,
} from '@mail/blocks/design/model';

const SUPPORT = 'https://dash.operavps.com/open-ticket/';
const needHelp = {
  block: 'Notice' as const,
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
  about: 'A large code, login details and two notices.',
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
        details(
          'Login Request Information',
          ['Account', [f('email')], 'mono'],
          ['Request Date', [f('request_date')]],
          ['Device', [f('browser'), t(' on '), f('os')]],
          ['IP Address', [f('ip')], 'mono'],
        ),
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
  about: 'A billing summary, the items and a pay button.',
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
        details(
          'Billing Summary',
          ['Invoice Number', [t('#'), f('invoice_num')], 'mono'],
          ['Invoice Status', [t('Unpaid')], 'warning'],
          ['Due Date', [f('invoice_date_due')], 'bold'],
        ),
        {
          block: 'Table',
          props: {
            source: 'list',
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
  about: 'Server details, warnings and tutorial links.',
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
        details(
          'Server Information',
          ['Product', [f('service_product_name')]],
          ['Server Name', [f('service_domain')], 'mono'],
          ['Main IP', [f('service_dedicated_ip')], 'mono-bold'],
          ['Username', [f('service_username')], 'mono'],
          ['Password', [t('(Check Dashboard)')], undefined, { field: 'service_url' }],
        ),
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
        details(
          undefined,
          ['Status', [t('Active')], 'good'],
          ['Next Due Date', [f('service_next_due_date')]],
          ['Additional IPs', [f('service_assigned_ips')], 'mono'],
        ),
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

export const starters = { otp: oneTimeCode, 'invoice-created': invoiceCreated, reinstall };
