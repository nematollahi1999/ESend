import { defineSchema, z } from '@mail/core/schema';

export default defineSchema(z.object({ name: z.string() }));
