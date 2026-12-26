// The editor's preview of a design that may not be saved or finished.
import { renderDraft } from '@mail/builder/operations';
import { answer, forBuilder, scopeOf } from '#lib/server/builder.ts';
import { designSystemOf } from '#lib/server/data/workspaces.ts';
import { drawWith } from '#lib/server/draw.ts';
import { jsonBody } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) =>
  forBuilder(event, async (user) => {
    const wanted = await jsonBody(event.request);
    const scope = await scopeOf(user, event.url);
    const designSystem = await designSystemOf(scope);
    return answer(await renderDraft({ draw: drawWith([]), designSystem, variants: [] }, wanted));
  });
