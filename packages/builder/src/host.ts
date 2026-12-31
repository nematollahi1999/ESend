// What the app around the builder says and does differently: the command line's local
// server, or the web app. The host gives this to <App>, so nothing is decided at build time.
import { getContext, setContext, type Component } from 'svelte';
import type { Editor } from './editor.svelte.ts';

export interface Host {
  /** Under the heading of the list of templates. */
  intro: string;
  /** At the foot of the sidebar. */
  note: string;
  /** The folder a workspace's templates are written to, where there is one to name. */
  folder?: (workspace: string) => string;
  /** Under the box for a new template's name. */
  nameHint: string;
  /** Under the notes about email clients. */
  previewNote: string;
  /** When the server cannot be reached. */
  unreachable: string;
  /** The way out of the builder, to the app around it. It is loaded as a new page. */
  home?: { href: string; label: string };
  /** The app's other pages about a workspace, listed under Design system. */
  links?: (workspace: string) => { href: string; label: string; icon: 'users' | 'key' }[];
  /** False where every template is visual, so that there is nothing to filter by. */
  codeTemplates: boolean;
  /**
   * The picture of a template: the address of a page that draws it, or its HTML,
   * which is asked for only when its card comes into view.
   */
  thumbnail:
    | { src: (template: string, workspace: string) => string }
    | { html: (template: string, workspace: string) => Promise<string> };
  /**
   * Emails what is in the editor, filled with its sample data, to the person who is
   * signed in, and says where it went. Without one there is no Send test button.
   */
  sendTest?: (editor: Editor) => Promise<{ to: string }>;
  /**
   * Publishes what is in the editor and lists what was published. With one, the server
   * numbers the versions, so no version is typed in. Without one there is no Publish button.
   */
  publishDialog?: Component<{ editor: Editor; onclose: () => void }>;
  /** Without one, nothing can be exported from here and there is no Export button. */
  exportDialog?: Component<{ editor: Editor; onclose: () => void }>;
  /**
   * The pages where a workspace's design system is set up and edited. Without one there
   * are none, and no image library or saved sections either: the command line, where a
   * design system is written in workspace.ts.
   */
  designer?: Component<DesignerProps>;
}

export interface DesignerProps {
  workspace: string;
  page: 'setup' | 'design';
  /** The step of the wizard, or the section of the page. Empty for the first. */
  part: string;
  /** Says how to tell whether leaving would lose something. */
  onunsaved: (check: () => boolean) => void;
}

const KEY = Symbol('host');
export const provideHost = (host: Host) => setContext(KEY, host);
export const useHost = () => getContext<Host>(KEY);
