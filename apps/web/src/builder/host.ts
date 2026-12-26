// The builder as the web app runs it: what it says, and no export. Exporting is Milestone 4.
import { api, scoped } from '@mail/builder/api';
import type { Host } from '@mail/builder/host';

/** A saved template, drawn as the editor draws it. */
async function draw(template: string, workspace: string): Promise<string> {
  const { design, sample } = await api<{ design: object; sample: object }>('GET', scoped(`/api/designs/${template}`, workspace));
  const { html } = await api<{ html: string }>('POST', scoped('/api/render', workspace), { name: template, design, sample });
  return html;
}

// One picture at a time, so that a long list does not keep the server busy with them.
let drawn: Promise<unknown> = Promise.resolve();

export const webHost: Host = {
  intro: 'Design your app’s emails from ready-made blocks.',
  note: 'Templates are saved in your workspace.',
  nameHint: 'Lower-case letters, digits and hyphens.',
  previewNote: 'This preview is a browser, not an email client.',
  unreachable: 'The server does not answer. Check your connection and try again.',
  home: { href: '/', label: 'Dashboard' },
  codeTemplates: false,
  thumbnail: {
    html: (template, workspace) => {
      const next = drawn.then(() => draw(template, workspace));
      drawn = next.catch(() => {});
      return next;
    },
  },
};
