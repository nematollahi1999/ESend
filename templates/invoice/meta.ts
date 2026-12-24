import { v } from '@mail/core/tokens';

export default {
  version: '1.0.0',
  title: 'Invoice',
  subject: `Invoice ${v('invoice.number')} from Example Hosting`,
  preview: `Invoice ${v('invoice.number')}, total ${v('invoice.total')}`,
};
