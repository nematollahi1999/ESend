import { defineWorkspace } from '@mail/core/workspace';

export default defineWorkspace({
  name: 'Shop',
  shared: ['password-reset'],
  mappings: {
    'password-reset': {
      liquid: { 'customer.firstName': 'user.name', 'reset.url': 'reset_url', 'reset.expiresIn': 'expires_in' },
    },
  },
});
