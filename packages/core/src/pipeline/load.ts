// Step 1: loads a template through Vite, so that Svelte files can be imported.
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Component } from 'svelte';
import type { render } from 'svelte/server';
import { createServer, type ViteDevServer } from 'vite';
import type { z } from 'zod';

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
}

export interface Loader {
  load(directory: string): Promise<LoadedTemplate>;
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

  return {
    server,
    close: () => server.close(),
    module: async (path) => ((await server.ssrLoadModule(resolve(root, path))) as Record<string, unknown>).default,
    async load(directory) {
      const dir = resolve(root, directory);
      const file = (name: string) => join(dir, name);
      for (const name of ['template.svelte', 'schema.ts', 'meta.ts', 'sample.json']) {
        if (!existsSync(file(name))) throw new Error(`Template "${basename(dir)}" has no ${name}.`);
      }
      const module = async (path: string) => (await server.ssrLoadModule(path)) as Record<string, unknown>;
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
        sample: JSON.parse(readFileSync(file('sample.json'), 'utf8')) as unknown,
        render: svelteServer.render as typeof render,
      };
    },
  };
}
