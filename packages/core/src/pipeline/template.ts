// What the compiler is given. Nothing here loads a file: `load.ts` does that through Vite for
// the command line, and the web app builds the same thing from blocks it was built with.
import type { Component } from 'svelte';
import type { render } from 'svelte/server';
import type { z } from 'zod';
import type { Variant } from '../workspace.ts';

export interface TemplateMeta {
  /** `major.minor.patch`, written into every export. */
  version: string;
  title: string;
  subject: string;
  preview: string;
  /** Language of the text, for the `lang` attribute. */
  lang?: string;
}

export interface LoadedTemplate {
  name: string;
  component: Component;
  schema: z.ZodType;
  meta: TemplateMeta;
  sample: unknown;
  /** `render` from the same module graph as the component. */
  render: typeof render;
  /** What the component needs, when one component draws many templates. */
  props?: Record<string, unknown>;
  /** What is still wrong with a visual design. Any of these fails the build. */
  problems?: string[];
}

export interface DrawOptions {
  /** Comments around each block of a visual design, for the editor. */
  marks?: boolean;
  /** A workspace's own blocks, which a visual design draws in place of the built-in ones. */
  components?: Record<string, Component>;
  /** The styles a workspace has saved, for the blocks of a visual design that name one. */
  variants?: Variant[];
}

