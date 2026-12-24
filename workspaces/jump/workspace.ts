// Jump: the app whose emails are the OperaVPS ones. See README, "Workspaces".
import { defineWorkspace } from '@mail/core/workspace';
import { starters } from './starters.ts';
import { theme } from './theme.ts';

export default defineWorkspace({
  name: 'Jump',
  theme,
  starters,
});
