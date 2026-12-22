import { defineSchema, field, z } from '@mail/core/schema';

export default defineSchema(
  z.object({
    customer: z.object({ firstName: z.string() }),
    invoice: z.object({
      number: z.string(),
      total: z.string(),
      dueDate: z.string().optional(),
      url: field.url(),
    }),
    items: z.array(z.object({ description: z.string(), amount: z.string() })),
    paid: z.boolean(),
  }),
);
