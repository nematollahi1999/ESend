// What Jump sends besides the WHMCS fields.
import type { MergeGroup } from '@mail/core/workspace';

const signIn = { source: 'In the sign-in email in use' };
const own = {
  source: 'Used by Jump’s starting points',
  note: 'WHMCS has no such field. The WHMCS export will have to work it out from others.',
};

export const mergeFields: MergeGroup[] = [
  {
    name: 'Sign-in code',
    fields: [
      { name: 'code', label: 'One-time code', type: 'text', example: '482913', ...signIn },
      { name: 'email', label: 'Account', type: 'text', example: 'sara@example.com', ...signIn },
      { name: 'request_date', label: 'Request date', type: 'text', example: '24 December 2026, 12:40', ...signIn },
      { name: 'browser', label: 'Browser', type: 'text', example: 'Chrome', ...signIn },
      { name: 'os', label: 'Operating system', type: 'text', example: 'Windows 11', ...signIn },
      { name: 'ip', label: 'IP address', type: 'text', example: '203.0.113.24', ...signIn },
    ],
  },
  {
    name: 'Jump',
    fields: [
      { name: 'invoice_url', label: 'Address of the invoice', type: 'url', example: 'https://dash.operavps.com/invoices/1042', ...own },
      { name: 'service_url', label: 'Address of the service', type: 'url', example: 'https://dash.operavps.com/services/318', ...own },
      { name: 'is_admin_user', label: 'The username is admin', type: 'boolean', example: true, ...own },
      { name: 'is_root_user', label: 'The username is root', type: 'boolean', example: true, ...own },
    ],
  },
];
