// Jump: the app whose emails are the OperaVPS ones. See README, "Workspaces".
import { whmcsMergeFields } from '@mail/core/catalogs/whmcs';
import { defineWorkspace } from '@mail/core/workspace';
import { mergeFields } from './merge-fields.ts';
import { starters } from './starters.ts';
import { theme } from './theme.ts';

export default defineWorkspace({
  name: 'Jump',
  theme,
  starters,
  // Jump's emails are sent by a WHMCS, plus a few values of its own.
  mergeFields: [...whmcsMergeFields, ...mergeFields],
});
