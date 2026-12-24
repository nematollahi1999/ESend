import { z } from '@mail/core/schema';

export default z.object({
  name: z.string(),
  // Also the name of a Handlebars helper.
  log: z.string(),
  customer: z.object({ firstName: z.string() }),
  flag: z.boolean(),
  rows: z.array(z.object({ title: z.string(), done: z.boolean() })),
});
