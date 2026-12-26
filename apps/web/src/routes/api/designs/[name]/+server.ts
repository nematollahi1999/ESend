// One template's draft: what the editor opens and saves.
import { object, parsed } from '@mail/builder/operations';
import { answer, forBuilder, scopeOf } from '#lib/server/builder.ts';
import { readTemplate, saveTemplate } from '#lib/server/data/templates.ts';
import { mergeFieldsOf } from '#lib/server/data/workspaces.ts';
import { jsonBody } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) =>
  forBuilder(event, async (user) => {
    const scope = await scopeOf(user, event.url);
    const { design, sample } = await readTemplate(scope, event.params.name);
    // Saved styles of blocks come with a later milestone.
    return answer({ design, sample, mergeFields: await mergeFieldsOf(scope), variants: [] });
  });

export const PUT: RequestHandler = (event) =>
  forBuilder(event, async (user) => {
    const wanted = await jsonBody(event.request);
    const scope = await scopeOf(user, event.url);
    await saveTemplate(scope, event.params.name, parsed(wanted.design), object(wanted.sample, 'sample'));
    return answer({ saved: true });
  });
