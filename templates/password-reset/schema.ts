import { defineSchema, field, z } from '@mail/core/schema';

export default defineSchema(
  z.object({
    customer: z.object({ firstName: z.string() }),
    reset: z.object({ url: field.url(), expiresIn: z.string() }),
  }),
);
