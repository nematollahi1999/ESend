// Step 1: loads a template through Vite, so that Svelte files can be imported.
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Component } from 'svelte';
import type { render } from 'svelte/server';
import { createServer, type ViteDevServer } from 'vite';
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

export interface Loader {
  load(directory: string, options?: DrawOptions): Promise<LoadedTemplate>;
  /** A visual design that is already in memory, as the editor has it. */
  design(name: string, design: unknown, sample: unknown, options?: DrawOptions): Promise<LoadedTemplate>;
  /** The default export of any TypeScript file in the repository. */
  module(path: string): Promise<unknown>;
  server: ViteDevServer;
  close(): Promise<void>;
}

export async function createLoader(root: string, options: { watch?: boolean } = {}): Promise<Loader> {
  const server = await createServer({
    root,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: options.watch ? {} : null },
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { noExternal: ['@mail/core', '@mail/blocks'] },
    plugins: [svelte({ configFile: false, compilerOptions: { dev: false } })],
  });

  const module = async (path: string) => (await server.ssrLoadModule(path)) as Record<string, unknown>;

  // Designs are drawn by the blocks package. It is loaded by name through Vite,
  // because it holds Svelte files and builds on this package.
  const design: Loader['design'] = async (name, input, sample, drawing) => {
    const [blocks, svelteServer] = await Promise.all([module('@mail/blocks/design'), module('svelte/server')]);
    const designTemplate = blocks.designTemplate as (
      input: unknown,
      options?: DrawOptions,
    ) => Pick<LoadedTemplate, 'component' | 'schema' | 'meta' | 'props' | 'problems'>;
    return { ...designTemplate(input, drawing), name, sample, render: svelteServer.render as typeof render };
  };

  return {
    server,
    design,
    close: () => server.close(),
    module: async (path) => ((await server.ssrLoadModule(resolve(root, path))) as Record<string, unknown>).default,
    async load(directory, drawing) {
      const dir = resolve(root, directory);
      const file = (name: string) => join(dir, name);
      const visual = existsSync(file('design.json'));
      if (visual && existsSync(file('template.svelte'))) {
        throw new Error(`Template "${basename(dir)}" has both design.json and template.svelte. Keep one.`);
      }
      for (const name of visual ? ['sample.json'] : ['template.svelte', 'schema.ts', 'meta.ts', 'sample.json']) {
        if (!existsSync(file(name))) throw new Error(`Template "${basename(dir)}" has no ${name}.`);
      }
      const json = (name: string) => JSON.parse(readFileSync(file(name), 'utf8')) as unknown;
      if (visual) return design(basename(dir), json('design.json'), json('sample.json'), drawing);
      const [component, schema, meta, svelteServer] = await Promise.all([
        module(file('template.svelte')),
        module(file('schema.ts')),
        module(file('meta.ts')),
        module('svelte/server'),
      ]);
      return {
        name: basename(dir),
        component: component.default as Component,
        schema: schema.default as z.ZodType,
        meta: meta.default as TemplateMeta,
        sample: json('sample.json'),
        render: svelteServer.render as typeof render,
      };
    },
  };
}
