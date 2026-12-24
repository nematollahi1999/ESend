// The merge fields of WHMCS email templates, for any workspace whose app is a WHMCS.
// WHMCS publishes no full list: the admin editor shows it under each template. So every
// field says where its name comes from, and the ones from an old community list are
// marked as unconfirmed.
//
//   seen       used in a WHMCS 9.1 email that is in use
//   documented https://docs.whmcs.com/9-1/system/email/email-templates/
//   listed     https://whmcs.community/topic/248097-email-templates-variables-list/ (2015)
//
// Not here: fields that hold HTML, which the builder would show as tags (among them
// invoice_html_contents, invoice_link, invoice_payment_link, ticket_link, ticket_message,
// whmcs_link and signature), and stored card or gateway details. Which fields hold HTML
// is partly a guess: the lists do not say.
import type { MergeField, MergeGroup } from '../workspace.ts';

type Source = Pick<MergeField, 'source' | 'unconfirmed'>;
const seen: Source = { source: 'In a WHMCS 9.1 email in use' };
const documented: Source = { source: 'WHMCS documentation' };
const listed: Source = { source: 'WHMCS Community list of 2015', unconfirmed: true };

/** `[name, label, example]`, or with a fourth item `'url'` for a web address. */
type Line = [name: string, label: string, example: string, type?: 'url'];
const from = (source: Source, ...lines: Line[]): MergeField[] =>
  lines.map(([name, label, example, type]) => ({ name, label, example, type: type ?? 'text', ...source }));

