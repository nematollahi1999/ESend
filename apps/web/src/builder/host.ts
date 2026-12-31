// The builder as the web app runs it: what it says, and what it can do with a template.
import { api, scoped } from '@mail/builder/api';
import Designer from '@mail/builder/Designer.svelte';
import type { Host } from '@mail/builder/host';
import PublishDialog from '@mail/builder/PublishDialog.svelte';
import { drawing } from '@mail/builder/queue';
import VersionExportDialog from '@mail/builder/VersionExportDialog.svelte';

/** A saved template, drawn as the editor draws it. */
async function draw(template: string, workspace: string): Promise<string> {
  const { design, sample } = await api<{ design: object; sample: object }>('GET', scoped(`/api/designs/${template}`, workspace));
  const { html } = await api<{ html: string }>('POST', scoped('/api/render', workspace), { name: template, design, sample });
  return html;
}

export const webHost: Host = {
  intro: 'Design your app’s emails from ready-made blocks.',
  note: 'Templates are saved in your workspace.',
  nameHint: 'Lower-case letters, digits and hyphens.',
  previewNote: 'This preview is a browser, not an email client: send a test to check.',
  sendTest: ({ name, workspace, design, sample }) => api('POST', scoped('/api/send-test', workspace), { name, design, sample }),
  unreachable: 'The server does not answer. Check your connection and try again.',
  home: { href: '/', label: 'Dashboard' },
  links: (workspace) => [
    { href: `/w/${workspace}/members`, label: 'Members', icon: 'users' },
    { href: `/w/${workspace}/keys`, label: 'API keys', icon: 'key' },
  ],
  codeTemplates: false,
  // One picture at a time, so that a long list does not keep the server busy with them.
  thumbnail: { html: (template, workspace) => drawing(() => draw(template, workspace)) },
  designer: Designer,
  publishDialog: PublishDialog,
  exportDialog: VersionExportDialog,
};
