// The builder as `pnpm mail preview` runs it.
import { scoped } from './api.ts';
import ExportDialog from './ExportDialog.svelte';
import type { Host } from './host.ts';

export const commandLine: Host = {
  intro: 'Design an email once, then export it for any app.',
  note: 'Runs only on this computer.',
  folder: (workspace) => `workspaces/${workspace}/templates`,
  nameHint: 'Lower-case letters, digits and hyphens. It is also the folder name.',
  previewNote: 'This preview is a browser, not an email client: send a test to check.',
  unreachable: 'The builder server does not answer. Is "pnpm mail preview" still running?',
  codeTemplates: true,
  thumbnail: { src: (template, workspace) => scoped(`/email?t=${encodeURIComponent(template)}`, workspace) },
  exportDialog: ExportDialog,
};
