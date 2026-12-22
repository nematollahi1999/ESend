import { defineSchema, field, z } from '@mail/core/schema';

export default defineSchema(
  z.object({
    name: z.string(),
    url: field.url(),
    photo: field.url(),
    note: field.html().optional(),
    flag: z.boolean().optional(),
    rows: z.array(z.object({ title: z.string(), link: field.url(), done: z.boolean() })),
  }),
);
