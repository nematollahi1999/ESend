import { defineSchema, field, z } from '@mail/core/schema';

export default defineSchema(
  z.object({
  name: z.string(),
  url: field.url(),
  show: z.boolean(),
  rows: z.array(z.object({ title: z.string(), price: z.string() })),
  }),
);
