// The builder's dashboard: one workspace's templates, and what a new one can start from.
import { Refused, starterList } from '@mail/builder/operations';
import { scopeFor } from '#lib/server/access.ts';
import { answer } from '#lib/server/builder.ts';
import { templatesOf } from '#lib/server/data/templates.ts';
import { workspacesOf } from '#lib/server/data/workspaces.ts';
import { forApi } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) =>
  forApi(event, async (user) => {
    const all = await workspacesOf(user.id);
    // Without one in the address it is the first.
    const slug = event.url.searchParams.get('workspace') ?? all[0]?.slug;
    if (slug === undefined) throw new Refused(404, 'You have no workspaces yet. Make one on the dashboard.');
    const scope = await scopeFor(user.id, slug);
    return answer({
      workspace: { id: scope.slug, name: scope.name },
      workspaces: all.map((w) => ({ id: w.slug, name: w.name })),
      templates: await templatesOf(scope),
      // A workspace has nowhere to keep starting points of its own yet.
      starters: starterList({}),
    });
  });
