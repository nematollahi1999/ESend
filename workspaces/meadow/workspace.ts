// Meadow Books: a made-up shop, the second workspace. See README, "Workspaces".
import { defineWorkspace } from '@mail/core/workspace';
import { designSystem } from './design-system.ts';

export default defineWorkspace({
  name: 'Meadow Books',
  designSystem,
  shared: ['order-confirmation'],
});
