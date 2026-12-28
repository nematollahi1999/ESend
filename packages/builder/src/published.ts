// The published versions of a template, as the server lists them.
import { api } from './api.ts';
import type { Editor } from './editor.svelte.ts';

export interface PublishedVersion {
  version: string;
  publishedAt: string;
  publishedBy: string;
}

export const versionsOf = async (editor: Editor) =>
  (await api<{ versions: PublishedVersion[] }>('GET', editor.address(`/api/designs/${editor.name}/versions`))).versions;
