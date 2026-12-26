// "New template".
import { newTemplate } from '@mail/builder/operations';
import { answer, forBuilder, scopeOf } from '#lib/server/builder.ts';
import { createTemplate } from '#lib/server/data/templates.ts';
import { jsonBody } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) =>
  forBuilder(event, async (user) => {
    const wanted = await jsonBody(event.request);
    const scope = await scopeOf(user, event.url);
    const { name, design, sample } = newTemplate({}, wanted);
    await createTemplate(scope, name, design, sample);
    return answer({ name }, 201);
  });