export const whmcsMergeFields: MergeGroup[] = [
  {
    name: 'Client',
    fields: [
      ...from(seen, ['client_first_name', 'First name', 'Sara']),
      ...from(
        listed,
        ['client_last_name', 'Last name', 'Ahmadi'],
        ['client_name', 'Full name', 'Sara Ahmadi'],
        ['client_company_name', 'Company', 'Example Ltd'],
        ['client_email', 'Email address', 'sara@example.com'],
        ['client_id', 'Client ID', '731'],
        ['client_address1', 'Address line 1', '1 Example Street'],
        ['client_address2', 'Address line 2', 'Floor 2'],
        ['client_city', 'City', 'London'],
        ['client_state', 'State or region', 'Greater London'],
        ['client_postcode', 'Postcode', 'N1 7GS'],
        ['client_country', 'Country', 'United Kingdom'],
        ['client_phonenumber', 'Phone number', '+44 20 7946 0000'],
        ['client_signup_date', 'Signup date', '2 March 2025'],
        ['client_credit', 'Credit balance', '$5.00'],
        ['client_due_invoices_balance', 'Total of unpaid invoices', '$54.00'],
        ['client_group_name', 'Client group', 'Resellers'],
        ['client_status', 'Status', 'Active'],
      ),
    ],
  },
  {
    name: 'Invoice',
    fields: [
      ...from(
        seen,
        ['invoice_num', 'Invoice number', '1042'],
        ['invoice_date_created', 'Date created', '24 December 2026'],
        ['invoice_date_due', 'Due date', '5 January 2027'],
      ),
      {
        name: 'invoice_items',
        label: 'Invoice lines',
        type: 'list',
        fields: [
          { name: 'description', type: 'text' },
          { name: 'amount', type: 'text' },
        ],
        example: [
          { description: 'VPS Linux 2 (24/12/2026 - 23/01/2027)', amount: '$12.00' },
          { description: 'Additional IP address', amount: '$3.00' },
        ],
        ...listed,
        note: 'The list is documented nowhere we found: the names of its parts, description and amount, are our guess.',
      },
      ...from(
        listed,
        ['invoice_total', 'Total', '$15.00'],
        ['invoice_subtotal', 'Subtotal', '$15.00'],
        ['invoice_balance', 'Balance to pay', '$15.00'],
        ['invoice_amount_paid', 'Amount paid', '$0.00'],
        ['invoice_status', 'Status', 'Unpaid'],
        ['invoice_date_paid', 'Date paid', '2 January 2027'],
        ['invoice_payment_method', 'Payment method', 'PayPal'],
        ['invoice_tax', 'Tax', '$0.00'],
        ['invoice_tax_rate', 'Tax rate', '0%'],
        ['invoice_credit', 'Credit used', '$0.00'],
        ['invoice_id', 'Invoice ID', '1042'],
        ['invoice_previous_balance', 'Previous balance', '$0.00'],
        ['invoice_total_balance_due', 'Total of unpaid invoices', '$54.00'],
        ['invoice_last_payment_amount', 'Last payment', '$12.00'],
        ['invoice_last_payment_transid', 'Last payment reference', 'TX-90211'],
        ['invoice_subscription_id', 'Subscription ID', 'SUB-118'],
        ['invoice_notes', 'Notes', 'Thank you.'],
      ),
    ],
  },
  {
    name: 'Product or service',
    fields: [
      ...from(
        seen,
        ['service_product_name', 'Product name', 'VPS Linux 2'],
        ['service_domain', 'Domain or server name', 'srv1042.example.com'],
        ['service_dedicated_ip', 'Main IP', '203.0.113.24'],
        ['service_assigned_ips', 'Additional IPs', '203.0.113.25'],
        ['service_username', 'Username', 'root'],
        ['service_id', 'Service ID', '318'],
        ['service_next_due_date', 'Next due date', '24 January 2027'],
      ),
      ...from(documented, ['addon_name', 'Addon name', 'Daily backups']),
      ...from(
        listed,
        ['service_password', 'Password', 'x7Qp-example'],
        ['service_status', 'Status', 'Active'],
        ['service_reg_date', 'Signup date', '24 December 2026'],
        ['service_billing_cycle', 'Billing cycle', 'Monthly'],
        ['service_recurring_amount', 'Recurring payment', '$12.00'],
        ['service_first_payment_amount', 'First payment', '$12.00'],
        ['service_payment_method', 'Payment method', 'PayPal'],
        ['service_order_id', 'Order ID', '5521'],
        ['service_server_name', 'Server name', 'node-04'],
        ['service_server_hostname', 'Server hostname', 'node-04.example.com'],
        ['service_server_ip', 'Server IP', '198.51.100.4'],
        ['service_ns1', 'Nameserver 1', 'ns1.example.com'],
        ['service_ns2', 'Nameserver 2', 'ns2.example.com'],
        ['service_ns3', 'Nameserver 3', 'ns3.example.com'],
        ['service_ns4', 'Nameserver 4', 'ns4.example.com'],
        ['service_ns1_ip', 'Nameserver 1 IP', '198.51.100.11'],
        ['service_ns2_ip', 'Nameserver 2 IP', '198.51.100.12'],
        ['service_ns3_ip', 'Nameserver 3 IP', '198.51.100.13'],
        ['service_ns4_ip', 'Nameserver 4 IP', '198.51.100.14'],
        ['service_suspension_reason', 'Suspension reason', 'Overdue invoice'],
        ['service_cancellation_type', 'Cancellation type', 'End of billing period'],
      ),
    ],
  },
  {
    name: 'Domain',
    fields: from(
      listed,
      ['domain_name', 'Domain', 'example.com'],
      ['domain_expiry_date', 'Expiry date', '1 March 2027'],
      ['domain_next_due_date', 'Next due date', '1 March 2027'],
      ['domain_days_until_expiry', 'Days until expiry', '30'],
      ['domain_days_until_nextdue', 'Days until due', '30'],
      ['domain_days_after_expiry', 'Days after expiry', '3'],
      ['domain_days_after_nextdue', 'Days overdue', '3'],
      ['domain_status', 'Status', 'Active'],
      ['domain_reg_date', 'Registration date', '1 March 2026'],
      ['domain_reg_period', 'Registration period', '1'],
      ['domain_recurring_amount', 'Renewal price', '$14.00'],
      ['domain_first_payment_amount', 'First payment', '$10.00'],
      ['domain_registrar', 'Registrar', 'Example Registrar'],
      ['domain_sld', 'Name without the ending', 'example'],
      ['domain_tld', 'Ending', 'com'],
      ['domain_order_id', 'Order ID', '5521'],
    ),
  },
  {
    name: 'Support ticket',
    fields: [
      ...from(documented, ['ticket_department', 'Department', 'Sales']),
      ...from(
        listed,
        ['ticket_id', 'Ticket number', 'ABC-123456'],
        ['ticket_subject', 'Subject', 'Cannot reach my server'],
        ['ticket_status', 'Status', 'Open'],
        ['ticket_priority', 'Priority', 'Medium'],
        ['ticket_date_opened', 'Date opened', '24 December 2026'],
        ['ticket_url', 'Ticket address', 'https://example.com/viewticket.php?tid=123456', 'url'],
        ['ticket_auto_close_time', 'Hours until it closes by itself', '48'],
      ),
    ],
  },
  {
    name: 'Company (every email)',
    fields: from(
      listed,
      ['company_name', 'Company name', 'Example Hosting'],
      ['company_domain', 'Company website', 'example.com'],
      ['whmcs_url', 'Client area address', 'https://example.com/clients/', 'url'],
      ['company_logo_url', 'Logo address', 'https://example.com/logo.png', 'url'],
      ['unsubscribe_url', 'Unsubscribe address', 'https://example.com/unsubscribe', 'url'],
      ['date', 'Date sent', '24 December 2026'],
      ['time', 'Time sent', '12:40'],
    ),
  },
];
